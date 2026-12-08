import { trustChecks } from '../lib/trust';

// "3 of 5 checks done", with the list of checks. Shown on public helper profiles and on My Profile.
export default function TrustLevel({ profile, vouchCount = 0, compact = false }) {
  const checks = trustChecks(profile, vouchCount);
  const done = checks.filter((c) => c.done).length;
  return (
    <div className="trust-level" aria-label={`Trust level: ${done} of ${checks.length} checks done`}>
      <div className="trust-level-head">
        <strong>{done} of {checks.length} checks done</strong>
        <div className="gs-bar" aria-hidden="true"><i style={{ width: `${(done / checks.length) * 100}%` }} /></div>
      </div>
      {!compact && (
        <ul className="trust-level-list">
          {checks.map((c) => (
            <li key={c.key} className={c.done ? 'done' : ''}>
              <span aria-hidden="true">{c.done ? '✓' : '○'}</span>
              <span><b>{c.label}</b> <small>{c.help}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
