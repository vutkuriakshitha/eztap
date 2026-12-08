import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { reportUser, REPORT_REASONS, LIMITS } from '../lib/data';

// "Report this profile": goes to the admin page. One report per person per profile.
export default function ReportForm({ reportedUid, reportedName }) {
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('fake');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await reportUser({
        reporterUid: user.uid, reporterName: profile.name, reportedUid, reportedName, reason, details: details.trim(),
      });
      setDone(true);
    } catch (e2) {
      console.error('Report failed:', e2);
      setErr(e2.code === 'permission-denied'
        ? 'Could not send. You may have reported this profile already.'
        : 'Could not send your report. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) return <div className="form-success" role="status">Thanks. The EZTAP team will review your report.</div>;
  if (!open) {
    return <button type="button" className="btn btn-outline btn-block btn-danger" onClick={() => setOpen(true)}>Report this profile</button>;
  }
  return (
    <form className="card report-form" onSubmit={submit}>
      <h3>Report {reportedName}</h3>
      {err && <div className="form-error" role="alert">{err}</div>}
      <div className="field">
        <label htmlFor="rp-reason">What is wrong?</label>
        <select id="rp-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
          {Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="rp-details">Details (optional)</label>
        <textarea id="rp-details" maxLength={LIMITS.message} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What happened?" />
      </div>
      <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
        <button className="btn btn-solid" disabled={busy}>{busy ? 'Sending…' : 'Send report'}</button>
        <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
