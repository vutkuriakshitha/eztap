import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  getOpenReports, markReportReviewed, setSuspended, getUserProfile, notify, REPORT_REASONS,
} from '../../lib/data';

// Admin: open reports, grouped by the reported account. Suspend, lift a suspension, or close the reports.
export default function Reports() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');

  async function load() {
    setLoading(true); setError('');
    try {
      const reports = await getOpenReports();
      const byUser = {};
      reports.forEach((r) => { (byUser[r.reportedUid] ||= []).push(r); });
      const list = await Promise.all(Object.entries(byUser).map(async ([uid, items]) => ({
        uid, items, profile: await getUserProfile(uid).catch(() => null),
      })));
      list.sort((a, b) => b.items.length - a.items.length);
      setGroups(list);
    } catch (e) {
      console.error(e);
      setError('Could not load reports.');
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function act(g, action) {
    if (busy) return;
    setBusy(g.uid); setMsg(''); setError('');
    const name = g.profile?.name || g.items[0].reportedName;
    try {
      if (action === 'suspend' || action === 'unsuspend') {
        const suspend = action === 'suspend';
        await setSuspended(g.uid, suspend);
        await notify(g.uid, user.uid, suspend
          ? 'Your account was suspended after reports. Contact EZTAP support to appeal.'
          : 'Your account is active again.', '', '/profile');
        setMsg(`${name}: ${suspend ? 'suspended' : 'suspension lifted'}.`);
      }
      // Either way, the reports have now been looked at.
      await Promise.all(g.items.map((r) => markReportReviewed(r.id)));
      if (action === 'dismiss') setMsg(`${name}: reports closed with no action.`);
      await load();
    } catch (e) {
      console.error(e);
      setError('Could not save that action. Please try again.');
    } finally { setBusy(''); }
  }

  return (
    <>
      <p style={{ color: 'var(--text2)', marginBottom: '1rem' }}>Reports from members. A suspended account cannot post, apply, review, vouch or be hired.</p>
      {msg && <div className="form-success">{msg}</div>}
      {error && <div className="form-error">{error}</div>}
      {loading && <div className="loading-wrap">Loading…</div>}
      {!loading && groups.length === 0 && (
        <div className="empty-state"><h3>No open reports</h3><p>When someone reports a profile, it shows up here.</p></div>
      )}
      <div className="task-list">
        {groups.map((g) => (
          <div className="card admin-req" key={g.uid}>
            <div className="admin-req-top">
              <div>
                <Link to={`/helpers/${g.uid}`} className="applicant-name">{g.profile?.name || g.items[0].reportedName}</Link>
                <div className="hp-date">
                  {g.items.length} report{g.items.length === 1 ? '' : 's'}
                  {g.profile?.suspended ? ' · currently suspended' : ''}
                </div>
              </div>
            </div>
            <ul style={{ margin: '0 0 1rem', paddingLeft: '1.1rem', color: 'var(--text2)' }}>
              {g.items.map((r) => (
                <li key={r.id}><b>{REPORT_REASONS[r.reason] || r.reason}</b> (from {r.reporterName}){r.details ? `: “${r.details}”` : ''}</li>
              ))}
            </ul>
            <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
              {g.profile?.suspended
                ? <button className="btn btn-outline" disabled={!!busy} onClick={() => act(g, 'unsuspend')}>Lift suspension</button>
                : <button className="btn btn-solid btn-danger" disabled={!!busy} onClick={() => act(g, 'suspend')}>{busy === g.uid ? 'Saving…' : 'Suspend account'}</button>}
              <button className="btn btn-outline" disabled={!!busy} onClick={() => act(g, 'dismiss')}>Close, no action</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
