// Tests for firestore.rules, the real backend of EZTAP.
// Run with: npm run test:rules   (starts the Firestore emulator; needs Java 11+).
// Uses Node's built-in test runner, which works best with @firebase/rules-unit-testing.
import { readFileSync } from 'node:fs';
import { after as afterAll, before as beforeAll, beforeEach, describe, it } from 'node:test';
import {
  initializeTestEnvironment, assertSucceeds, assertFails,
} from '@firebase/rules-unit-testing';
import {
  doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection,
  serverTimestamp, deleteField, query, where,
} from 'firebase/firestore';

let env;

const ALICE = 'alice'; // customer
const BOB = 'bob';     // helper
const CAROL = 'carol'; // second helper
const MAL = 'mallory'; // stranger

const profile = (name, extra = {}) => ({
  name, mode: 'customer', city: 'Hyderabad', skills: '', bio: '', verified: false, createdAt: new Date(), ...extra,
});
const task = (extra = {}) => ({
  title: 'Fix kitchen tap', category: 'Plumbing', description: 'The kitchen tap is leaking.',
  budget: 500, city: 'Hyderabad', address: 'Gachibowli', customerId: ALICE, customerName: 'Alice A',
  status: 'open', helperId: null, helperName: null, createdAt: new Date(), ...extra,
});

function db(uid, token = {}) {
  return uid ? env.authenticatedContext(uid, token).firestore() : env.unauthenticatedContext().firestore();
}
async function seed(fn) {
  await env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-eztap',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (s) => {
    await setDoc(doc(s, 'users', ALICE), profile('Alice A', { verified: true }));
    await setDoc(doc(s, 'users', BOB), profile('Bob B', { mode: 'helper' }));
    await setDoc(doc(s, 'users', CAROL), profile('Carol C', { mode: 'helper' }));
    await setDoc(doc(s, 'users', MAL), profile('Mal M', { verified: true }));
    await setDoc(doc(s, 'tasks', 'open1'), task());
    await setDoc(doc(s, 'applications', 'open1_bob'), { taskId: 'open1', customerId: ALICE, helperId: BOB });
    await setDoc(doc(s, 'applications', 'open1_carol'), { taskId: 'open1', customerId: ALICE, helperId: CAROL });
    await setDoc(doc(s, 'tasks', 'assigned1'), task({ status: 'assigned', helperId: BOB, helperName: 'Bob B' }));
    await setDoc(doc(s, 'applications', 'assigned1_bob'), { taskId: 'assigned1', customerId: ALICE, helperId: BOB });
    await setDoc(doc(s, 'tasks', 'prog1'), task({ status: 'in-progress', helperId: BOB, helperName: 'Bob B' }));
    await setDoc(doc(s, 'tasks', 'done1'), task({ status: 'completed', helperId: BOB, helperName: 'Bob B' }));
    await setDoc(doc(s, 'tasks', 'assigned1', 'private', 'contact'), { fullAddress: 'Flat 4, Road 2', customerPhone: '9876543210', helperPhone: '' });
  });
});

/* ---------------- Profiles ---------------- */
describe('users', () => {
  it('anyone can read public profiles', async () => {
    await assertSucceeds(getDoc(doc(db(null), 'users', BOB)));
  });
  it('a new profile cannot contain an email (emails are not public)', async () => {
    await assertFails(setDoc(doc(db('new1'), 'users', 'new1'), {
      name: 'New One', mode: 'customer', city: 'Hyderabad', skills: '', bio: '', verified: false,
      email: 'x@y.com', createdAt: serverTimestamp(),
    }));
  });
  it('a valid new profile is allowed', async () => {
    await assertSucceeds(setDoc(doc(db('new1'), 'users', 'new1'), {
      name: 'New One', mode: 'customer', city: 'Hyderabad', skills: '', bio: '', verified: false, createdAt: serverTimestamp(),
    }));
  });
  it('an old profile with an email can remove it', async () => {
    await seed((s) => updateDoc(doc(s, 'users', BOB), { email: 'bob@x.com' }));
    await assertFails(updateDoc(doc(db(BOB), 'users', BOB), { bio: 'hi' }));
    await assertSucceeds(updateDoc(doc(db(BOB), 'users', BOB), { bio: 'hi', email: deleteField() }));
  });
  it('names that pose as the team are blocked', async () => {
    await assertFails(updateDoc(doc(db(MAL), 'users', MAL), { name: 'EZTAP Admin' }));
    await assertFails(updateDoc(doc(db(MAL), 'users', MAL), { name: 'support team' }));
    await assertSucceeds(updateDoc(doc(db(MAL), 'users', MAL), { name: 'Mallory Mint' }));
  });
  it('users cannot make themselves trusted, admin-mode or verified without a verified email', async () => {
    await assertFails(updateDoc(doc(db(MAL), 'users', MAL), { trusted: true }));
    await assertFails(updateDoc(doc(db(MAL), 'users', MAL), { mode: 'admin' }));
    await assertFails(updateDoc(doc(db(BOB), 'users', BOB), { verified: true }));
    await assertSucceeds(updateDoc(doc(db(BOB, { email_verified: true }), 'users', BOB), { verified: true }));
  });
  it('bio and skills have length limits', async () => {
    await assertFails(updateDoc(doc(db(BOB), 'users', BOB), { bio: 'x'.repeat(1001) }));
    await assertFails(updateDoc(doc(db(BOB), 'users', BOB), { skills: 'x'.repeat(201) }));
  });
  it('only an admin can set trusted, idChecked and suspended, and nothing else', async () => {
    await seed((s) => setDoc(doc(s, 'admins', 'boss'), { role: 'admin' }));
    await assertSucceeds(updateDoc(doc(db('boss'), 'users', BOB), { trusted: true }));
    await assertSucceeds(updateDoc(doc(db('boss'), 'users', BOB), { idChecked: true }));
    await assertSucceeds(updateDoc(doc(db('boss'), 'users', BOB), { suspended: true }));
    await assertFails(updateDoc(doc(db('boss'), 'users', BOB), { name: 'Renamed' }));
  });
  it('users cannot give themselves the ID badge or lift a suspension', async () => {
    await assertFails(updateDoc(doc(db(BOB), 'users', BOB), { idChecked: true }));
    await seed((s) => updateDoc(doc(s, 'users', BOB), { suspended: true }));
    await assertFails(updateDoc(doc(db(BOB), 'users', BOB), { suspended: false }));
  });
  it('the phone badge needs a phone number confirmed by Firebase Auth', async () => {
    await assertFails(updateDoc(doc(db(BOB), 'users', BOB), { phoneVerified: true }));
    await assertSucceeds(updateDoc(doc(db(BOB, { phone_number: '+919876543210' }), 'users', BOB), { phoneVerified: true }));
  });
});

/* ---------------- Tasks ---------------- */
describe('tasks', () => {
  const newTask = (extra = {}) => ({ ...task(), createdAt: serverTimestamp(), ...extra });

  it('a valid task can be posted', async () => {
    await assertSucceeds(addDoc(collection(db(ALICE), 'tasks'), newTask()));
  });
  it('bad tasks are rejected', async () => {
    const a = collection(db(ALICE), 'tasks');
    await assertFails(addDoc(a, newTask({ title: 'x'.repeat(101) })));
    await assertFails(addDoc(a, newTask({ budget: 1e12 })));
    await assertFails(addDoc(a, newTask({ budget: 0 })));
    await assertFails(addDoc(a, newTask({ category: 'NotACategory' })));
    await assertFails(addDoc(a, newTask({ city: 'Paris' })));
    await assertFails(addDoc(a, newTask({ isFeatured: true })));
    await assertFails(addDoc(a, newTask({ customerName: 'EZTAP Support' })));
    await assertFails(addDoc(a, newTask({ status: 'assigned' })));
    await assertFails(addDoc(collection(db(MAL), 'tasks'), newTask()));
  });
  it('the customer can edit an open task, but not its status or owner', async () => {
    await assertSucceeds(updateDoc(doc(db(ALICE), 'tasks', 'open1'), { title: 'Fix bathroom tap', budget: 700 }));
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'open1'), { customerId: MAL }));
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'assigned1'), { title: 'Changed later' }));
    await assertFails(updateDoc(doc(db(MAL), 'tasks', 'open1'), { title: 'Hacked title' }));
  });
  it('hire needs a real applicant and their real name', async () => {
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'open1'), { status: 'assigned', helperId: MAL, helperName: 'Mal M' }));
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'open1'), { status: 'assigned', helperId: BOB, helperName: 'Fake Name' }));
    await assertSucceeds(updateDoc(doc(db(ALICE), 'tasks', 'open1'), { status: 'assigned', helperId: BOB, helperName: 'Bob B' }));
  });
  it('the customer can cancel open, assigned or in-progress tasks', async () => {
    await assertSucceeds(updateDoc(doc(db(ALICE), 'tasks', 'assigned1'), { status: 'cancelled' }));
    await assertSucceeds(updateDoc(doc(db(ALICE), 'tasks', 'prog1'), { status: 'cancelled' }));
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'done1'), { status: 'cancelled' }));
    await assertFails(updateDoc(doc(db(BOB), 'tasks', 'assigned1'), { status: 'cancelled' }));
  });
  it('the hired helper can withdraw before starting', async () => {
    await assertSucceeds(updateDoc(doc(db(BOB), 'tasks', 'assigned1'), { status: 'open', helperId: null, helperName: null }));
    await assertFails(updateDoc(doc(db(BOB), 'tasks', 'prog1'), { status: 'open', helperId: null, helperName: null }));
    await assertFails(updateDoc(doc(db(CAROL), 'tasks', 'assigned1'), { status: 'open', helperId: null, helperName: null }));
  });
  it('the hired helper can start and mark done, but only the customer completes', async () => {
    await assertSucceeds(updateDoc(doc(db(BOB), 'tasks', 'assigned1'), { status: 'in-progress' }));
    await assertSucceeds(updateDoc(doc(db(BOB), 'tasks', 'prog1'), { helperDone: true }));
    await assertFails(updateDoc(doc(db(BOB), 'tasks', 'prog1'), { status: 'completed' }));
    await assertSucceeds(updateDoc(doc(db(ALICE), 'tasks', 'prog1'), { status: 'completed' }));
  });
  it('status cannot skip steps', async () => {
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'assigned1'), { status: 'completed' }));
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'done1'), { status: 'open' }));
  });
  it('a suspended user cannot post, and a suspended helper cannot be hired', async () => {
    await seed((s) => updateDoc(doc(s, 'users', ALICE), { suspended: true }));
    await assertFails(addDoc(collection(db(ALICE), 'tasks'), newTask()));
    await seed(async (s) => {
      await updateDoc(doc(s, 'users', ALICE), { suspended: false });
      await updateDoc(doc(s, 'users', BOB), { suspended: true });
    });
    await assertFails(updateDoc(doc(db(ALICE), 'tasks', 'open1'), { status: 'assigned', helperId: BOB, helperName: 'Bob B' }));
  });
  it('only the owner deletes, and only while open', async () => {
    await assertFails(deleteDoc(doc(db(MAL), 'tasks', 'open1')));
    await assertFails(deleteDoc(doc(db(ALICE), 'tasks', 'assigned1')));
    await assertSucceeds(deleteDoc(doc(db(ALICE), 'tasks', 'open1')));
  });
});

/* ---------------- Private contact details ---------------- */
describe('tasks/{id}/private/contact', () => {
  const contact = (id, uid) => doc(db(uid), 'tasks', id, 'private', 'contact');
  it('only the customer and the hired helper can read it', async () => {
    await assertSucceeds(getDoc(contact('assigned1', ALICE)));
    await assertSucceeds(getDoc(contact('assigned1', BOB)));
    await assertFails(getDoc(contact('assigned1', CAROL)));
    await assertFails(getDoc(contact('assigned1', null)));
  });
  it('the customer creates it, the helper may only add their phone', async () => {
    await assertSucceeds(setDoc(contact('open1', ALICE), { fullAddress: 'Flat 1', customerPhone: '9876543210', helperPhone: '' }));
    await assertFails(setDoc(contact('open1', MAL), { fullAddress: 'x', customerPhone: '', helperPhone: '' }));
    await assertSucceeds(updateDoc(contact('assigned1', BOB), { helperPhone: '9123456789' }));
    await assertFails(updateDoc(contact('assigned1', BOB), { fullAddress: 'changed' }));
    await assertFails(updateDoc(contact('assigned1', ALICE), { customerPhone: '12345' }));
  });
});

/* ---------------- Applications ---------------- */
describe('applications', () => {
  const app = (extra = {}) => ({
    taskId: 'open1', taskTitle: 'Fix kitchen tap', customerId: ALICE, helperId: MAL, helperName: 'Mal M',
    message: 'I can do it', createdAt: serverTimestamp(), ...extra,
  });
  const V = { email_verified: true };
  it('a helper with a verified email can apply once with their real name', async () => {
    await assertSucceeds(setDoc(doc(db(MAL, V), 'applications', 'open1_mallory'), app()));
  });
  it('a helper without a verified email cannot apply', async () => {
    await assertFails(setDoc(doc(db(MAL), 'applications', 'open1_mallory'), app()));
  });
  it('a suspended helper cannot apply', async () => {
    await seed((s) => updateDoc(doc(s, 'users', MAL), { suspended: true }));
    await assertFails(setDoc(doc(db(MAL, V), 'applications', 'open1_mallory'), app()));
  });
  it('bad applications are rejected', async () => {
    const ref = doc(db(MAL, V), 'applications', 'open1_mallory');
    await assertFails(setDoc(ref, app({ helperName: 'Someone Famous' })));
    await assertFails(setDoc(ref, app({ message: 'x'.repeat(501) })));
    await assertFails(setDoc(ref, app({ taskTitle: 'Different title' })));
    await assertFails(setDoc(doc(db(ALICE, V), 'applications', 'open1_alice'), app({ helperId: ALICE, helperName: 'Alice A' })));
    await assertFails(setDoc(doc(db(MAL, V), 'applications', 'assigned1_mallory'), app({ taskId: 'assigned1' })));
  });
  it('a helper cannot apply twice', async () => {
    await assertFails(setDoc(doc(db(BOB, V), 'applications', 'open1_bob'), app({ helperId: BOB, helperName: 'Bob B' })));
  });
  it('only the applicant and the customer can read', async () => {
    await assertSucceeds(getDoc(doc(db(BOB), 'applications', 'open1_bob')));
    await assertSucceeds(getDoc(doc(db(ALICE), 'applications', 'open1_bob')));
    await assertFails(getDoc(doc(db(MAL), 'applications', 'open1_bob')));
  });
});

/* ---------------- Reviews ---------------- */
describe('reviews', () => {
  const review = (extra = {}) => ({
    taskId: 'done1', helperId: BOB, helperName: 'Bob B', customerId: ALICE, customerName: 'Alice A',
    rating: 5, text: 'Great work', createdAt: serverTimestamp(), ...extra,
  });
  it('the customer can review a completed task once', async () => {
    await assertSucceeds(setDoc(doc(db(ALICE), 'reviews', 'done1'), review()));
    await assertFails(setDoc(doc(db(ALICE), 'reviews', 'done1'), review({ rating: 1 })));
  });
  it('bad reviews are rejected', async () => {
    const ref = doc(db(ALICE), 'reviews', 'done1');
    await assertFails(setDoc(ref, review({ text: 'x'.repeat(1001) })));
    await assertFails(setDoc(ref, review({ customerName: 'Someone Famous' })));
    await assertFails(setDoc(ref, review({ rating: 6 })));
    await assertFails(setDoc(ref, review({ rating: 4.5 })));
    await assertFails(setDoc(doc(db(ALICE), 'reviews', 'prog1'), review({ taskId: 'prog1' })));
    await assertFails(setDoc(doc(db(MAL), 'reviews', 'done1'), review({ customerId: MAL, customerName: 'Mal M' })));
  });
});

/* ---------------- Notifications ---------------- */
describe('notifications', () => {
  const note = (from, to, extra = {}) => ({
    toUid: to, fromUid: from, text: 'Hello', taskId: 'open1', link: '', read: false, createdAt: serverTimestamp(), ...extra,
  });
  it('a stranger cannot send fake notifications', async () => {
    await assertFails(addDoc(collection(db(MAL), 'notifications'), note(MAL, ALICE, { text: 'Your account is locked, click here' })));
    await assertFails(addDoc(collection(db(MAL), 'notifications'), note(MAL, ALICE, { taskId: '', link: '/profile' })));
  });
  it('people on the same task can notify each other', async () => {
    await assertSucceeds(addDoc(collection(db(BOB), 'notifications'), note(BOB, ALICE)));      // applicant -> customer
    await assertSucceeds(addDoc(collection(db(ALICE), 'notifications'), note(ALICE, CAROL)));  // customer -> applicant
    await assertSucceeds(addDoc(collection(db(ALICE), 'notifications'), note(ALICE, BOB, { taskId: 'prog1' })));
    await assertFails(addDoc(collection(db(BOB), 'notifications'), note(BOB, CAROL)));         // applicant -> applicant
  });
  it('text and links are limited', async () => {
    await assertFails(addDoc(collection(db(BOB), 'notifications'), note(BOB, ALICE, { text: 'x'.repeat(201) })));
    await assertFails(addDoc(collection(db(BOB), 'notifications'), note(BOB, ALICE, { link: 'https://evil.example' })));
  });
  it('admins can send Trusted decisions', async () => {
    await seed((s) => setDoc(doc(s, 'admins', 'boss'), { role: 'admin' }));
    await assertSucceeds(addDoc(collection(db('boss'), 'notifications'), note('boss', BOB, { taskId: '', link: '/profile' })));
  });
  it('only the recipient reads and marks read', async () => {
    let id;
    await seed(async (s) => { id = (await addDoc(collection(s, 'notifications'), { ...note(BOB, ALICE), createdAt: new Date() })).id; });
    await assertSucceeds(getDoc(doc(db(ALICE), 'notifications', id)));
    await assertFails(getDoc(doc(db(MAL), 'notifications', id)));
    await assertSucceeds(updateDoc(doc(db(ALICE), 'notifications', id), { read: true }));
    await assertFails(updateDoc(doc(db(ALICE), 'notifications', id), { text: 'changed' }));
    await assertSucceeds(getDocs(query(collection(db(ALICE), 'notifications'), where('toUid', '==', ALICE))));
  });
});

/* ---------------- Vouches ---------------- */
describe('vouches', () => {
  const vouch = (extra = {}) => ({
    voucherUid: ALICE, voucherName: 'Alice A', helperUid: BOB, type: 'worked', taskId: 'done1', note: 'On time',
    createdAt: serverTimestamp(), ...extra,
  });
  it('a customer who hired the helper can vouch', async () => {
    await assertSucceeds(setDoc(doc(db(ALICE), 'vouches', 'alice_bob'), vouch()));
  });
  it('a verified stranger cannot vouch', async () => {
    await assertFails(setDoc(doc(db(MAL, { email_verified: true }), 'vouches', 'mallory_bob'),
      (() => { const v = vouch({ voucherUid: MAL, voucherName: 'Mal M', type: 'verified' }); delete v.taskId; return v; })()));
    await assertFails(setDoc(doc(db(MAL), 'vouches', 'mallory_bob'), vouch({ voucherUid: MAL, voucherName: 'Mal M' })));
  });
  it('vouch for a task that is not completed is rejected', async () => {
    await assertFails(setDoc(doc(db(ALICE), 'vouches', 'alice_bob'), vouch({ taskId: 'prog1' })));
  });
});

/* ---------------- Trusted requests ---------------- */
describe('trustRequests', () => {
  const req = (extra = {}) => ({
    uid: BOB, name: 'Bob B', email: 'bob@x.com', phone: '9876543210',
    proof: '4 years as a plumber at a local firm', status: 'pending', createdAt: serverTimestamp(), ...extra,
  });
  it('a helper can request with a valid phone and proof', async () => {
    await assertSucceeds(setDoc(doc(db(BOB), 'trustRequests', BOB), req()));
  });
  it('bad requests are rejected', async () => {
    await assertFails(setDoc(doc(db(BOB), 'trustRequests', BOB), req({ phone: '12345' })));
    await assertFails(setDoc(doc(db(BOB), 'trustRequests', BOB), req({ proof: 'short' })));
    await assertFails(setDoc(doc(db(BOB), 'trustRequests', BOB), req({ status: 'approved' })));
  });
  it('only the requester and admins can read', async () => {
    await seed((s) => setDoc(doc(s, 'trustRequests', BOB), { ...req(), createdAt: new Date() }));
    await assertSucceeds(getDoc(doc(db(BOB), 'trustRequests', BOB)));
    await assertFails(getDoc(doc(db(MAL), 'trustRequests', BOB)));
  });
});

/* ---------------- Reports ---------------- */
describe('reports', () => {
  const report = (extra = {}) => ({
    reporterUid: ALICE, reporterName: 'Alice A', reportedUid: MAL, reportedName: 'Mal M',
    reason: 'fake', details: 'Never showed up and asked for money first.', status: 'open', createdAt: serverTimestamp(), ...extra,
  });
  it('a user can report another profile once', async () => {
    await assertSucceeds(setDoc(doc(db(ALICE), 'reports', 'alice_mallory'), report()));
    await assertFails(setDoc(doc(db(ALICE), 'reports', 'alice_mallory'), report({ reason: 'rude' })));
  });
  it('bad reports are rejected', async () => {
    await assertFails(setDoc(doc(db(ALICE), 'reports', 'alice_alice'), report({ reportedUid: ALICE })));
    await assertFails(setDoc(doc(db(ALICE), 'reports', 'alice_mallory'), report({ reason: 'whatever' })));
    await assertFails(setDoc(doc(db(ALICE), 'reports', 'alice_mallory'), report({ details: 'x'.repeat(501) })));
    await assertFails(setDoc(doc(db(ALICE), 'reports', 'alice_ghost'), report({ reportedUid: 'ghost' })));
    await assertFails(setDoc(doc(db(BOB), 'reports', 'alice_mallory'), report()));
  });
  it('only admins read and review reports', async () => {
    await seed(async (s) => {
      await setDoc(doc(s, 'admins', 'boss'), { role: 'admin' });
      await setDoc(doc(s, 'reports', 'alice_mallory'), { ...report(), createdAt: new Date() });
    });
    await assertFails(getDoc(doc(db(ALICE), 'reports', 'alice_mallory')));
    await assertFails(getDoc(doc(db(MAL), 'reports', 'alice_mallory')));
    await assertSucceeds(getDoc(doc(db('boss'), 'reports', 'alice_mallory')));
    await assertSucceeds(updateDoc(doc(db('boss'), 'reports', 'alice_mallory'), { status: 'reviewed', reviewedAt: serverTimestamp() }));
  });
});

/* ---------------- Admins ---------------- */
describe('admins', () => {
  it('nobody can make themselves admin', async () => {
    await assertFails(setDoc(doc(db(MAL), 'admins', MAL), { role: 'admin' }));
  });
});
