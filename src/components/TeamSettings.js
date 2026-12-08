import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SettingsRow from './SettingsRow';
import { api, longDate } from '../utils/backend';

// Settings: invite people to help manage the account.
export default function TeamSettings() {
  const { t, i18n } = useTranslation();
  const [members, setMembers] = useState(null);
  const [form, setForm] = useState({ email: '', name: '', role: 'manager' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const d = await api('/api/team');
      setMembers(d.members || []);
    } catch (err) {
      setError(err.message);
      setMembers([]);
    }
  };
  useEffect(() => { load(); }, []);

  const invite = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api('/api/team/invite', { method: 'POST', body: form });
      setMsg(t('team.invited', { email: form.email }));
      setForm({ email: '', name: '', role: 'manager' });
      setOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn, okMsg) => {
    setError('');
    setMsg('');
    try { await fn(); if (okMsg) setMsg(okMsg); await load(); } catch (err) { setError(err.message); }
  };

  return (
    <SettingsRow title={t('team.title')} description={t('team.description')}>
      {error && <div className="pd-alert">{error}</div>}
      {msg && <p className="pd-set-ok">{msg}</p>}
      {members && members.length > 0 && (
        <ul className="pd-team-list">
          {members.map((m) => (
            <li key={m.id}>
              <div className="pd-team-who">
                <strong>{m.name || m.email}</strong>
                <span className="pd-set-muted">{[m.name ? m.email : null, m.status === 'invited' ? t('team.invitedOn', { date: longDate(String(m.invited_at).slice(0, 10), i18n.language, { month: 'short', day: 'numeric' }) }) : null].filter(Boolean).join(' · ')}</span>
              </div>
              <select
                className="pd-select pd-select-sm"
                value={m.role}
                onChange={(e) => act(() => api(`/api/team/${m.id}`, { method: 'PUT', body: { role: e.target.value } }))}
                aria-label={t('team.role')}
              >
                <option value="manager">{t('team.role_manager')}</option>
                <option value="viewer">{t('team.role_viewer')}</option>
              </select>
              {m.status === 'invited' && <button type="button" className="pd-link-btn" onClick={() => act(() => api(`/api/team/${m.id}/resend`, { method: 'POST', body: {} }), t('team.resent'))}>{t('team.resend')}</button>}
              <button type="button" className="pd-link-btn pd-danger-link" onClick={() => { if (window.confirm(t('team.removeConfirm', { who: m.name || m.email }))) act(() => api(`/api/team/${m.id}`, { method: 'DELETE' })); }}>{t('team.remove')}</button>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <form className="pd-team-form" onSubmit={invite}>
          <label className="pd-visually-hidden" htmlFor="team-email">{t('team.email')}</label>
          <input id="team-email" type="email" className="pd-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t('team.email')} required />
          <label className="pd-visually-hidden" htmlFor="team-name">{t('team.name')}</label>
          <input id="team-name" className="pd-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('team.name')} />
          <label className="pd-visually-hidden" htmlFor="team-role">{t('team.role')}</label>
          <select id="team-role" className="pd-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="manager">{t('team.role_manager')}</option>
            <option value="viewer">{t('team.role_viewer')}</option>
          </select>
          <p className="pd-field-hint">{t(`team.roleHint_${form.role}`)}</p>
          <div className="pd-set-actions">
            <button type="submit" className="pd-btn pd-btn-primary" disabled={busy}>{busy ? t('team.sending') : t('team.send')}</button>
            <button type="button" className="pd-btn pd-btn-secondary" onClick={() => setOpen(false)}>{t('team.cancel')}</button>
          </div>
        </form>
      ) : (
        <div className="pd-set-actions">
          <button type="button" className="pd-btn pd-btn-secondary" onClick={() => setOpen(true)}>{t('team.invite')}</button>
        </div>
      )}
    </SettingsRow>
  );
}
