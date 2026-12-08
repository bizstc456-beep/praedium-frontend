import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PublicFrame from '../components/PublicFrame';
import PasswordInput from '../components/PasswordInput';
import { supabase } from '../utils/supabaseClient';
import { api } from '../utils/backend';

// Accepting a team invitation: create a login (new person) or sign in
// with an existing one, then join the account.
export default function JoinTeamPage() {
  const { token } = useParams();
  const { t, i18n } = useTranslation();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [mode, setMode] = useState('create'); // create | signin
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const d = await api(`/api/team/invite/${encodeURIComponent(token)}`, { auth: 'none' });
        setInvite(d.invite);
        if (d.invite.preferred_language && !i18n.language.startsWith(d.invite.preferred_language)) i18n.changeLanguage(d.invite.preferred_language);
      } catch (err) {
        setError(err.message);
      }
      const { data } = await supabase.auth.getSession();
      setSession(data.session);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const finish = () => { window.location.href = '/'; };

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/api/team/accept', { method: 'POST', body: { token } });
      finish();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'create') {
        try {
          await api('/api/team/join', { method: 'POST', auth: 'none', body: { token, password } });
        } catch (err) {
          if (err.data && err.data.code === 'exists') { setMode('signin'); setError(err.message); setBusy(false); return; }
          throw err;
        }
        const { error: signErr } = await supabase.auth.signInWithPassword({ email: invite.email, password });
        if (signErr) throw signErr;
        finish();
      } else {
        const { error: signErr } = await supabase.auth.signInWithPassword({ email: invite.email, password });
        if (signErr) throw new Error(t('join.wrongPassword'));
        await api('/api/team/accept', { method: 'POST', body: { token } });
        finish();
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const footer = <span>{t('join.footer')}</span>;
  if (!invite) {
    return (
      <PublicFrame footer={footer}>
        <div className="pd-card pd-join">{error ? <><h1>{t('join.invalidTitle')}</h1><p>{error}</p></> : <p className="pd-empty">{t('join.loading')}</p>}</div>
      </PublicFrame>
    );
  }

  const sameUser = session && session.user && String(session.user.email).toLowerCase() === invite.email;
  return (
    <PublicFrame footer={footer}>
      <div className="pd-card pd-join">
        <h1>{t('join.title', { owner: invite.owner_name || 'Praedium' })}</h1>
        <p>{t(`join.role_${invite.role}`)}</p>
        {error && <div className="pd-alert" role="alert">{error}</div>}
        {sameUser ? (
          <button type="button" className="pd-btn pd-btn-primary pd-btn-block" onClick={accept} disabled={busy}>{busy ? t('join.joining') : t('join.accept')}</button>
        ) : (
          <form onSubmit={submit}>
            {session && <p className="pd-field-hint">{t('join.otherSession', { email: session.user.email })}</p>}
            <div className="pd-field">
              <label htmlFor="join-email">{t('join.email')}</label>
              <input id="join-email" className="pd-input" value={invite.email} readOnly />
            </div>
            <div className="pd-field">
              <label htmlFor="join-password">{mode === 'create' ? t('join.choosePassword') : t('join.password')}</label>
              <PasswordInput id="join-password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'create' ? 'new-password' : 'current-password'} />
              {mode === 'create' && <small className="pd-field-hint">{t('join.passwordHint')}</small>}
            </div>
            <button type="submit" className="pd-btn pd-btn-primary pd-btn-block" disabled={busy || password.length < (mode === 'create' ? 8 : 1)}>
              {busy ? t('join.joining') : mode === 'create' ? t('join.createAndJoin') : t('join.signInAndJoin')}
            </button>
            <button type="button" className="pd-link-btn" style={{ marginTop: 10 }} onClick={() => { setMode(mode === 'create' ? 'signin' : 'create'); setError(''); }}>
              {mode === 'create' ? t('join.haveLogin') : t('join.noLogin')}
            </button>
          </form>
        )}
      </div>
    </PublicFrame>
  );
}
