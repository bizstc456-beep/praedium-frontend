import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { download, isFr } from '../utils/backend';
import DatePicker from './DatePicker';
import '../styles/dashboard.css';
import '../styles/features.css';

// Reports page: files for an accountant, QuickBooks Online or Xero.
export default function AccountingExport() {
  const { t, i18n } = useTranslation();
  const year = new Date().getFullYear();
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(`${year}-12-31`);
  const [format, setFormat] = useState('ledger');
  const [dateStyle, setDateStyle] = useState('iso');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const q = new URLSearchParams({ from, to, format, date_style: dateStyle, lang: isFr(i18n.language) ? 'fr' : 'en' });
      await download(`/api/accounting/export?${q.toString()}`, { fallbackName: 'praedium-export.csv' });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const setYear = (y) => { setFrom(`${y}-01-01`); setTo(`${y}-12-31`); };

  return (
    <div className="pd-card pd-acct" style={{ marginBottom: 28 }}>
      <h2 className="pd-section-title">{t('accounting.title')}</h2>
      <p className="pd-field-hint" style={{ marginTop: -6 }}>{t('accounting.intro')}</p>
      <div className="pd-acct-formats" role="radiogroup" aria-label={t('accounting.format')}>
        {['ledger', 'qbo', 'xero'].map((f) => (
          <label key={f} className={`pd-acct-format${format === f ? ' is-on' : ''}`}>
            <input type="radio" name="acct-format" value={f} checked={format === f} onChange={() => setFormat(f)} />
            <strong>{t(`accounting.f_${f}`)}</strong>
            <span>{t(`accounting.f_${f}_hint`)}</span>
          </label>
        ))}
      </div>
      <div className="pd-form-row">
        <div className="pd-field">
          <label htmlFor="acct-from">{t('accounting.from')}</label>
          <DatePicker id="acct-from" value={from} max={to || undefined} onChange={setFrom} required />
        </div>
        <div className="pd-field">
          <label htmlFor="acct-to">{t('accounting.to')}</label>
          <DatePicker id="acct-to" value={to} min={from || undefined} onChange={setTo} required />
        </div>
        <div className="pd-field">
          <label htmlFor="acct-date">{t('accounting.dateFormat')}</label>
          <select id="acct-date" className="pd-select" value={dateStyle} onChange={(e) => setDateStyle(e.target.value)}>
            <option value="iso">2026-03-31</option>
            <option value="dmy">31/03/2026</option>
            <option value="mdy">03/31/2026</option>
          </select>
        </div>
      </div>
      <div className="pd-form-actions">
        <button type="button" className="pd-btn pd-btn-primary" onClick={run} disabled={busy}>{busy ? t('accounting.preparing') : t('accounting.download')}</button>
        <button type="button" className="pd-link-btn" onClick={() => setYear(year - 1)}>{t('accounting.lastYear', { year: year - 1 })}</button>
        <button type="button" className="pd-link-btn" onClick={() => setYear(year)}>{t('accounting.thisYear', { year })}</button>
      </div>
      {error && <div className="pd-alert" style={{ marginTop: 12 }}>{error}</div>}
      <p className="pd-field-hint">{t(`accounting.how_${format}`)}</p>
    </div>
  );
}
