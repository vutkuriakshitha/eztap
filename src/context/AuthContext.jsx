import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import {
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile, sendEmailVerification, sendPasswordResetEmail,
  GoogleAuthProvider, signInWithPopup,
} from 'firebase/auth';
import { disableNetwork, enableNetwork } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { createUserProfile, getUserProfile, updateUserProfile, isAdminUser } from '../lib/data';

const AuthContext = createContext(null);

// Save the Verified badge. Always sends `mode` too: accounts created before modes existed
// have none, and the security rules reject any profile write without a valid mode.
// Never throws: if it fails the user just stays unverified instead of being locked out.
async function markVerified(fbUser, p) {
  try {
    await fbUser.getIdToken(true);
    await updateUserProfile(fbUser.uid, { mode: p.mode || 'customer', verified: true });
    return { ...p, verified: true };
  } catch (e) {
    console.error('Could not save the Verified badge:', e);
    return p;
  }
}

// Older accounts stored their email on the public profile. Remove it on the next sign-in.
async function removePublicEmail(fbUser, p) {
  if (!('email' in p)) return p;
  try {
    await updateUserProfile(fbUser.uid, { mode: p.mode || 'customer' });
    const { email: _removed, ...rest } = p;
    return rest;
  } catch (e) {
    console.error('Could not remove the old public email:', e);
    return p;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);       // Firebase auth user
  const [profile, setProfile] = useState(null);  // Firestore profile (mode, name, verified...)
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [setupError, setSetupError] = useState('');
  // While sign-up is running, it creates the profile itself with the mode and city the user chose.
  const pendingSignup = useRef(null);

  // The ONE place that turns a Firebase login into a loaded profile. Used by the auth
  // listener, sign-up, Google sign-in, login and the "Try again" button, so they can never
  // disagree. If the profile is missing (first Google sign-in, or a sign-up whose profile
  // write failed) it is created here, with the choices from sign-up when we have them.
  const loadProfile = useCallback(async (fbUser, choices) => {
    setSetupError('');
    try {
      let p = await getUserProfile(fbUser.uid);
      if (!p) {
        const c = choices || pendingSignup.current || {};
        await createUserProfile(fbUser.uid, {
          name: c.name || fbUser.displayName || (fbUser.email || '').split('@')[0],
          mode: c.mode || 'customer',
          city: c.city || 'Hyderabad',
        });
        p = await getUserProfile(fbUser.uid);
      }
      p = await removePublicEmail(fbUser, p);
      // Email already verified in Firebase but badge not saved yet -> save it.
      if (fbUser.emailVerified && !p.verified) p = await markVerified(fbUser, p);
      setProfile(p);
      setIsAdmin(await isAdminUser(fbUser.uid));
      return p;
    } catch (e) {
      console.error('Could not load or create the profile:', e);
      setProfile(null);
      setSetupError(e.code || e.message || 'unknown error');
      throw e;
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        // During sign-up the profile is created by signup() itself, right after this fires.
        if (!pendingSignup.current) {
          try { await loadProfile(fbUser); } catch { /* setupError is shown in the UI */ }
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
        setSetupError('');
      }
      setLoading(false);
    });
    return unsub;
  }, [loadProfile]);

  async function signup({ name, email, password, mode, city }) {
    pendingSignup.current = { name, mode, city };
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      try { await updateProfile(cred.user, { displayName: name }); } catch { /* the profile name is what matters */ }
      // If this fails the user is still signed in; the dashboard shows the error and a "Try again" button.
      try { await loadProfile(cred.user, { name, mode, city }); } catch { /* setupError is set */ }
      try { await sendEmailVerification(cred.user); } catch { /* can be resent from Profile */ }
      return cred.user;
    } finally {
      pendingSignup.current = null;
      setLoading(false);
    }
  }

  // One click. Google has already verified the email, so the Verified badge is instant.
  async function signInWithGoogle(mode = 'customer') {
    pendingSignup.current = { mode };
    try {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      try { await loadProfile(cred.user, { mode }); } catch { /* setupError is set */ }
      return cred.user;
    } finally {
      pendingSignup.current = null;
      setLoading(false);
    }
  }

  async function login(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    try { await loadProfile(cred.user); } catch { /* setupError is set */ }
    return cred.user;
  }

  // Re-read the profile after a change made outside saveProfile (for example the phone badge).
  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    const p = await getUserProfile(auth.currentUser.uid);
    setProfile(p);
    return p;
  }, []);

  // The "Try again" button when the profile could not be loaded or created.
  async function retrySetup() {
    if (!auth.currentUser) return null;
    // After a network problem Firestore waits before reconnecting; restart it so the retry is immediate.
    try { await disableNetwork(db); await enableNetwork(db); } catch { /* best effort */ }
    return loadProfile(auth.currentUser);
  }

  async function logout() {
    await signOut(auth);
  }

  async function resetPassword(email) {
    await sendPasswordResetEmail(auth, email);
  }

  // One account, two modes: 'customer' (get tasks done) or 'helper' (earn).
  const setMode = useCallback(async (mode) => {
    if (!auth.currentUser) return;
    await updateUserProfile(auth.currentUser.uid, { mode });
    setProfile((p) => ({ ...p, mode }));
  }, []);

  const saveProfile = useCallback(async (fields) => {
    // Always send `mode` so accounts created before modes existed still pass the rules.
    const data = { mode: profile?.mode || 'customer', ...fields };
    await updateUserProfile(auth.currentUser.uid, data);
    setProfile((p) => ({ ...p, ...data }));
  }, [profile?.mode]);

  async function resendVerificationEmail() {
    await sendEmailVerification(auth.currentUser);
  }

  // After the user clicks the link in their inbox: re-check with Firebase and save the badge.
  const refreshVerification = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    if (!u.emailVerified) return false;
    await u.getIdToken(true);
    await updateUserProfile(u.uid, { mode: profile?.mode || 'customer', verified: true });
    setProfile((p) => (p ? { ...p, verified: true } : p));
    setUser(auth.currentUser);
    return true;
  }, [profile?.mode]);

  const value = {
    user, profile, isAdmin, setupError, loading, signup, login, signInWithGoogle, logout, resetPassword,
    setMode, saveProfile, resendVerificationEmail, refreshVerification, retrySetup, refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
