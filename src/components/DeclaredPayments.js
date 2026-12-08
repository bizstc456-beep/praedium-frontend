import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import { formatUnitLabel } from '../utils/formatUnitLabel';

// Properties page: payments tenants say they made ("I sent my e-Transfer"),
// confirmed in one tap. Hidden when there's nothing waiting.
export default function DeclaredPayments({ onRecorded }) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr-CA' : 'en-CA';
  const [items, setItems] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const call = async (path, options = {}) => {
    const { data: { session } } = await supabase.auth.getSession();
    return apiRequest(`${process.env.REACT_APP_BACKEND_URL}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${session.access_token}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  };

  useEffect(() => {
    (async () => {
      try {
        const data = await call('/api/declarations');
        setItems(data.items || []);
      } catch { /* nothing to show */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (items.length && window.location.search.includes('review=payments')) {
      const el = document.getElementById('declared-payments');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [items.length]);

  if (!items.length) return null;

  const money = (cents) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
  const date = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(locale, { month: 'short', day: 'numeric' }) : '';
  };

  const act = async (item, action) => {
    if (action === 'reject' && !window.confirm(t('declared.rejectConfirm', { name: item.tenant ? item.tenant.name : '' }))) return;
    setBusyId(item.id);
    setError('');
    try {
      await call(`/api/declarations/${item.id}/${action}`, { method: 'POST', body: JSON.stringify({}) });
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      if (action === 'confirm' && onRecorded) onRecorded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="pd-card pd-etr-review" id="declared-payments">
      <h2 className="pd-section-title" style={{ margin: 0 }}>{t('declared.title', { count: items.length })}</h2>
      <p className="pd-ai-hint">{t('declared.hint')}</p>
      {error && <div className="pd-alert">{error}</div>}
      <ul className="pd-etr-list">
        {items.map((d) => (
          <li key={d.id} className="pd-etr-item">
            <div className="pd-etr-main">
              <strong className="pd-etr-amount">{money(d.amount)}</strong>
              <span className="pd-etr-from">
                {d.tenant ? d.tenant.name : '—'}
                {d.tenant && d.tenant.unit_label ? ` — ${formatUnitLabel(d.tenant.unit_label, t('properties.unitLabel'))}` : ''}
              </span>
              <span className="pd-etr-meta">
                {t(`declared.method_${(d.method || 'e-transfer').replace('-', '')}`)} · {t('declared.sentOn', { date: date(d.sent_date) })}
                {d.note ? ` · “${d.note}”` : ''}
              </span>
              {d.tenant && d.tenant.rent_amount && d.amount !== d.tenant.rent_amount && (
                <span className="pd-etr-reason">{t('declared.differs', { rent: money(d.tenant.rent_amount) })}</span>
              )}
            </div>
            <div className="pd-etr-actions">
              <button type="button" className="pd-btn pd-btn-primary" disabled={busyId === d.id} onClick={() => act(d, 'confirm')}>
                {busyId === d.id ? t('declared.working') : t('declared.confirm')}
              </button>
              <button type="button" className="pd-link-btn" disabled={busyId === d.id} onClick={() => act(d, 'reject')}>{t('declared.reject')}</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
