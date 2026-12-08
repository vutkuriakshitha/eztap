import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import TrustRequests from '../components/admin/TrustRequests';
import Reports from '../components/admin/Reports';

const TABS = [
  ['trust', 'Trusted requests', TrustRequests],
  ['reports', 'Reports', Reports],
];

export default function Admin() {
  const { user, isAdmin } = useAuth();
  const [tab, setTab] = useState('trust');

  if (!isAdmin) {
    return (
      <div className="app-shell" style={{ maxWidth: 680 }}>
        <div className="card">
          <h3>Admin only</h3>
          <p style={{ color: 'var(--text2)', margin: '.6rem 0 1rem' }}>
            This account is not an admin. To make it one: Firebase console → Firestore Database → Start collection
            named <b>admins</b> → Document ID = the ID below → add any field (for example <code>role</code> = <code>admin</code>) → Save. Then refresh.
          </p>
          <code style={{ display: 'block', padding: '.8rem', background: 'var(--bg)', borderRadius: 10, wordBreak: 'break-all' }}>{user?.uid}</code>
        </div>
      </div>
    );
  }

  const Panel = TABS.find(([key]) => key === tab)[2];
  return (
    <>
      <div className="page-header">
        <div className="page-header-inner">
          <h1>Admin</h1>
          <p>Check that helpers are real, and act on reports.</p>
        </div>
      </div>
      <div className="app-shell" style={{ maxWidth: 860 }}>
        <div className="tabs admin-tabs" role="tablist">
          {TABS.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
        <Panel />
      </div>
    </>
  );
}
