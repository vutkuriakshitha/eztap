// Firebase initialisation. Config values come from VITE_* env variables (see .env.example).

import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

const env = import.meta.env;
export const useEmulators = env.VITE_USE_EMULATORS === 'true';

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

// Fail early with a clear message instead of a confusing Firebase error later.
// (The emulators only need a project id, so the other values may be dummies there.)
const missing = Object.entries(firebaseConfig).filter(([, v]) => !v).map(([k]) => k);
export const configError = missing.length && !useEmulators
  ? `Firebase is not configured. Missing: ${missing.join(', ')}. Copy .env.example to .env.local and fill it in.`
  : '';
if (configError) console.error(configError);

// With emulators, always use the offline demo project (start them with --project demo-eztap).
const app = initializeApp(useEmulators
  ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-eztap', appId: 'demo-app' }
  : firebaseConfig);

// Optional: App Check blocks requests that do not come from your real website.
// Turn it on by setting VITE_RECAPTCHA_V3_SITE_KEY (see README).
// Loaded only when it is turned on, so it adds nothing to the download otherwise.
if (env.VITE_RECAPTCHA_V3_SITE_KEY && !useEmulators) {
  import('firebase/app-check').then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(env.VITE_RECAPTCHA_V3_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  }).catch((e) => console.error('App Check failed to start:', e));
}

export const auth = getAuth(app);
export const db = getFirestore(app);

// Local development and end-to-end tests run against the Firebase emulators.
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export default app;
