import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import { formatUnitLabel } from '../utils/formatUnitLabel';

// Properties page: Interac e-Transfers Praedium received but couldn't match
// for sure. One click records the payment (with text + receipt) and can
// remember the sender for next time. Hidden when there's nothing to review.
export default function EtransferReview({ onRecorded }) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr-CA' : 'en-CA';
  const [items, setItems] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [choice, setChoice] = useState({}); // item id -> tenant id
  const [remember, setRemember] = useState({}); // item id -> bool
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const call = async (path, options = {}) => {
    const { data: { session } } = await supabase.auth.getSession();
    return apiRequest(`${process.env.REACT_APP_BACKEND_URL}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${session.access_token}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  };

  const load = async () => {
    try {
      const data = await call('/api/etransfer/inbox');
      setItems(data.items || []);
      setTenants(data.tenants || []);
      const pre = {};
      const rem = {};
      (data.items || []).forEach((it) => { if (it.tenant_id) pre[it.id] = it.tenant_id; rem[it.id] = true; });
      setChoice(pre);
      setRemember(rem);
    } catch {
      /* tracking not set up yet: nothing to show */
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Link from the "to review" email: scroll to this panel.
  useEffect(() => {
    if (items.length && window.location.search.includes('review=etransfers')) {
      const el = document.getElementById('etransfer-review');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [items.length]);

  if (!items.length) return null;

  const money = (cents) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
  const when = (v) => new Date(v).toLocaleDateString(locale, { month: 'short', day: 'numeric' });

  const match = async (item) => {
    if (!choice[item.id]) { setError(t('etransfer.pickTenant')); return; }
    setBusyId(item.id);
    setError('');
    try {
      await call(`/api/etransfer/inbox/${item.id}/match`, {
        method: 'POST',
        body: JSON.stringify({ tenant_id: choice[item.id], remember_sender: !!remember[item.id] }),
      });
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      if (onRecorded) onRecorded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const ignore = async (item) => {
    setBusyId(item.id);
    try {
      await call(`/api/etransfer/inbox/${item.id}/ignore`, { method: 'POST' });
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="pd-card pd-etr-review" id="etransfer-review">
      <div className="pd-etr-review-head">
        <h2 className="pd-section-title" style={{ margin: 0 }}>{t('etransfer.reviewTitle', { count: items.length })}</h2>
        <Link to="/settings#etransfer" className="pd-link-btn">{t('etransfer.settingsLink')}</Link>
      </div>
      <p className="pd-ai-hint">{t('etransfer.reviewHint')}</p>
      {error && <div className="pd-alert">{error}</div>}
      <ul className="pd-etr-list">
        {items.map((it) => (
          <li key={it.id} className="pd-etr-item">
            <div className="pd-etr-main">
              <strong className="pd-etr-amount">{money(it.amount)}</strong>
              <span className="pd-etr-from">{t('etransfer.from', { name: it.sender_name || '—' })}</span>
              <span className="pd-etr-meta">
                {when(it.received_at)}
                {it.message ? ` · “${it.message}”` : ''}
              </span>
              {it.reason && <span className="pd-etr-reason">{t(`etransfer.reason_${it.reason}`, { defaultValue: '' })}</span>}
            </div>
            <div className="pd-etr-actions">
              <label className="pd-visually-hidden" htmlFor={`etr-tenant-${it.id}`}>{t('etransfer.tenant')}</label>
              <select
                id={`etr-tenant-${it.id}`}
                className="pd-select"
                value={choice[it.id] || ''}
                onChange={(e) => setChoice({ ...choice, [it.id]: e.target.value })}
              >
                <option value="">{t('etransfer.pickTenantOption')}</option>
                {tenants.map((tn) => (
                  <option key={tn.id} value={tn.id}>
                    {tn.name}{tn.unit_label ? ` — ${formatUnitLabel(tn.unit_label, t('properties.unitLabel'))}` : ''} · {money(tn.pending_amount || tn.rent_amount)}
                  </option>
                ))}
              </select>
              <label className="pd-check-row" htmlFor={`etr-remember-${it.id}`} style={{ margin: 0 }}>
                <input id={`etr-remember-${it.id}`} type="checkbox" checked={!!remember[it.id]}
                  onChange={(e) => setRemember({ ...remember, [it.id]: e.target.checked })} />
                <span>{t('etransfer.remember', { name: it.sender_name || '' })}</span>
              </label>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="pd-btn pd-btn-primary" disabled={busyId === it.id} onClick={() => match(it)}>
                  {busyId === it.id ? t('etransfer.recording') : t('etransfer.record')}
                </button>
                <button type="button" className="pd-link-btn" disabled={busyId === it.id} onClick={() => ignore(it)}>{t('etransfer.ignore')}</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
