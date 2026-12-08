import { CATEGORIES, CITIES, LIMITS } from './validation';

// The task form fields, shared by "Post a Task" and "Edit task" so both validate the same way.
export function emptyTask(city = 'Hyderabad') {
  return { title: '', category: CATEGORIES[0], description: '', budget: '', city, address: '' };
}

// Same limits as firestore.rules. Returns an error message, or '' when the task is valid.
export function taskProblem(t) {
  const title = t.title.trim();
  const description = t.description.trim();
  const budget = Number(t.budget);
  if (title.length < LIMITS.title[0] || title.length > LIMITS.title[1]) return `Title must be ${LIMITS.title[0]} to ${LIMITS.title[1]} characters.`;
  if (description.length < LIMITS.description[0] || description.length > LIMITS.description[1]) return `Description must be ${LIMITS.description[0]} to ${LIMITS.description[1]} characters.`;
  if (!Number.isFinite(budget) || budget < LIMITS.budget[0] || budget > LIMITS.budget[1]) return `Budget must be between ₹${LIMITS.budget[0]} and ₹${LIMITS.budget[1].toLocaleString('en-IN')}.`;
  if (!CATEGORIES.includes(t.category)) return 'Please pick a category.';
  if (!CITIES.includes(t.city)) return 'Please pick a city.';
  if (t.address.trim().length > LIMITS.address) return `Area must be at most ${LIMITS.address} characters.`;
  return '';
}

// The cleaned values that are saved to Firestore.
export function cleanTask(t) {
  return {
    title: t.title.trim(),
    category: t.category,
    description: t.description.trim(),
    budget: Math.round(Number(t.budget)),
    city: t.city,
    address: t.address.trim(),
  };
}
