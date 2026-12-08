// All Firestore reads/writes for EZTAP live here, so pages stay simple.
// Every write is checked again by firestore.rules, which is the real backend.

import {
  collection, doc, updateDoc, getDoc, getDocs, setDoc,
  query, where, orderBy, limit, startAfter, serverTimestamp, onSnapshot, writeBatch, deleteDoc,
  deleteField, documentId, getCountFromServer,
} from 'firebase/firestore';
import { db } from './firebase';

const byNewest = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
const mapDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

import { CITIES, LIMITS, safeName } from './validation';

// Re-exported so pages can keep importing everything from one place.
export { CATEGORIES, CITIES, LIMITS, nameProblem, safeName, cleanPhone } from './validation';

/* ---------- USERS ---------- */

// Public profile. Email is deliberately NOT stored here: everything in /users is public.
export async function createUserProfile(uid, { name, mode, city }) {
  await setDoc(doc(db, 'users', uid), {
    name: safeName(name),
    mode: mode === 'helper' ? 'helper' : 'customer',
    city: CITIES.includes(city) ? city : 'Hyderabad',
    skills: '',
    bio: '',
    verified: false,
    createdAt: serverTimestamp(),
  });
}

export async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const p = { id: snap.id, ...snap.data() };
  p.mode = p.mode || p.role || 'customer'; // older accounts only had `role`
  return p;
}

// Every profile write also removes the old public `email` field, if an older account still has one.
export async function updateUserProfile(uid, fields) {
  await updateDoc(doc(db, 'users', uid), { ...fields, email: deleteField() });
}

/* ---------- TASKS ---------- */

// Creates the public task and its private contact details in one atomic batch.
export async function createTask(taskData, contact = {}) {
  const ref = doc(collection(db, 'tasks'));
  const batch = writeBatch(db);
  batch.set(ref, {
    ...taskData,
    status: 'open',
    createdAt: serverTimestamp(),
    helperId: null,
    helperName: null,
  });
  batch.set(doc(db, 'tasks', ref.id, 'private', 'contact'), {
    fullAddress: contact.fullAddress || '',
    customerPhone: contact.customerPhone || '',
    helperPhone: '',
  });
  await batch.commit();
  return ref.id;
}

export const PAGE_SIZE = 20;

// One page of open tasks, newest first, optionally filtered by city and category.
// Pass the `cursor` from the previous page to get the next one.
export async function getOpenTasks({ city, category, cursor, pageSize = PAGE_SIZE } = {}) {
  const parts = [where('status', '==', 'open')];
  if (city) parts.push(where('city', '==', city));
  if (category) parts.push(where('category', '==', category));
  parts.push(orderBy('createdAt', 'desc'));
  if (cursor) parts.push(startAfter(cursor));
  parts.push(limit(pageSize));
  const snap = await getDocs(query(collection(db, 'tasks'), ...parts));
  return {
    tasks: mapDocs(snap),
    cursor: snap.docs[snap.docs.length - 1] || null,
    hasMore: snap.docs.length === pageSize,
  };
}

// Counts on the server, without downloading the tasks.
export async function countOpenTasks() {
  const snap = await getCountFromServer(query(collection(db, 'tasks'), where('status', '==', 'open')));
  return snap.data().count;
}

export async function getTask(taskId) {
  const snap = await getDoc(doc(db, 'tasks', taskId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Live updates for the task page, so status changes show without a refresh.
export function listenToTask(taskId, callback, onError) {
  return onSnapshot(
    doc(db, 'tasks', taskId),
    (snap) => callback(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    onError,
  );
}

// Many tasks in a few reads (Firestore allows up to 30 ids per `in` query).
export async function getTasksByIds(ids) {
  const unique = [...new Set(ids)];
  const chunks = [];
  for (let i = 0; i < unique.length; i += 30) chunks.push(unique.slice(i, i + 30));
  const results = await Promise.all(chunks.map((c) =>
    getDocs(query(collection(db, 'tasks'), where(documentId(), 'in', c)))));
  return results.flatMap(mapDocs).sort(byNewest);
}

export async function getTasksByCustomer(customerId) {
  const q = query(collection(db, 'tasks'), where('customerId', '==', customerId));
  return mapDocs(await getDocs(q)).sort(byNewest);
}

export async function getTasksByHelper(helperId) {
  const q = query(collection(db, 'tasks'), where('helperId', '==', helperId));
  return mapDocs(await getDocs(q)).sort(byNewest);
}

// Customer edits the details of an open task.
export async function updateTaskDetails(taskId, fields) {
  await updateDoc(doc(db, 'tasks', taskId), fields);
}

// Status moves are enforced again by the security rules.
export async function updateTaskStatus(taskId, status) {
  await updateDoc(doc(db, 'tasks', taskId), { status });
}

// Permanently removes a task. The UI only offers this while nobody has applied;
// the security rules additionally require the task to still be open and owned by the caller.
export async function deleteTask(taskId) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'tasks', taskId, 'private', 'contact'));
  batch.delete(doc(db, 'tasks', taskId));
  await batch.commit();
}

export async function cancelTask(taskId) {
  await updateDoc(doc(db, 'tasks', taskId), { status: 'cancelled' });
}

// Fails (permission-denied) if the task is no longer open or the helper never applied.
export async function assignHelperToTask(taskId, helperId, helperName) {
  await updateDoc(doc(db, 'tasks', taskId), { helperId, helperName, status: 'assigned' });
}

// Hired helper backs out before starting: the task goes back to open for other applicants.
export async function withdrawFromTask(taskId) {
  await updateDoc(doc(db, 'tasks', taskId), { status: 'open', helperId: null, helperName: null });
}

// Hired helper says the work is finished; the customer still confirms completion.
export async function markHelperDone(taskId) {
  await updateDoc(doc(db, 'tasks', taskId), { helperDone: true });
}

/* ---------- PRIVATE CONTACT DETAILS (customer + hired helper only) ---------- */

export async function getTaskContact(taskId) {
  const snap = await getDoc(doc(db, 'tasks', taskId, 'private', 'contact'));
  return snap.exists() ? snap.data() : null;
}

export async function saveCustomerContact(taskId, { fullAddress, customerPhone }) {
  await setDoc(doc(db, 'tasks', taskId, 'private', 'contact'), { fullAddress, customerPhone }, { merge: true });
}

export async function saveHelperPhone(taskId, helperPhone) {
  await updateDoc(doc(db, 'tasks', taskId, 'private', 'contact'), { helperPhone });
}

/* ---------- APPLICATIONS ---------- */
// One application per helper per task: the document id is `${taskId}_${helperId}`.

export async function applyToTask(task, helper) {
  await setDoc(doc(db, 'applications', `${task.id}_${helper.uid}`), {
    taskId: task.id,
    taskTitle: task.title,
    customerId: task.customerId,
    helperId: helper.uid,
    helperName: helper.name,
    message: (helper.message || '').slice(0, LIMITS.message),
    createdAt: serverTimestamp(),
  });
}

// Customer view: applicants for one of their tasks.
export async function getApplicationsForTask(taskId, customerId) {
  const q = query(
    collection(db, 'applications'),
    where('taskId', '==', taskId),
    where('customerId', '==', customerId)
  );
  return mapDocs(await getDocs(q)).sort(byNewest);
}

// Customer view: every application on every task I posted (for counts).
export async function getApplicationsForCustomer(customerId) {
  const q = query(collection(db, 'applications'), where('customerId', '==', customerId));
  return mapDocs(await getDocs(q));
}

export async function getApplicationsByHelper(helperId) {
  const q = query(collection(db, 'applications'), where('helperId', '==', helperId));
  return mapDocs(await getDocs(q));
}

/* ---------- REVIEWS ---------- */
// One review per task: the document id is the task id.

export async function createReview(reviewData) {
  await setDoc(doc(db, 'reviews', reviewData.taskId), {
    ...reviewData,
    createdAt: serverTimestamp(),
  });
}

export async function getReviewForTask(taskId) {
  const snap = await getDoc(doc(db, 'reviews', taskId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getReviewsForHelper(helperId) {
  const q = query(collection(db, 'reviews'), where('helperId', '==', helperId));
  return mapDocs(await getDocs(q));
}

// Only "worked with" vouches count: anyone could add the older "verified member" kind.
export const countedVouches = (vouches) => vouches.filter((v) => v.type === 'worked');

export async function getHelperSummary(helperId) {
  const [profile, reviews, tasks, vouches] = await Promise.all([
    getUserProfile(helperId), getReviewsForHelper(helperId), getTasksByHelper(helperId), getVouchesForHelper(helperId),
  ]);
  const count = reviews.length;
  const avg = count ? reviews.reduce((s, r) => s + r.rating, 0) / count : null;
  return {
    name: profile?.name,
    verified: !!profile?.verified,
    trusted: !!profile?.trusted,
    phoneVerified: !!profile?.phoneVerified,
    idChecked: !!profile?.idChecked,
    suspended: !!profile?.suspended,
    vouchCount: countedVouches(vouches).length,
    skills: profile?.skills || '',
    ratingAvg: avg,
    ratingCount: count,
    completed: tasks.filter((t) => t.status === 'completed').length,
  };
}

// Everything the public profile page needs, in one call.
export async function getPublicHelperProfile(uid) {
  const [profile, reviews, tasks, vouches] = await Promise.all([
    getUserProfile(uid), getReviewsForHelper(uid), getTasksByHelper(uid), getVouchesForHelper(uid),
  ]);
  if (!profile) return null;
  reviews.sort(byNewest);
  const count = reviews.length;
  const avg = count ? reviews.reduce((s, r) => s + r.rating, 0) / count : null;
  const breakdown = [5, 4, 3, 2, 1].map((n) => ({ stars: n, count: reviews.filter((r) => r.rating === n).length }));
  return {
    profile, reviews, vouches, ratingAvg: avg, ratingCount: count, breakdown,
    completed: tasks.filter((t) => t.status === 'completed').length,
    active: tasks.filter((t) => t.status === 'assigned' || t.status === 'in-progress').length,
  };
}

/* ---------- NOTIFICATIONS ---------- */
// The rules only allow notifications between people who share a task, a vouch,
// or from an admin. Text is max 200 characters; links only point inside the app.

export async function notify(toUid, fromUid, text, taskId, link) {
  if (!toUid || toUid === fromUid) return;
  try {
    await setDoc(doc(collection(db, 'notifications')), {
      toUid, fromUid, text: String(text).slice(0, 200), taskId: taskId || '', link: link || '',
      read: false, createdAt: serverTimestamp(),
    });
  } catch (e) {
    // A failed notification must never block the main action.
    console.error('Notification failed:', e);
  }
}

export function listenToNotifications(uid, callback) {
  const q = query(collection(db, 'notifications'), where('toUid', '==', uid));
  return onSnapshot(q, (snap) => callback(mapDocs(snap).sort(byNewest)), (e) => {
    console.error('Notifications listener failed:', e);
    callback([]);
  });
}

export async function markNotificationRead(id) {
  await updateDoc(doc(db, 'notifications', id), { read: true });
}

/* ---------- TRUSTED BADGE (admin-approved) ---------- */

export async function requestTrust(uid, { name, email, phone, proof }) {
  await setDoc(doc(db, 'trustRequests', uid), {
    uid, name, email: email || '', phone, proof, status: 'pending', createdAt: serverTimestamp(),
  });
}

export async function getMyTrustRequest(uid) {
  const snap = await getDoc(doc(db, 'trustRequests', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getPendingTrustRequests() {
  const q = query(collection(db, 'trustRequests'), where('status', '==', 'pending'));
  return mapDocs(await getDocs(q)).sort(byNewest);
}

export async function isAdminUser(uid) {
  try {
    return (await getDoc(doc(db, 'admins', uid))).exists();
  } catch {
    return false;
  }
}

// Approve or reject in one atomic write.
export async function decideTrust(uid, approve, note) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'trustRequests', uid), {
    status: approve ? 'approved' : 'rejected',
    note: (note || '').slice(0, 300),
    reviewedAt: serverTimestamp(),
  });
  if (approve) batch.update(doc(db, 'users', uid), { trusted: true });
  await batch.commit();
}

/* ---------- REPORTS AND SUSPENSION (admin) ---------- */

export const REPORT_REASONS = {
  fake: 'Fake or misleading profile',
  'no-show': 'Did not show up',
  rude: 'Rude or unsafe behaviour',
  scam: 'Asked for money outside EZTAP / scam',
  other: 'Something else',
};

// One report per person per profile. Only admins can read reports.
export async function reportUser({ reporterUid, reporterName, reportedUid, reportedName, reason, details }) {
  await setDoc(doc(db, 'reports', `${reporterUid}_${reportedUid}`), {
    reporterUid, reporterName, reportedUid, reportedName: (reportedName || 'Member').slice(0, 60),
    reason, details: (details || '').slice(0, 500), status: 'open', createdAt: serverTimestamp(),
  });
}

export async function getOpenReports() {
  const q = query(collection(db, 'reports'), where('status', '==', 'open'));
  return mapDocs(await getDocs(q)).sort(byNewest);
}

export async function markReportReviewed(reportId) {
  await updateDoc(doc(db, 'reports', reportId), { status: 'reviewed', reviewedAt: serverTimestamp() });
}

// Admin only (enforced by the rules). A suspended account cannot post, apply, review, vouch or be hired.
export async function setSuspended(uid, suspended) {
  await updateDoc(doc(db, 'users', uid), { suspended });
}

/* ---------- COMMUNITY VOUCHES ---------- */

export async function getVouchesForHelper(helperUid) {
  const q = query(collection(db, 'vouches'), where('helperUid', '==', helperUid));
  return mapDocs(await getDocs(q)).sort(byNewest);
}

// Only a customer who hired this helper for a completed task can vouch ("worked with").
export async function addVouch({ voucherUid, voucherName, helperUid, taskId, note }) {
  await setDoc(doc(db, 'vouches', `${voucherUid}_${helperUid}`), {
    voucherUid, voucherName, helperUid, type: 'worked', taskId, note: (note || '').slice(0, 200), createdAt: serverTimestamp(),
  });
}

export async function removeVouch(voucherUid, helperUid) {
  await deleteDoc(doc(db, 'vouches', `${voucherUid}_${helperUid}`));
}

// A completed task where `customerId` hired `helperId` (lets the customer vouch as "worked with").
export async function findCompletedTaskWith(customerId, helperId) {
  const tasks = await getTasksByCustomer(customerId);
  return tasks.find((t) => t.helperId === helperId && t.status === 'completed') || null;
}
