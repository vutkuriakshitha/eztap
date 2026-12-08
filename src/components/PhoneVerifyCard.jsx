import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { cleanPhone } from '../lib/data';
import { sendPhoneCode, confirmPhoneCode, savePhoneBadge, phoneErrorMessage } from '../lib/phoneVerify';

// Step 1: enter a mobile number, get an SMS code. Step 2: type the code. Then the badge is saved.
// The number itself is kept by Firebase Auth, not on the public profile.
export default function PhoneVerifyCard() {
  const { user, profile, refreshProfile } = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function finish(fn) {
    setBusy(true); setMsg(''); setErr('');
    try {
      await fn();
      await refreshProfile();
      setMsg('Your phone number is verified. The 📱 badge is now on your profile.');
      setConfirmation(null); setCode('');
    } catch (e) {
      console.error('Phone verification failed:', e);
      setErr(phoneErrorMessage(e.code));
    } finally {
      setBusy(false);
    }
  }

  async function send(e) {
    e.preventDefault();
    setMsg(''); setErr('');
    const digits = cleanPhone(phone);
    if (!digits) { setErr('Enter a valid 10-digit Indian mobile number.'); return; }
    setBusy(true);
    try {
      setConfirmation(await sendPhoneCode(digits, 'phone-send-btn'));
      setMsg(`Code sent to +91 ${digits}. It can take a minute.`);
    } catch (e2) {
      console.error('Could not send the code:', e2);
      setErr(phoneErrorMessage(e2.code));
    } finally {
      setBusy(false);
    }
  }

  const verify = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) { setErr('The code has 6 digits.'); return; }
    finish(() => confirmPhoneCode(confirmation, code, profile.mode));
  };

  return (
    <div className="card">
      <h3 style={{ marginBottom: '.5rem' }}>
        Phone verification {profile?.phoneVerified && <span className="badge phone-b" style={{ display: 'inline-flex', marginLeft: 8 }}>📱 Phone verified</span>}
      </h3>
      {msg && <div className="form-success" role="status">{msg}</div>}
      {err && <div className="form-error" role="alert">{err}</div>}

      {profile?.phoneVerified ? (
        <p style={{ color: 'var(--text2)' }}>Your mobile number is confirmed by SMS. The number itself is never shown on your profile.</p>
      ) : user?.phoneNumber ? (
        // Already linked in Firebase Auth (e.g. the badge save failed last time): just save the badge.
        <button className="btn btn-solid" disabled={busy} onClick={() => finish(() => savePhoneBadge(profile.mode))}>Add my 📱 badge</button>
      ) : !confirmation ? (
        <form onSubmit={send}>
          <p style={{ color: 'var(--text2)', marginBottom: '1rem' }}>
            Confirm your mobile number with a one-time SMS code. Customers see a 📱 badge; your number stays private.
          </p>
          <div className="field">
            <label htmlFor="pv-phone">Mobile number</label>
            <input id="pv-phone" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
          </div>
          <button id="phone-send-btn" className="btn btn-solid" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <div className="field">
            <label htmlFor="pv-code">6-digit code</label>
            <input id="pv-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
          </div>
          <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
            <button className="btn btn-solid" disabled={busy}>{busy ? 'Checking…' : 'Verify'}</button>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => { setConfirmation(null); setCode(''); setMsg(''); }}>Use another number</button>
          </div>
        </form>
      )}
    </div>
  );
}
