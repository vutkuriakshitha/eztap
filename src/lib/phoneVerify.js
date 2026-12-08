// Phone number verification with a one-time SMS code (Firebase Phone Auth).
// The number is LINKED to the user's existing login, so Firebase itself vouches for it.
// The security rules only allow the "Phone verified" badge when the login has a confirmed number.
import { RecaptchaVerifier, linkWithPhoneNumber } from 'firebase/auth';
import { auth, useEmulators } from './firebase';
import { updateUserProfile } from './data';

// Sends the SMS code. `buttonId` is the id of the "Send code" button (used by invisible reCAPTCHA).
// Returns an object whose `confirm(code)` finishes the check.
export async function sendPhoneCode(phone10, buttonId) {
  if (useEmulators) auth.settings.appVerificationDisabledForTesting = true;
  const verifier = new RecaptchaVerifier(auth, buttonId, { size: 'invisible' });
  try {
    return await linkWithPhoneNumber(auth.currentUser, `+91${phone10}`, verifier);
  } finally {
    verifier.clear();
  }
}

// Confirms the code, refreshes the login token (so it carries the phone number) and saves the badge.
export async function confirmPhoneCode(confirmation, code, mode) {
  await confirmation.confirm(code.trim());
  await savePhoneBadge(mode);
}

// Saves the badge when the login already has a confirmed phone number.
export async function savePhoneBadge(mode) {
  await auth.currentUser.getIdToken(true);
  await updateUserProfile(auth.currentUser.uid, { mode: mode || 'customer', phoneVerified: true });
}

export function phoneErrorMessage(code) {
  switch (code) {
    case 'auth/invalid-verification-code': return 'That code is not right. Check the SMS and try again.';
    case 'auth/code-expired': return 'The code expired. Send a new one.';
    case 'auth/credential-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return 'This number is already linked to another EZTAP account.';
    case 'auth/too-many-requests': return 'Too many attempts. Please wait a while and try again.';
    case 'auth/invalid-phone-number': return 'That phone number is not valid.';
    case 'auth/operation-not-allowed': return 'Phone sign-in is not turned on in Firebase yet (Authentication → Sign-in method → Phone).';
    case 'auth/billing-not-enabled': return 'Sending SMS needs the Firebase Blaze plan. For a demo, use a Firebase test phone number.';
    default: return `Could not verify the phone number. Please try again. [${code || 'error'}]`;
  }
}
