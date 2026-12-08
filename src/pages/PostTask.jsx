import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createTask, cleanPhone, LIMITS } from '../lib/data';
import TaskFields from '../components/TaskFields';
import { emptyTask, taskProblem, cleanTask } from '../lib/taskForm';

export default function PostTask() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [task, setTask] = useState(() => emptyTask(profile?.city || 'Hyderabad'));
  const [fullAddress, setFullAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!profile) { setError('Your account is not fully set up yet. Open My Tasks and press Try again.'); return; }
    if (profile.suspended) { setError('Your account is suspended, so you cannot post tasks right now.'); return; }

    const problem = taskProblem(task);
    if (problem) { setError(problem); return; }
    const customerPhone = cleanPhone(phone);
    if (customerPhone === null) { setError('Enter a valid 10-digit Indian mobile number, or leave it empty.'); return; }

    setLoading(true);
    try {
      const taskId = await createTask(
        { ...cleanTask(task), customerId: user.uid, customerName: profile.name },
        { fullAddress: fullAddress.trim(), customerPhone },
      );
      navigate(`/tasks/${taskId}`);
    } catch (err) {
      console.error('Post task failed:', err);
      setError('Could not post your task. Please check the details and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div className="page-header-inner">
          <h1>Post a Task</h1>
          <p>Describe what you need help with — nearby verified helpers will see it and apply.</p>
        </div>
      </div>

      <div className="app-shell" style={{ maxWidth: 640 }}>
        <div className="card">
          {error && <div className="form-error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <TaskFields value={task} onChange={setTask} idPrefix="post" />

            <h3 style={{ margin: '1.5rem 0 .25rem' }}>Private details</h3>
            <p style={{ color: 'var(--text2)', fontSize: '.85rem', marginBottom: '1rem' }}>
              Only the helper you hire can see these.
            </p>
            <div className="field">
              <label htmlFor="post-full-address">Full address (optional)</label>
              <input id="post-full-address" maxLength={LIMITS.fullAddress} value={fullAddress} onChange={(e) => setFullAddress(e.target.value)} placeholder="Flat / house number, street" />
            </div>
            <div className="field">
              <label htmlFor="post-phone">Your mobile number (optional)</label>
              <input id="post-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
            </div>

            <button className="btn btn-solid btn-block btn-lg" disabled={loading}>
              {loading ? 'Posting…' : 'Post Task'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
