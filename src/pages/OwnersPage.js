import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AppShell from '../components/AppShell';
import StatementView from '../components/StatementView';
import { api, download, money, longDate, toCents, todayStr, isFr } from '../utils/backend';
import DatePicker from '../components/DatePicker';
import '../styles/dashboard.css';
import '../styles/features.css';

const EMPTY = { name: '', company: '', email: '', phone: '', preferred_language: 'fr', management_fee_pct: '', notes: '', property_ids: [] };
const thisMonth = () => todayStr().slice(0, 7);
const portalUrl = (token) => `${window.location.origin}/owner/${token}`;

function OwnerForm({ initial, properties, onSaved, onCancel }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggle = (id) => setForm({ ...form, property_ids: form.property_ids.includes(id) ? form.property_ids.filter((x) => x !== id) : [...form.property_ids, id] });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { ...form, management_fee_pct: String(form.management_fee_pct || '0').replace(',', '.') };
      const data = initial.id
        ? await api(`/api/owners/${initial.id}`, { method: 'PUT', body })
        : await api('/api/owners', { method: 'POST', body });
      await api(`/api/owners/${data.owner.id}/properties`, { method: 'PUT', body: { property_ids: form.property_ids } });
      onSaved(data.owner);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="pd-card pd-lst-new" onSubmit={submit}>
      <h2 className="pd-section-title">{initial.id ? t('owners.editOwner') : t('owners.newOwner')}</h2>
      {error && <div className="pd-alert">{error}</div>}
      <div className="pd-form-row">
        <div className="pd-field"><label htmlFor="ow-name">{t('owners.name')}</label><input id="ow-name" className="pd-input" value={form.name} onChange={set('name')} required /></div>
        <div className="pd-field"><label htmlFor="ow-co">{t('owners.company')}</label><input id="ow-co" className="pd-input" value={form.company} onChange={set('company')} /></div>
      </div>
      <div className="pd-form-row">
        <div className="pd-field"><label htmlFor="ow-email">{t('owners.email')}</label><input id="ow-email" type="email" className="pd-input" value={form.email} onChange={set('email')} /></div>
        <div className="pd-field"><label htmlFor="ow-phone">{t('owners.phone')}</label><input id="ow-phone" type="tel" className="pd-input" value={form.phone} onChange={set('phone')} /></div>
        <div className="pd-field">
          <label htmlFor="ow-lang">{t('owners.language')}</label>
          <select id="ow-lang" className="pd-select" value={form.preferred_language} onChange={set('preferred_language')}>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="pd-field">
          <label htmlFor="ow-fee">{t('owners.feePct')}</label>
          <input id="ow-fee" className="pd-input" inputMode="decimal" value={form.management_fee_pct} onChange={set('management_fee_pct')} placeholder="0" />
          <small className="pd-field-hint">{t('owners.feeHint')}</small>
        </div>
      </div>
      <fieldset className="pd-fieldset">
        <legend>{t('owners.buildings')}</legend>
        {properties.length === 0 ? <p className="pd-empty">{t('owners.noProperties')}</p> : (
          <div className="pd-chip-grid">
            {properties.map((p) => {
              const taken = p.owner_id && p.owner_id !== initial.id;
              const on = form.property_ids.includes(p.id);
              return (
                <label key={p.id} className={`pd-chip-check${on ? ' is-on' : ''}`} title={taken && !on ? t('owners.belongsToOther') : ''}>
                  <input type="checkbox" checked={on} onChange={() => toggle(p.id)} />
                  <span>{p.address}{taken && !on ? ' *' : ''}</span>
                </label>
              );
            })}
          </div>
        )}
      </fieldset>
      <div className="pd-field"><label htmlFor="ow-notes">{t('owners.notes')}</label><textarea id="ow-notes" className="pd-input" rows={2} value={form.notes} onChange={set('notes')} /></div>
      <div className="pd-form-actions">
        <button type="submit" className="pd-btn pd-btn-primary" disabled={busy}>{busy ? t('owners.saving') : t('owners.save')}</button>
        <button type="button" className="pd-btn pd-btn-secondary" onClick={onCancel}>{t('owners.cancel')}</button>
      </div>
    </form>
  );
}

function OwnerStatement({ owner, onBack, onChanged }) {
  const { t, i18n } = useTranslation();
  const lang = isFr(i18n.language) ? 'fr' : 'en';
  const [month, setMonth] = useState(thisMonth());
  const [st, setSt] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [payout, setPayout] = useState({ payout_date: todayStr(), amount: '', method: '', note: '' });
  const [token, setToken] = useState(owner.share_token);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([api(`/api/owners/${owner.id}/statement?month=${month}`), api(`/api/owners/${owner.id}/payouts`)]);
      setSt(s.statement);
      setPayouts(p.payouts || []);
    } catch (err) {
      setError(err.message);
    }
  }, [owner.id, month]);
  useEffect(() => { load(); }, [load]);

  const run = async (key, fn, okMsg) => {
    setBusy(key);
    setError('');
    setMsg('');
    try { await fn(); if (okMsg) setMsg(okMsg); } catch (err) { setError(err.message); } finally { setBusy(''); }
  };

  const addPayout = (e) => {
    e.preventDefault();
    run('payout', async () => {
      await api(`/api/owners/${owner.id}/payouts`, { method: 'POST', body: { ...payout, amount: toCents(payout.amount) } });
      setPayout({ payout_date: todayStr(), amount: '', method: '', note: '' });
      await load();
    });
  };

  return (
    <div>
      <button type="button" className="pd-link-btn" onClick={onBack}>← {t('owners.back')}</button>
      <div className="pd-page-header-row" style={{ marginTop: 8 }}>
        <div className="pd-page-header">
          <h1>{owner.name}</h1>
          <p>{[owner.company, owner.email].filter(Boolean).join(' · ')}</p>
        </div>
        <DatePicker mode="month" className="pd-month" value={month} onChange={(m) => setMonth(m || thisMonth())} ariaLabel={t('owners.month')} clearable={false} />
      </div>
      {error && <div className="pd-alert">{error}</div>}
      {msg && <div className="pd-alert pd-alert-success">{msg}</div>}

      <div className="pd-card pd-owner-actions">
        <button type="button" className="pd-btn pd-btn-secondary" onClick={() => run('pdf', () => download(`/api/owners/${owner.id}/statement/pdf?month=${month}&lang=${owner.preferred_language || 'fr'}`, { fallbackName: 'statement.pdf' }))}>{t('owners.downloadPdf')}</button>
        <button type="button" className="pd-btn pd-btn-primary" disabled={!owner.email || busy === 'email'} onClick={() => run('email', () => api(`/api/owners/${owner.id}/statement/email`, { method: 'POST', body: { month } }), t('owners.emailed', { email: owner.email }))}>
          {busy === 'email' ? t('owners.sending') : t('owners.emailOwner')}
        </button>
        <span className="pd-spacer" />
        <div className="pd-owner-link">
          <span className="pd-set-muted">{t('owners.portalLink')}</span>
          <code className="pd-set-code">{portalUrl(token)}</code>
          <button type="button" className="pd-link-btn" onClick={() => navigator.clipboard && navigator.clipboard.writeText(portalUrl(token)).then(() => setMsg(t('owners.linkCopied')))}>{t('owners.copy')}</button>
          <button type="button" className="pd-link-btn" onClick={() => { if (window.confirm(t('owners.newLinkConfirm'))) run('link', async () => { const d = await api(`/api/owners/${owner.id}/link`, { method: 'POST', body: {} }); setToken(d.owner.share_token); onChanged(); }, t('owners.newLinkDone')); }}>{t('owners.newLink')}</button>
        </div>
      </div>

      {st ? <StatementView statement={st} lang={lang} /> : <p className="pd-empty">{t('owners.loading')}</p>}

      <div className="pd-card" style={{ marginTop: 18 }}>
        <h2 className="pd-section-title">{t('owners.payoutsTitle')}</h2>
        <form className="pd-form-row pd-payout-form" onSubmit={addPayout}>
          <div className="pd-field"><label htmlFor="po-date">{t('owners.date')}</label><DatePicker id="po-date" value={payout.payout_date} onChange={(d) => setPayout({ ...payout, payout_date: d })} required /></div>
          <div className="pd-field"><label htmlFor="po-amt">{t('owners.amount')}</label><input id="po-amt" className="pd-input" inputMode="decimal" value={payout.amount} onChange={(e) => setPayout({ ...payout, amount: e.target.value })} required /></div>
          <div className="pd-field"><label htmlFor="po-method">{t('owners.method')}</label><input id="po-method" className="pd-input" value={payout.method} onChange={(e) => setPayout({ ...payout, method: e.target.value })} placeholder={t('owners.methodPlaceholder')} /></div>
          <div className="pd-field"><label htmlFor="po-note">{t('owners.note')}</label><input id="po-note" className="pd-input" value={payout.note} onChange={(e) => setPayout({ ...payout, note: e.target.value })} /></div>
          <div className="pd-field pd-field-end"><button type="submit" className="pd-btn pd-btn-secondary" disabled={busy === 'payout'}>{t('owners.addPayout')}</button></div>
        </form>
        {payouts.length > 0 && (
          <ul className="pd-payout-list">
            {payouts.map((p) => (
              <li key={p.id}>
                <span>{longDate(p.payout_date, lang)}</span>
                <span>{[p.method, p.note].filter(Boolean).join(' · ')}</span>
                <strong>{money(p.amount, lang)}</strong>
                <button type="button" className="pd-link-btn pd-danger-link" onClick={() => { if (window.confirm(t('owners.deletePayoutConfirm'))) run('del', async () => { await api(`/api/owners/${owner.id}/payouts/${p.id}`, { method: 'DELETE' }); await load(); }); }}>{t('owners.delete')}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function OwnersPage() {
  const { t } = useTranslation();
  const [owners, setOwners] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await api('/api/owners');
      setOwners(data.owners || []);
      setProperties(data.properties || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (o) => {
    if (!window.confirm(t('owners.deleteConfirm', { name: o.name }))) return;
    try {
      await api(`/api/owners/${o.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (viewing) {
    return (
      <AppShell active="owners" wide>
        <OwnerStatement owner={viewing} onBack={() => setViewing(null)} onChanged={load} />
      </AppShell>
    );
  }

  return (
    <AppShell active="owners" wide>
      <div className="pd-page-header-row">
        <div className="pd-page-header">
          <h1>{t('owners.pageTitle')}</h1>
          <p>{t('owners.pageSubtitle')}</p>
        </div>
        {!editing && <button type="button" className="pd-btn pd-btn-primary" onClick={() => setEditing(EMPTY)}>{t('owners.newOwner')}</button>}
      </div>
      {error && <div className="pd-alert">{error}</div>}

      {editing && (
        <OwnerForm
          initial={editing}
          properties={properties}
          onSaved={async () => { setEditing(null); await load(); }}
          onCancel={() => setEditing(null)}
        />
      )}

      {loading ? <p className="pd-empty">{t('owners.loading')}</p> : owners.length === 0 && !editing ? (
        <div className="pd-card pd-lst-empty">
          <h2 className="pd-section-title">{t('owners.emptyTitle')}</h2>
          <p className="pd-empty">{t('owners.emptyBody')}</p>
        </div>
      ) : (
        <div className="pd-owner-grid">
          {owners.map((o) => (
            <article key={o.id} className="pd-card pd-owner-card">
              <h3>{o.name}</h3>
              {o.company && <p className="pd-set-muted">{o.company}</p>}
              <p className="pd-owner-meta">
                {t('owners.buildingCount', { count: o.property_ids.length })}
                {Number(o.management_fee_pct) > 0 ? ` · ${t('owners.feeShort', { pct: Number(o.management_fee_pct) })}` : ''}
              </p>
              <ul className="pd-owner-props">
                {o.property_ids.map((id) => {
                  const p = properties.find((x) => x.id === id);
                  return p ? <li key={id}>{p.address}</li> : null;
                })}
              </ul>
              <div className="pd-lst-buttons">
                <button type="button" className="pd-btn pd-btn-primary pd-btn-sm" onClick={() => setViewing(o)}>{t('owners.statements')}</button>
                <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => setEditing({ ...EMPTY, ...o, management_fee_pct: o.management_fee_pct ? String(o.management_fee_pct) : '', company: o.company || '', email: o.email || '', phone: o.phone || '', notes: o.notes || '' })}>{t('owners.edit')}</button>
                <button type="button" className="pd-link-btn pd-danger-link" onClick={() => remove(o)}>{t('owners.delete')}</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
