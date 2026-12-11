import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AppShell from '../components/AppShell';
import { api, longDate, todayStr, loadPropertiesAndTenants, propertyLabel, isFr } from '../utils/backend';
import { defaultRooms } from '../utils/inspectionTemplate';
import DatePicker from '../components/DatePicker';
import '../styles/dashboard.css';
import '../styles/features.css';

const STATUS_BADGE = { draft: 'muted', awaiting_tenant: 'warn', awaiting_landlord: 'warn', signed: 'good' };

export default function InspectionsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ type: 'move_in', property_id: '', tenant_id: '', inspection_date: todayStr(), bedrooms: '2', compare_to: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [i, pt] = await Promise.all([api('/api/inspections'), loadPropertiesAndTenants()]);
      setList(i.inspections || []);
      setProperties(pt.properties);
      setTenants(pt.tenants);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const propById = useMemo(() => Object.fromEntries(properties.map((p) => [String(p.id), p])), [properties]);
  const tenantsHere = tenants.filter((tn) => String(tn.property_id) === String(form.property_id));
  const moveIns = list.filter((x) => x.type === 'move_in' && String(x.property_id) === String(form.property_id)
    && (!form.tenant_id || String(x.tenant_id) === String(form.tenant_id)));

  const startNew = () => {
    const p = properties[0];
    setForm({ type: 'move_in', property_id: p ? String(p.id) : '', tenant_id: '', inspection_date: todayStr(), bedrooms: p && p.bedrooms ? String(p.bedrooms) : '2', compare_to: '' });
    setOpen(true);
  };

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = {
        type: form.type,
        property_id: form.property_id,
        tenant_id: form.tenant_id || null,
        inspection_date: form.inspection_date,
        rooms: defaultRooms(isFr(i18n.language) ? 'fr' : 'en', form.bedrooms),
        compare_to: form.type === 'move_out' && form.compare_to ? form.compare_to : null,
      };
      const data = await api('/api/inspections', { method: 'POST', body });
      navigate(`/inspections/${data.inspection.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const setF = (k) => (e) => {
    const v = e.target.value;
    const next = { ...form, [k]: v };
    if (k === 'property_id') {
      next.tenant_id = '';
      next.compare_to = '';
      const p = propById[v];
      if (p && p.bedrooms) next.bedrooms = String(p.bedrooms);
    }
    if (k === 'tenant_id' || k === 'type') next.compare_to = '';
    setForm(next);
  };

  return (
    <AppShell active="inspections" wide>
      <div className="pd-page-header-row">
        <div className="pd-page-header">
          <h1>{t('inspections.pageTitle')}</h1>
          <p>{t('inspections.pageSubtitle')}</p>
        </div>
        <button type="button" className="pd-btn pd-btn-primary" onClick={startNew} disabled={!properties.length}>{t('inspections.new')}</button>
      </div>

      {error && <div className="pd-alert">{error}</div>}

      {open && (
        <form className="pd-card pd-lst-new" onSubmit={create}>
          <h2 className="pd-section-title">{t('inspections.new')}</h2>
          <div className="pd-seg" role="group" aria-label={t('inspections.type')}>
            <button type="button" className={form.type === 'move_in' ? 'is-on' : ''} onClick={() => setForm({ ...form, type: 'move_in', compare_to: '' })}>{t('inspections.type_move_in')}</button>
            <button type="button" className={form.type === 'move_out' ? 'is-on' : ''} onClick={() => setForm({ ...form, type: 'move_out' })}>{t('inspections.type_move_out')}</button>
          </div>
          <div className="pd-form-row">
            <div className="pd-field">
              <label htmlFor="in-prop">{t('inspections.property')}</label>
              <select id="in-prop" className="pd-select" value={form.property_id} onChange={setF('property_id')}>
                {properties.map((p) => <option key={p.id} value={p.id}>{propertyLabel(p)}</option>)}
              </select>
            </div>
            <div className="pd-field">
              <label htmlFor="in-tenant">{t('inspections.tenant')}</label>
              <select id="in-tenant" className="pd-select" value={form.tenant_id} onChange={setF('tenant_id')}>
                <option value="">{t('inspections.noTenant')}</option>
                {tenantsHere.map((tn) => <option key={tn.id} value={tn.id}>{tn.name}{tn.unit_label ? ` · ${tn.unit_label}` : ''}</option>)}
              </select>
            </div>
            <div className="pd-field">
              <label htmlFor="in-date">{t('inspections.date')}</label>
              <DatePicker id="in-date" value={form.inspection_date} onChange={(d) => setF('inspection_date')({ target: { value: d } })} required />
            </div>
          </div>
          {form.type === 'move_out' && moveIns.length > 0 ? (
            <div className="pd-field">
              <label htmlFor="in-compare">{t('inspections.startFrom')}</label>
              <select id="in-compare" className="pd-select" value={form.compare_to} onChange={setF('compare_to')}>
                <option value="">{t('inspections.startBlank')}</option>
                {moveIns.map((m) => <option key={m.id} value={m.id}>{t('inspections.moveInOf', { date: longDate(m.inspection_date, i18n.language), name: m.tenant_name || '—' })}</option>)}
              </select>
              <small className="pd-field-hint">{t('inspections.startFromHint')}</small>
            </div>
          ) : (
            <div className="pd-field" style={{ maxWidth: 220 }}>
              <label htmlFor="in-bed">{t('inspections.bedrooms')}</label>
              <select id="in-bed" className="pd-select" value={form.bedrooms} onChange={setF('bedrooms')}>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <small className="pd-field-hint">{t('inspections.bedroomsHint')}</small>
            </div>
          )}
          <div className="pd-form-actions">
            <button type="submit" className="pd-btn pd-btn-primary" disabled={busy || !form.property_id}>{busy ? t('inspections.creating') : t('inspections.create')}</button>
            <button type="button" className="pd-btn pd-btn-secondary" onClick={() => setOpen(false)}>{t('inspections.cancel')}</button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="pd-empty">{t('inspections.loading')}</p>
      ) : list.length === 0 ? (
        <div className="pd-card pd-lst-empty">
          <h2 className="pd-section-title">{t('inspections.emptyTitle')}</h2>
          <p className="pd-empty">{t('inspections.emptyBody')}</p>
        </div>
      ) : (
        <div className="pd-table-wrap">
          <table className="pd-table">
            <thead>
              <tr>
                <th>{t('inspections.date')}</th>
                <th>{t('inspections.typeCol')}</th>
                <th>{t('inspections.property')}</th>
                <th>{t('inspections.tenant')}</th>
                <th>{t('inspections.issues')}</th>
                <th>{t('inspections.status')}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id} className="pd-row-link" onClick={() => navigate(`/inspections/${x.id}`)}>
                  <td><a href={`/inspections/${x.id}`} onClick={(e) => { e.preventDefault(); navigate(`/inspections/${x.id}`); }}>{longDate(x.inspection_date, i18n.language, { year: 'numeric', month: 'short', day: 'numeric' })}</a></td>
                  <td>{t(`inspections.type_${x.type}`)}</td>
                  <td>{propertyLabel(propById[String(x.property_id)])}{x.unit_label ? ` · ${x.unit_label}` : ''}</td>
                  <td>{x.tenant_name || '—'}</td>
                  <td>{x.issue_count > 0 ? <span className="pd-badge danger">{t('inspections.issueCount', { count: x.issue_count })}</span> : <span className="pd-set-muted">—</span>}</td>
                  <td><span className={`pd-badge ${STATUS_BADGE[x.status] || 'muted'}`}>{t(`inspections.status_${x.status}`)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
