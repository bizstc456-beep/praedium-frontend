import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';

// Settings: Interac e-Transfer tracking. Shows the landlord's private
// forwarding address, how to set up forwarding in Gmail or Outlook, Gmail's
// confirmation code when it arrives, and where tenants send their rent.
export default function EtransferSettings() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr-CA' : 'en-CA';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('gmail');
  const [copied, setCopied] = useState(false);
  const [payTo, setPayTo] = useState({ etransfer_email: '', cheque_payable_to: '' });
  const [saved, setSaved] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkNote, setCheckNote] = useState('');

  const call = async (body) => {
    const { data: { session } } = await supabase.auth.getSession();
    return apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/etransfer/settings`, {
      method: body ? 'PUT' : 'GET',
      headers: { Authorization: `Bearer ${session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  };

  const load = async () => {
    try {
      const d = await call();
      setData(d);
      setPayTo({ etransfer_email: d.etransfer_email || '', cheque_payable_to: d.cheque_payable_to || '' });
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = async () => {
    setChecking(true);
    setCheckNote('');
    await load();
    setChecking(false);
    setCheckNote(t('etransfer.checked', { time: new Date().toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) }));
  };

  useEffect(() => {
    if (window.location.hash === '#etransfer') {
      const el = document.getElementById('etransfer');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [data]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.inbound_address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: the address is selectable */ }
  };

  const savePayTo = async () => {
    setError('');
    setSaved('');
    try {
      await call(payTo);
      setSaved(t('etransfer.payToSaved'));
    } catch (err) {
      setError(err.message);
    }
  };

  const steps = tab === 'gmail'
    ? ['gmail1', 'gmail2', 'gmail3', 'gmail4', 'gmail5']
    : ['outlook1', 'outlook2', 'outlook3', 'outlook4'];
  const working = data && data.last_interac_email_at;
  // Automatic tracking by email forwarding is on hold for now (too many
  // steps for most landlords). Only landlords who already set it up see it.
  const showForwarding = !!(data && (data.last_interac_email_at || data.gmail_forward));

  return (
    <section className="pd-card" id="etransfer" style={{ marginBottom: 24 }}>
      <h2 style={{ marginTop: 0, fontSize: 18 }}>{t('etransfer.rentPaymentsTitle')}</h2>
      <p style={{ color: 'var(--pd-ink2)', marginTop: 0 }}>{t('etransfer.rentPaymentsIntro')}</p>
      {error && <div className="pd-alert">{error}</div>}
      {!data && !error && <p style={{ color: 'var(--pd-ink2)' }}>{t('settings.loading')}</p>}
      {data && (
        <>
          <p className="pd-ai-hint" style={{ marginTop: 0 }}>{t('etransfer.payToHint')}</p>
          <div className="pd-form-row">
            <div className="pd-field">
              <label htmlFor="etr-email">{t('etransfer.etransferEmail')}</label>
              <input id="etr-email" className="pd-input" type="email" value={payTo.etransfer_email}
                placeholder={data.account_email} onChange={(e) => setPayTo({ ...payTo, etransfer_email: e.target.value })} />
            </div>
            <div className="pd-field">
              <label htmlFor="etr-cheque">{t('etransfer.chequePayableTo')}</label>
              <input id="etr-cheque" className="pd-input" value={payTo.cheque_payable_to}
                onChange={(e) => setPayTo({ ...payTo, cheque_payable_to: e.target.value })} />
            </div>
          </div>
          <button type="button" className="pd-btn pd-btn-secondary" onClick={savePayTo}>{t('etransfer.savePayTo')}</button>
          {saved && <span className="pd-sig-ok">{saved}</span>}
        </>
      )}
      {data && showForwarding && (
        <>
          <p className="pd-ai-subhead">{t('etransfer.settingsTitle')}</p>
          <div className={`pd-etr-status ${working ? 'good' : ''}`}>
            {working
              ? t('etransfer.statusWorking', { date: new Date(data.last_interac_email_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) })
              : t('etransfer.statusWaiting')}
          </div>

          <p className="pd-ai-subhead">{t('etransfer.yourAddress')}</p>
          <div className="pd-etr-address">
            <code>{data.inbound_address}</code>
            <button type="button" className="pd-btn pd-btn-secondary" onClick={copy}>{copied ? t('etransfer.copied') : t('etransfer.copy')}</button>
          </div>
          <p className="pd-ai-hint">{t('etransfer.addressPrivate')}</p>

          {data.gmail_forward && (
            <div className="pd-ai-note pd-etr-gmail">
              <strong>{t('etransfer.gmailCodeTitle')}</strong>
              {data.gmail_forward.code && <span>{t('etransfer.gmailCode')} <code className="pd-etr-code">{data.gmail_forward.code}</code></span>}
              {data.gmail_forward.link && (
                <span>
                  <a className="pd-btn pd-btn-primary" href={data.gmail_forward.link} target="_blank" rel="noreferrer">{t('etransfer.gmailLinkButton')}</a>
                  <small>{t('etransfer.gmailLinkHint')}</small>
                </span>
              )}
            </div>
          )}

          <p className="pd-ai-subhead">{t('etransfer.howTo')}</p>
          <div className="pd-range-presets" style={{ marginBottom: 10 }}>
            <button type="button" className={`pd-btn ${tab === 'gmail' ? 'pd-btn-primary' : 'pd-btn-secondary'}`} onClick={() => setTab('gmail')}>Gmail</button>
            <button type="button" className={`pd-btn ${tab === 'outlook' ? 'pd-btn-primary' : 'pd-btn-secondary'}`} onClick={() => setTab('outlook')}>Outlook / Hotmail</button>
          </div>
          <ol className="pd-etr-steps">
            {steps.map((k) => <li key={k}>{t(`etransfer.${k}`, { address: data.inbound_address })}</li>)}
          </ol>
          <div className="pd-etr-refresh">
            <button type="button" className="pd-btn pd-btn-secondary" onClick={refresh} disabled={checking}>
              {checking ? t('etransfer.checking') : t('etransfer.refresh')}
            </button>
            {checkNote && !checking && (
              <span>{data.gmail_forward || data.last_interac_email_at ? checkNote : `${checkNote} ${t('etransfer.nothingYet')}`}</span>
            )}
          </div>

          <p className="pd-ai-disclaimer">{t('etransfer.privacy')}</p>
        </>
      )}
    </section>
  );
}
