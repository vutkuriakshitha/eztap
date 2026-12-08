import { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Stars } from '../components/Stars';
import Badges, { trustScore } from '../components/Badges';
import TaskFields from '../components/TaskFields';
import { useAuth } from '../context/AuthContext';
import {
  listenToTask, getApplicationsForTask, getApplicationsByHelper, getReviewForTask, applyToTask,
  assignHelperToTask, updateTaskStatus, cancelTask, deleteTask, createReview, getHelperSummary, notify,
  updateTaskDetails, withdrawFromTask, markHelperDone, getTaskContact, saveCustomerContact, saveHelperPhone,
  cleanPhone, LIMITS,
} from '../lib/data';
import { taskProblem, cleanTask } from '../lib/taskForm';

const STATUS_LABEL = {
  open: 'Open', assigned: 'Assigned', 'in-progress': 'In Progress',
  completed: 'Completed', cancelled: 'Cancelled',
};
const STATUS_CLASS = {
  open: 'status-open', assigned: 'status-assigned', 'in-progress': 'status-progress',
  completed: 'status-completed', cancelled: 'status-cancelled',
};

export default function TaskDetail() {
  const { taskId } = useParams();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [applicants, setApplicants] = useState([]);
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [applyMessage, setApplyMessage] = useState('');
  const [applying, setApplying] = useState(false);
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [myApplied, setMyApplied] = useState(false);
  const [editing, setEditing] = useState(null); // form values while editing, else null

  // Live task: status changes by the other person show up without a refresh.
  useEffect(() => {
    setLoading(true);
    return listenToTask(taskId, (t) => { setTask(t); setLoading(false); }, (e) => {
      console.error('Task listener failed:', e);
      setError('Could not load this task.');
      setLoading(false);
    });
  }, [taskId]);

  const isOwner = !!(task && user && task.customerId === user.uid);
  const isAssignedHelper = !!(task && user && task.helperId === user.uid);
  const status = task?.status;

  // Extra data that depends on who is looking.
  const loadExtras = useCallback(async () => {
    if (!task || !user) return;
    try {
      if (isOwner) {
        if (status === 'open') {
          const apps = await getApplicationsForTask(taskId, user.uid);
          const enriched = await Promise.all(apps.map(async (a) => {
            try { return { ...a, ...(await getHelperSummary(a.helperId)) }; } catch { return a; }
          }));
          // Most trusted first (Trusted, community, verified), then best rated.
          enriched.sort((a, b) => trustScore(b) - trustScore(a) || (b.ratingAvg || 0) - (a.ratingAvg || 0));
          setApplicants(enriched);
        }
        if (status === 'completed') setReviewSubmitted(!!(await getReviewForTask(taskId)));
      } else {
        const mine = await getApplicationsByHelper(user.uid);
        setMyApplied(mine.some((a) => a.taskId === taskId));
      }
    } catch (e) {
      console.error('Could not load task details:', e);
    }
  }, [task, user, isOwner, status, taskId]);

  useEffect(() => { loadExtras(); }, [loadExtras]);

  // Run an action with one busy flag, one success message and one error message.
  async function run(fn, okMsg, failMsg) {
    if (busy) return;
    setBusy(true); setActionMsg(''); setActionError('');
    try {
      await fn();
      if (okMsg) setActionMsg(okMsg);
    } catch (e) {
      console.error(e);
      setActionError(failMsg || 'Something went wrong. Refresh and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApply(e) {
    e.preventDefault();
    if (!user) { navigate('/login'); return; }
    if (!profile) { setActionError('Your account is not fully set up yet. Open My Work and press Try again.'); return; }
    setApplying(true);
    setActionMsg(''); setActionError('');
    try {
      // The rules read "email verified" from the login token, so make sure it is fresh.
      if (!user.emailVerified) { await user.reload(); await user.getIdToken(true); }
      await applyToTask(task, { uid: user.uid, name: profile.name, message: applyMessage.trim() });
      await notify(task.customerId, user.uid, `${profile.name} applied to "${task.title}"`, taskId);
      setMyApplied(true);
      setActionMsg('Application sent! The customer will see it on their task page.');
      setApplyMessage('');
    } catch (err) {
      console.error('Apply failed:', err);
      setActionError('Could not send your application. If you already applied, check My Work.');
    } finally {
      setApplying(false);
    }
  }

  const handleHire = (app) => run(async () => {
    // The rules check the hired name against the helper's current profile name.
    await assignHelperToTask(taskId, app.helperId, app.name || app.helperName);
    await notify(app.helperId, user.uid, `You were hired for "${task.title}" 🎉`, taskId);
    // Let everyone else who applied know the task is filled.
    await Promise.all(applicants.filter((a) => a.helperId !== app.helperId)
      .map((a) => notify(a.helperId, user.uid, `"${task.title}" was filled by another helper`, taskId)));
  }, `${app.name || app.helperName} has been hired.`, 'Could not hire this helper. The task may have changed — refresh and try again.');

  async function handleDelete() {
    if (!window.confirm('Delete this task permanently? This cannot be undone.')) return;
    await run(async () => {
      await deleteTask(taskId);
      navigate('/dashboard');
    }, '', 'Could not delete this task. Someone may have just applied. Refresh and try again.');
  }

  async function handleCancel() {
    const hired = status !== 'open';
    if (!window.confirm(hired
      ? `Cancel this task? ${task.helperName} will be told the task is cancelled.`
      : 'Cancel this task? Applicants will no longer be able to be hired.')) return;
    await run(async () => {
      await cancelTask(taskId);
      if (hired) await notify(task.helperId, user.uid, `"${task.title}" was cancelled by the customer`, taskId);
    }, 'Task cancelled.', 'Could not cancel this task.');
  }

  const handleStatus = (next) => run(async () => {
    await updateTaskStatus(taskId, next);
    const other = isAssignedHelper ? task.customerId : task.helperId;
    const label = { 'in-progress': 'started', completed: 'marked complete' }[next];
    if (label) await notify(other, user.uid, `"${task.title}" was ${label}`, taskId);
  }, '', 'Could not update task status.');

  const handleHelperDone = () => run(async () => {
    await markHelperDone(taskId);
    await notify(task.customerId, user.uid, `${task.helperName} says "${task.title}" is finished. Please confirm.`, taskId);
  }, 'The customer has been asked to confirm completion.', 'Could not send that. Please try again.');

  async function handleWithdraw() {
    if (!window.confirm('Withdraw from this task? The customer will be able to hire someone else.')) return;
    await run(async () => {
      await withdrawFromTask(taskId);
      await notify(task.customerId, user.uid, `${task.helperName} withdrew from "${task.title}"`, taskId);
    }, 'You have withdrawn from this task.', 'Could not withdraw. Please try again.');
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    const problem = taskProblem(editing);
    if (problem) { setActionError(problem); return; }
    await run(async () => {
      await updateTaskDetails(taskId, cleanTask(editing));
      setEditing(null);
    }, 'Task updated.', 'Could not save your changes.');
  }

  const handleReviewSubmit = (e) => {
    e.preventDefault();
    return run(async () => {
      await createReview({
        taskId,
        helperId: task.helperId,
        helperName: task.helperName,
        customerId: user.uid,
        customerName: profile?.name,
        rating: Number(reviewRating),
        text: reviewText.trim().slice(0, LIMITS.review),
      });
      await notify(task.helperId, user.uid, `You got a ${reviewRating}★ review for "${task.title}"`, taskId);
      setReviewSubmitted(true);
    }, '', 'Could not submit your review. Please try again.');
  };

  if (loading) return <div className="loading-wrap">Loading task…</div>;
  if (error) return <div className="app-shell"><div className="form-error">{error}</div></div>;
  if (!task) return <div className="app-shell"><div className="empty-state"><h3>Task not found</h3><p>It may have been deleted.</p><Link to="/browse-tasks" className="btn btn-solid" style={{ marginTop: '1rem' }}>Browse tasks</Link></div></div>;

  const showContact = (isOwner || isAssignedHelper) && task.helperId && ['assigned', 'in-progress', 'completed'].includes(status);

  return (
    <>
      <div className="page-header">
        <div className="page-header-inner">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '.75rem' }}>
            <h1>{task.title}</h1>
            <span className={`status-pill ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</span>
          </div>
          <p>📁 {task.category} · 📍 {task.city}{task.address ? `, ${task.address}` : ''} · Posted by {task.customerName}</p>
        </div>
      </div>

      <div className="app-shell" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {actionMsg && <div className="form-success" role="status">{actionMsg}</div>}
        {actionError && <div className="form-error" role="alert">{actionError}</div>}

        {editing ? (
          <div className="card">
            <h3 style={{ marginBottom: '1rem' }}>Edit task</h3>
            <form onSubmit={handleSaveEdit}>
              <TaskFields value={editing} onChange={setEditing} idPrefix="edit" />
              <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
                <button className="btn btn-solid" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
                <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </form>
          </div>
        ) : (
          <div className="card">
            <h3 style={{ marginBottom: '.6rem' }}>Description</h3>
            <p style={{ color: 'var(--text2)', whiteSpace: 'pre-line' }}>{task.description}</p>
            <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '.5rem' }}>
              <span className="budget" style={{ fontSize: '1.3rem' }}>₹{task.budget}</span>
              {task.helperName && <span style={{ fontSize: '.875rem', color: 'var(--text2)' }}>Helper: <Link to={`/helpers/${task.helperId}`} style={{ fontWeight: 700, color: 'var(--primary)' }}>{task.helperName}</Link></span>}
              {isOwner && status === 'open' && (
                <button className="btn btn-outline" onClick={() => setEditing({ ...task, budget: String(task.budget), address: task.address || '' })}>Edit task</button>
              )}
            </div>
          </div>
        )}

        {showContact && <ContactCard taskId={taskId} isOwner={isOwner} />}

        {!isOwner && status === 'open' && (
          <div className="card">
            <h3 style={{ marginBottom: '.75rem' }}>Apply for this task</h3>
            {!user && (
              <p style={{ marginBottom: '1rem', color: 'var(--text2)' }}>
                <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>Log in</Link> or{' '}
                <Link to="/signup" style={{ color: 'var(--primary)', fontWeight: 600 }}>sign up</Link> to apply.
              </p>
            )}
            {user && myApplied && (
              <p style={{ color: 'var(--green)', fontWeight: 600 }}>✓ You've already applied to this task.</p>
            )}
            {user && !myApplied && profile?.suspended && (
              <p style={{ color: 'var(--text2)' }}>Your account is suspended, so you cannot apply right now.</p>
            )}
            {user && !myApplied && !profile?.suspended && !profile?.verified && (
              <p style={{ color: 'var(--text2)' }}>
                To keep customers safe, helpers must verify their email before applying.{' '}
                <Link to="/profile" style={{ color: 'var(--primary)', fontWeight: 600 }}>Verify my email</Link> (one click with Google).
              </p>
            )}
            {user && !myApplied && !profile?.suspended && profile?.verified && (
              <form onSubmit={handleApply}>
                {!profile?.phoneVerified && (
                  <p style={{ fontSize: '.82rem', color: 'var(--text2)', marginBottom: '.75rem' }}>
                    Tip: customers prefer helpers with more checks. <Link to="/profile" style={{ color: 'var(--primary)', fontWeight: 600 }}>Verify your phone</Link> to get the 📱 badge.
                  </p>
                )}
                <div className="field">
                  <label htmlFor="apply-message">Message to the customer (optional)</label>
                  <textarea
                    id="apply-message"
                    maxLength={LIMITS.message}
                    value={applyMessage}
                    onChange={(e) => setApplyMessage(e.target.value)}
                    placeholder="Briefly say why you're a good fit and your availability."
                  />
                </div>
                <button className="btn btn-solid" disabled={applying}>
                  {applying ? 'Sending…' : 'Apply Now'}
                </button>
              </form>
            )}
          </div>
        )}

        {isOwner && status === 'open' && (
          <div className="card">
            <h3 style={{ marginBottom: '1rem' }}>Applicants ({applicants.length})</h3>
            {applicants.length === 0 && <p style={{ color: 'var(--text2)' }}>No applications yet. Check back soon.</p>}
            {applicants.map((app) => (
              <div className="applicant-card" key={app.id}>
                <div className="applicant-head">
                  <div className="who">
                    <div className="helper-avatar" style={{ width: 46, height: 46, fontSize: '.85rem' }}>
                      {(app.helperName || '?').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()}
                    </div>
                    <div>
                      <Link to={`/helpers/${app.helperId}`} className="applicant-name">{app.helperName}</Link>
                      <div className="applicant-badges">
                        <Badges trusted={app.trusted} idChecked={app.idChecked} phoneVerified={app.phoneVerified} verified={app.verified} vouchCount={app.vouchCount} suspended={app.suspended} showUnverified />
                        {app.ratingCount > 0
                          ? <span className="rating-chip"><Stars value={app.ratingAvg} size=".8rem" /> {app.ratingAvg.toFixed(1)} ({app.ratingCount})</span>
                          : <span className="rating-chip rating-new">New helper · no reviews yet</span>}
                        <span className="rating-chip">{app.completed || 0} tasks completed</span>
                      </div>
                    </div>
                  </div>
                  <div className="applicant-actions">
                    <Link to={`/helpers/${app.helperId}`} className="btn btn-outline">View profile</Link>
                    <button className="btn btn-solid" disabled={busy || app.suspended} title={app.suspended ? 'This account is suspended' : undefined} onClick={() => handleHire(app)}>{busy ? 'Please wait…' : 'Hire'}</button>
                  </div>
                </div>
                {app.skills && <div className="applicant-skills">{app.skills}</div>}
                {app.message && <div className="applicant-msg">“{app.message}”</div>}
              </div>
            ))}
          </div>
        )}

        {isOwner && (status === 'assigned' || status === 'in-progress') && (
          <div className="card">
            <h3 style={{ marginBottom: '.75rem' }}>Manage Task</h3>
            {status === 'assigned' && (
              <p style={{ color: 'var(--text2)', marginBottom: '1rem' }}>{task.helperName} has been hired. Mark progress as work happens.</p>
            )}
            {status === 'in-progress' && task.helperDone && (
              <div className="form-success">{task.helperName} says the work is finished. Please check and confirm.</div>
            )}
            <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
              {status === 'assigned' && <button className="btn btn-solid" disabled={busy} onClick={() => handleStatus('in-progress')}>Mark as In Progress</button>}
              {status === 'in-progress' && <button className="btn btn-solid" disabled={busy} onClick={() => handleStatus('completed')}>Mark as Completed</button>}
              <button className="btn btn-outline btn-danger" disabled={busy} onClick={handleCancel}>Cancel task</button>
            </div>
          </div>
        )}

        {isAssignedHelper && (status === 'assigned' || status === 'in-progress') && (
          <div className="card">
            <h3 style={{ marginBottom: '.5rem' }}>You're hired for this task 🎉</h3>
            <p style={{ color: 'var(--text2)', marginBottom: '1rem' }}>
              Current status: <strong>{STATUS_LABEL[status]}</strong>. The customer marks the task complete when you're done.
            </p>
            <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
              {status === 'assigned' && <button className="btn btn-solid" disabled={busy} onClick={() => handleStatus('in-progress')}>Start Work</button>}
              {status === 'assigned' && <button className="btn btn-outline btn-danger" disabled={busy} onClick={handleWithdraw}>Withdraw</button>}
              {status === 'in-progress' && !task.helperDone && <button className="btn btn-solid" disabled={busy} onClick={handleHelperDone}>I've finished the work</button>}
              {status === 'in-progress' && task.helperDone && <span style={{ color: 'var(--green)', fontWeight: 600 }}>✓ Waiting for the customer to confirm.</span>}
            </div>
          </div>
        )}

        {isOwner && status === 'open' && (
          applicants.length === 0 ? (
            <div className="card" style={{ alignSelf: 'flex-start' }}>
              <h3 style={{ marginBottom: '.4rem' }}>Posted by mistake?</h3>
              <p style={{ color: 'var(--text2)', marginBottom: '1rem' }}>Nobody has applied yet, so you can delete this task completely.</p>
              <button className="btn btn-outline btn-danger" disabled={busy} onClick={handleDelete}>Delete task</button>
            </div>
          ) : (
            <button className="btn btn-outline" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={handleCancel}>Cancel task</button>
          )
        )}

        {isOwner && status === 'completed' && !reviewSubmitted && (
          <div className="card">
            <h3 style={{ marginBottom: '.75rem' }}>Rate {task.helperName}</h3>
            <form onSubmit={handleReviewSubmit}>
              <div className="field">
                <label htmlFor="review-rating">Rating</label>
                <select id="review-rating" value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))}>
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}{'☆'.repeat(5 - n)} ({n})</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="review-text">Review (optional)</label>
                <textarea id="review-text" maxLength={LIMITS.review} value={reviewText} onChange={(e) => setReviewText(e.target.value)} placeholder="How did it go?" />
              </div>
              <button className="btn btn-solid" disabled={busy}>{busy ? 'Submitting…' : 'Submit Review'}</button>
            </form>
          </div>
        )}
        {isOwner && status === 'completed' && reviewSubmitted && (
          <div className="form-success">Thanks — your review has been submitted! You can also <Link to={`/helpers/${task.helperId}`}>vouch for {task.helperName}</Link> on their profile.</div>
        )}
      </div>
    </>
  );
}

// Private contact details, visible only to the customer and the hired helper (enforced by the rules).
function ContactCard({ taskId, isOwner }) {
  const [contact, setContact] = useState(undefined); // undefined = loading, null = none
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getTaskContact(taskId)
      .then((c) => {
        if (!active) return;
        setContact(c);
        setAddress(c?.fullAddress || '');
        setPhone(isOwner ? (c?.customerPhone || '') : (c?.helperPhone || ''));
      })
      .catch((e) => { console.error(e); if (active) setContact(null); });
    return () => { active = false; };
  }, [taskId, isOwner]);

  async function save(e) {
    e.preventDefault();
    setMsg(''); setErr('');
    const clean = cleanPhone(phone);
    if (clean === null) { setErr('Enter a valid 10-digit Indian mobile number, or leave it empty.'); return; }
    setSaving(true);
    try {
      if (isOwner) await saveCustomerContact(taskId, { fullAddress: address.trim().slice(0, LIMITS.fullAddress), customerPhone: clean });
      else await saveHelperPhone(taskId, clean);
      setContact((c) => ({ ...(c || {}), ...(isOwner ? { fullAddress: address.trim(), customerPhone: clean } : { helperPhone: clean }) }));
      setMsg('Saved.');
    } catch (e2) {
      console.error(e2);
      setErr(isOwner ? 'Could not save.' : 'Could not save. Ask the customer to add their contact details first.');
    } finally {
      setSaving(false);
    }
  }

  if (contact === undefined) return null;
  return (
    <div className="card">
      <h3 style={{ marginBottom: '.5rem' }}>Contact details</h3>
      <p style={{ color: 'var(--text2)', fontSize: '.85rem', marginBottom: '1rem' }}>Only you and the other person on this task can see this.</p>
      <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 1rem', display: 'grid', gap: '.35rem' }}>
        <li><b>Address:</b> {contact?.fullAddress || 'Not added yet'}</li>
        <li><b>Customer phone:</b> {contact?.customerPhone ? <a href={`tel:${contact.customerPhone}`}>{contact.customerPhone}</a> : 'Not added yet'}</li>
        <li><b>Helper phone:</b> {contact?.helperPhone ? <a href={`tel:${contact.helperPhone}`}>{contact.helperPhone}</a> : 'Not added yet'}</li>
      </ul>
      {msg && <div className="form-success" role="status">{msg}</div>}
      {err && <div className="form-error" role="alert">{err}</div>}
      <form onSubmit={save}>
        {isOwner && (
          <div className="field">
            <label htmlFor="contact-address">Full address</label>
            <input id="contact-address" maxLength={LIMITS.fullAddress} value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        )}
        <div className="field">
          <label htmlFor="contact-phone">Your mobile number</label>
          <input id="contact-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
        </div>
        <button className="btn btn-outline" disabled={saving}>{saving ? 'Saving…' : 'Save contact details'}</button>
      </form>
    </div>
  );
}
