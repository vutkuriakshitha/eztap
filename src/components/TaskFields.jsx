import { CATEGORIES, CITIES, LIMITS } from '../lib/validation';

// The task form fields, shared by "Post a Task" and "Edit task".

export default function TaskFields({ value, onChange, idPrefix = 'task' }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  return (
    <>
      <div className="field">
        <label htmlFor={`${idPrefix}-title`}>Task title</label>
        <input id={`${idPrefix}-title`} required maxLength={LIMITS.title[1]} value={value.title} onChange={set('title')} placeholder="e.g. Fix leaking kitchen tap" />
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-category`}>Category</label>
        <select id={`${idPrefix}-category`} value={value.category} onChange={set('category')}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-description`}>Description</label>
        <textarea id={`${idPrefix}-description`} required maxLength={LIMITS.description[1]} value={value.description} onChange={set('description')} placeholder="Give helpers the details they'll need — what, when, and any specifics." />
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-budget`}>Your budget (₹)</label>
        <input id={`${idPrefix}-budget`} required type="number" min={LIMITS.budget[0]} max={LIMITS.budget[1]} step="1" value={value.budget} onChange={set('budget')} placeholder="500" />
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-city`}>City</label>
        <select id={`${idPrefix}-city`} value={value.city} onChange={set('city')}>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-address`}>Area or landmark (optional, shown publicly)</label>
        <input id={`${idPrefix}-address`} maxLength={LIMITS.address} value={value.address} onChange={set('address')} placeholder="e.g. Gachibowli, near DLF Cyber City" />
      </div>
    </>
  );
}
