import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabaseTenant as supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import DatePicker from './DatePicker';

const STATUS_TONE = { pending: 'neutral', confirmed: 'good', rejected: 'warn' };

// Tenant portal: how to pay rent, the lease's payment code, and "I sent my
// e-Transfer" so the landlord can confirm the payment in one tap.
export default function TenantPayRent({ info, rentAmount }) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr-CA' : 'en-CA';
  const method = (info && info.method) || 'etransfer';
  const [copied, setCopied] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [declarations, setDeclarations] = useState((info && info.declarations) || []);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [form, setForm] = useState({ amount: rentAmount ? (rentAmount / 100).toFixed(2) : '', sent_date: today, note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  if (!info || method === 'other' || method === 'pad') return null;
  const money = (cents) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
  const date = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(locale, { month: 'long', day: 'numeric' }) : '';
  };
  const declareMethod = { etransfer: 'e-transfer', cheque: 'cheque', cash: 'cash' }[method] || 'e-transfer';

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(''), 2000);
    } catch { /* selectable anyway */ }
  };

  const declare = async (e) => {
    e.preventDefault();
    setError('');
    setDone('');
    if (!(Number(form.amount) > 0)) { setError(t('payRent.enterAmount')); return; }
    setBusy(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/tenant-portal/declare-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ amount: Math.round(Number(form.amount) * 100), sent_date: form.sent_date, note: form.note, method: declareMethod }),
      });
      setDeclarations(data.declarations || []);
      setDone(data.status === 'confirmed' ? t('payRent.doneConfirmed') : t('payRent.donePending'));
      setFormOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const declareLabel = method === 'cheque' ? t('payRent.declareCheque') : method === 'cash' ? t('payRent.declareCash') : t('payRent.declareEtransfer');

  return (
    <div className="pd-card pd-payrent" style={{ marginBottom: 24 }}>
      <h2 className="pd-section-title">{t('payRent.title')}</h2>

      {method === 'etransfer' && (
        <>
          <p className="pd-tenant-renewal-lead">{t('payRent.etransferSimple', { amount: money(rentAmount) })}</p>
          {info.etransfer_email && (
            <div className="pd-etr-address">
              <code>{info.etransfer_email}</code>
              <button type="button" className="pd-btn pd-btn-secondary" onClick={() => copy(info.etransfer_email, 'email')}>
                {copied === 'email' ? t('etransfer.copied') : t('etransfer.copy')}
              </button>
            </div>
          )}
          {info.payment_code && (
            <>
              <p className="pd-ai-subhead">{t('payRent.codeTitle')}</p>
              <div className="pd-etr-address">
                <code className="pd-payrent-code">{info.payment_code}</code>
                <button type="button" className="pd-btn pd-btn-secondary" onClick={() => copy(info.payment_code, 'code')}>
                  {copied === 'code' ? t('etransfer.copied') : t('etransfer.copy')}
                </button>
              </div>
              <p className="pd-ai-hint">{t('payRent.codeHint')}</p>
            </>
          )}
          <details className="pd-payrent-tip">
            <summary>{t('payRent.recurringTitle')}</summary>
            <p>{t('payRent.recurring')}</p>
          </details>
        </>
      )}
      {method === 'cheque' && <p className="pd-tenant-renewal-lead">{t('payRent.cheque', { amount: money(rentAmount), name: info.cheque_payable_to || '—' })}</p>}
      {method === 'cash' && <p className="pd-tenant-renewal-lead">{t('payRent.cash', { amount: money(rentAmount) })}</p>}

      {done && <div className="pd-alert-success" style={{ margin: '12px 0' }}>{done}</div>}

      {!formOpen ? (
        <button type="button" className="pd-btn pd-btn-primary" style={{ marginTop: 12 }} onClick={() => { setFormOpen(true); setDone(''); }}>
          {declareLabel}
        </button>
      ) : (
        <form className="pd-payrent-form" onSubmit={declare}>
          <p className="pd-ai-hint" style={{ marginTop: 0 }}>{t('payRent.declareHint')}</p>
          <div className="pd-form-row">
            <div className="pd-field">
              <label htmlFor="declare-amount">{t('payRent.amountSent')}</label>
              <input id="declare-amount" className="pd-input" type="number" step="0.01" min="0" inputMode="decimal"
                value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
            <div className="pd-field">
              <label htmlFor="declare-date">{t('payRent.dateSent')}</label>
              <DatePicker id="declare-date" max={today} required
                value={form.sent_date} onChange={(d) => setForm({ ...form, sent_date: d })} />
            </div>
          </div>
          <div className="pd-field">
            <label htmlFor="declare-note">{t('payRent.note')}</label>
            <input id="declare-note" className="pd-input" value={form.note} placeholder={t('payRent.notePlaceholder')}
              onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          {error && <div className="pd-alert">{error}</div>}
          <div className="pd-form-actions">
            <button type="submit" className="pd-btn pd-btn-primary" disabled={busy}>{busy ? t('payRent.sending') : t('payRent.send')}</button>
            <button type="button" className="pd-btn pd-btn-secondary" onClick={() => setFormOpen(false)}>{t('payRent.cancel')}</button>
          </div>
        </form>
      )}

      {declarations.length > 0 && (
        <>
          <p className="pd-ai-subhead">{t('payRent.recentTitle')}</p>
          <ul className="pd-payrent-list">
            {declarations.map((d) => (
              <li key={d.id}>
                <span>{money(d.amount)} · {date(d.sent_date)}</span>
                <span className={`pd-badge ${STATUS_TONE[d.status] || 'muted'}`}>{t(`payRent.status_${d.status}`)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
