// Shared lists, limits and checks. Keep these in sync with firestore.rules.
// No Firebase imports here, so this file is easy to unit test.

export const CATEGORIES = [
  'Cleaning', 'Cooking Help', 'Plumbing', 'Electrical', 'Tutoring',
  'Beauty Services', 'Gardening', 'Tech Support', 'Pet Care', 'Delivery',
  'Home Repair', 'Carpentry', 'Appliance Repair', 'Elderly Care',
  'Babysitting', 'Event Help', 'Photography', 'Car Wash',
  'Laundry & Ironing', 'Fitness Trainer', 'Other',
];

export const CITIES = ['Hyderabad', 'Mumbai', 'Bangalore', 'Delhi', 'Chennai'];

export const LIMITS = {
  name: [2, 60],
  title: [3, 100],
  description: [10, 2000],
  budget: [1, 100000],
  address: 120,
  fullAddress: 300,
  message: 500,
  review: 1000,
  skills: 200,
  bio: 1000,
};

// Same check as validName() in the rules, so users get a clear message instead of "permission denied".
export function nameProblem(name) {
  const n = (name || '').trim();
  if (n.length < LIMITS.name[0] || n.length > LIMITS.name[1]) return `Name must be ${LIMITS.name[0]} to ${LIMITS.name[1]} characters.`;
  if (/(admin|eztap|moderator|support)/i.test(n)) return 'Please use your real name (names like "admin" or "EZTAP" are reserved).';
  return '';
}

// A safe display name from a Google account or an email address.
export function safeName(raw) {
  const n = (raw || '').trim().slice(0, LIMITS.name[1]);
  return nameProblem(n) ? 'New member' : n;
}

// 10-digit Indian mobile number, or '' when the user left it empty. Returns null when invalid.
export function cleanPhone(raw) {
  const digits = (raw || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  if (!digits) return '';
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
