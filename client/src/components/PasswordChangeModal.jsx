import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../lib/api';
import './passwordChange.css';

export default function PasswordChangeModal({ recoveryToken, onClose, onRotated }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [success, setSuccess] = useState(false);
  const formRef = useRef(null), pending = useRef(false), alive = useRef(true);
  const clear = () => { setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); formRef.current?.reset(); };
  useEffect(() => {
    alive.current = true;
    const previous = document.activeElement;
    formRef.current?.querySelector('input')?.focus();
    return () => { alive.current = false; formRef.current?.reset(); previous?.focus?.(); };
  }, []);
  const length = [...newPassword].length;
  const valid = length >= 15 && length <= 128 && newPassword === confirmPassword && (recoveryToken || currentPassword);
  async function submit(event) {
    event.preventDefault(); if (!valid || pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const { data } = await api.post('/auth/password', { newPassword, confirmPassword, ...(recoveryToken ? { recoveryToken } : { currentPassword }) });
      // Keep the initiating session, without replaying login/welcome.
      localStorage.setItem('lm_token', data.token);
      if (alive.current) { clear(); setSuccess(true); onRotated(); }
    } catch (failure) { if (alive.current) setError(failure.response?.data?.error || 'Die Änderung ist fehlgeschlagen. Bitte erneut versuchen.'); }
    finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  function close() { if (pending.current) return; clear(); onClose(); }
  function keys(event) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    if (event.key === 'Tab') {
      const nodes = [...event.currentTarget.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }
  return createPortal(<div className="lm-password-backdrop" onKeyDown={keys}>
    <section className="lm-password-dialog" role="dialog" aria-modal="true" aria-labelledby="lm-password-title">
      <header><div><span className="lm-password-eyebrow">KONTOSICHERHEIT</span><h2 id="lm-password-title">Passwort ändern</h2></div><button type="button" aria-label="Schließen" onClick={close} disabled={busy}>×</button></header>
      {success ? <><p role="status">Passwort geändert. Dieses Gerät bleibt angemeldet. Andere Geräte müssen sich mit dem neuen Passwort anmelden.</p><button className="lm-password-submit" type="button" onClick={close}>Fertig</button></> : <form ref={formRef} onSubmit={submit}>
        <p>{recoveryToken ? 'Die zeitlich begrenzte Freigabe ersetzt das aktuelle Passwort. Sie funktioniert nur mit deiner angemeldeten Sitzung.' : 'Bestätige die Änderung mit deinem aktuellen Passwort.'}</p>
        {!recoveryToken && <label>Aktuelles Passwort<input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} disabled={busy} required /></label>}
        <label>Neues Passwort<input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} disabled={busy} required aria-describedby="lm-password-hint" /></label>
        <small id="lm-password-hint">15–128 Zeichen. Eine lange, einzigartige Passphrase verwenden.</small>
        <label>Neues Passwort bestätigen<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} disabled={busy} required /></label>
        {confirmPassword && confirmPassword !== newPassword && <small role="status">Die Passwörter stimmen nicht überein.</small>}
        {error && <p className="lm-password-error" role="alert">{error}</p>}
        {!recoveryToken && <details><summary>Aktuelles Passwort vergessen?</summary><p>Diese Sitzung geöffnet lassen. Die Administration kann eine einmalige, 30 Minuten gültige Freigabe erstellen. Den Freigabelink auf diesem angemeldeten Gerät öffnen. Dein neues Passwort wird ausschließlich hier eingegeben.</p></details>}
        <p className="lm-password-privacy">Presentify ist währenddessen deaktiviert. Externe Bildschirmaufnahmen werden dadurch nicht verhindert.</p>
        <button className="lm-password-submit" type="submit" disabled={!valid || busy}>{busy ? 'Wird geändert …' : 'Passwort sicher ändern'}</button>
      </form>}
    </section>
  </div>, document.getElementById('lm-workspace-portals'));
}
