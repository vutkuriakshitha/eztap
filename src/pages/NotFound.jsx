import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="app-shell" style={{ maxWidth: 560 }}>
      <div className="empty-state">
        <h3>Page not found</h3>
        <p>The link may be wrong, or the page was removed.</p>
        <div style={{ display: 'flex', gap: '.6rem', justifyContent: 'center', marginTop: '1rem', flexWrap: 'wrap' }}>
          <Link to="/" className="btn btn-solid">Go home</Link>
          <Link to="/browse-tasks" className="btn btn-outline">Browse tasks</Link>
        </div>
      </div>
    </div>
  );
}
