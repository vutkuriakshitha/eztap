// One-time cleanup: removes the old `email` field from every public profile in /users.
// (New code never writes it, and users who log in again are cleaned automatically.)
//
// Run once against the live project:
//   1. Firebase console > Project settings > Service accounts > Generate new private key.
//      Save the file OUTSIDE this repo and never commit it.
//   2. GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json node scripts/remove-public-emails.mjs eztap-8a876
//      (Windows PowerShell: $env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\key.json"; node scripts/remove-public-emails.mjs eztap-8a876)
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const projectId = process.argv[2];
if (!projectId) {
  console.error('Usage: node scripts/remove-public-emails.mjs <firebase-project-id>');
  process.exit(1);
}

const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
const db = getFirestore();

const snap = await db.collection('users').get();
let cleaned = 0;
let batch = db.batch();
let inBatch = 0;
for (const d of snap.docs) {
  if (!('email' in d.data())) continue;
  batch.update(d.ref, { email: FieldValue.delete() });
  cleaned += 1;
  inBatch += 1;
  if (inBatch === 400) { await batch.commit(); batch = db.batch(); inBatch = 0; }
}
if (inBatch) await batch.commit();
console.log(`Checked ${snap.size} profiles, removed the email from ${cleaned}.`);
