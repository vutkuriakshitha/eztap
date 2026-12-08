import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getOpenTasks, CATEGORIES, CITIES } from '../lib/data';

// Filters live in the URL (?city=&category=&q=), so links from the landing page and the
// back button both work. City and category are filtered by Firestore; the text search
// filters the loaded tasks in the browser (Firestore has no full-text search).
export default function BrowseTasks() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const category = CATEGORIES.includes(params.get('category')) ? params.get('category') : '';
  const cityParam = params.get('city');
  // Default to the user's own city; "all" shows every city.
  const city = cityParam === 'all' ? '' : (CITIES.includes(cityParam) ? cityParam : (profile?.city || ''));
  const q = params.get('q') || '';

  const [tasks, setTasks] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(q);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    getOpenTasks({ city, category })
      .then((page) => { if (active) { setTasks(page.tasks); setCursor(page.cursor); setHasMore(page.hasMore); } })
      .catch((e) => { console.error('Browse load failed:', e); if (active) setError('Could not load tasks right now.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [city, category]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const page = await getOpenTasks({ city, category, cursor });
      setTasks((t) => [...t, ...page.tasks]);
      setCursor(page.cursor);
      setHasMore(page.hasMore);
    } catch (e) {
      console.error('Load more failed:', e);
      setError('Could not load more tasks.');
    } finally {
      setLoadingMore(false);
    }
  }

  function setParam(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return tasks;
    return tasks.filter((t) => `${t.title} ${t.description} ${t.category}`.toLowerCase().includes(needle));
  }, [tasks, q]);

  return (
    <>
      <div className="page-header">
        <div className="page-header-inner">
          <h1>Browse Open Tasks</h1>
          <p>Find tasks near you and apply to the ones that match your skills.</p>
        </div>
      </div>

      <div className="app-shell">
        <div className="browse-filters" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem', alignItems: 'flex-end' }}>
          <form className="field" style={{ flex: '2 1 240px', margin: 0 }} onSubmit={(e) => { e.preventDefault(); setParam('q', search.trim()); }} role="search">
            <label htmlFor="browse-q">Search</label>
            <input id="browse-q" type="search" value={search} onChange={(e) => { setSearch(e.target.value); if (!e.target.value) setParam('q', ''); }} placeholder="e.g. tap, cleaning, maths" />
          </form>
          <div className="field" style={{ flex: '1 1 160px', margin: 0 }}>
            <label htmlFor="browse-city">City</label>
            <select id="browse-city" value={city || 'all'} onChange={(e) => setParam('city', e.target.value)}>
              <option value="all">All cities</option>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: '1 1 200px', margin: 0 }}>
            <label htmlFor="browse-category">Category</label>
            <select id="browse-category" value={category} onChange={(e) => setParam('category', e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>

        {loading && <div className="loading-wrap">Loading tasks…</div>}
        {error && <div className="form-error" role="alert">{error}</div>}

        {!loading && !error && filtered.length === 0 && (
          <div className="empty-state">
            <h3>No open tasks match</h3>
            <p>Try another city or category, or clear the search.</p>
          </div>
        )}

        <div className="task-list">
          {filtered.map((task) => (
            <Link to={`/tasks/${task.id}`} className="task-card" key={task.id} style={{ display: 'block' }}>
              <div className="task-card-top">
                <h3>{task.title}</h3>
                <span className="status-pill status-open">Open</span>
              </div>
              <div className="task-meta">
                <span>📁 {task.category}</span>
                <span>📍 {task.city}</span>
              </div>
              <p className="task-desc">{task.description}</p>
              <div className="task-foot">
                <span className="budget">₹{task.budget}</span>
                <span className="btn btn-outline" style={{ pointerEvents: 'none' }}>View & Apply →</span>
              </div>
            </Link>
          ))}
        </div>

        {!loading && hasMore && (
          <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
            <button className="btn btn-outline" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more tasks'}</button>
          </div>
        )}
      </div>
    </>
  );
}
