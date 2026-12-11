import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AppShell from '../components/AppShell';
import { api, download, longDate, todayStr, loadPropertiesAndTenants, propertyLabel, isFr } from '../utils/backend';
import DatePicker from '../components/DatePicker';
import '../styles/dashboard.css';
import '../styles/features.css';

const PURPOSES = ['rent_collection', 'repairs', 'inspection', 'showing', 'supplies', 'meeting', 'other'];
const EMPTY = { trip_date: todayStr(), property_id: '', purpose: 'repairs', from_place: '', to_place: '', km: '', round_trip: true, notes: '' };

export default function MileagePage() {
  const { t, i18n } = useTranslation();
  const lang = isFr(i18n.language) ? 'fr' : 'en';
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState(null);
  const [properties, setProperties] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [totalKm, setTotalKm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api(`/api/mileage?year=${year}`);
      setData(d);
      setTotalKm(d.year_info && d.year_info.total_km ? String(d.year_info.total_km) : '');
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [year]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    loadPropertiesAndTenants().then((pt) => setProperties(pt.properties)).catch(() => {});
  }, []);

  const propById = useMemo(() => Object.fromEntries(properties.map((p) => [String(p.id), p])), [properties]);
  const nf = (n, d = 1) => Number(n || 0).toLocaleString(lang === 'fr' ? 'fr-CA' : 'en-CA', { maximumFractionDigits: d });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = { ...form, km: String(form.km).replace(',', '.'), property_id: form.property_id || null };
      if (editingId) await api(`/api/mileage/${editingId}`, { method: 'PUT', body });
      else await api('/api/mileage', { method: 'POST', body });
      setForm({ ...EMPTY, trip_date: form.trip_date, property_id: form.property_id });
      setEditingId(null);
      if (form.trip_date.slice(0, 4) !== String(year)) setYear(Number(form.trip_date.slice(0, 4)));
      else await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const edit = (trip) => {
    setEditingId(trip.id);
    setForm({
      trip_date: trip.trip_date, property_id: trip.property_id || '', purpose: trip.purpose, from_place: trip.from_place || '',
      to_place: trip.to_place || '', km: String(trip.km), round_trip: !!trip.round_trip, notes: trip.notes || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const repeat = (trip) => {
    setEditingId(null);
    setForm({ ...EMPTY, property_id: trip.property_id || '', purpose: trip.purpose, from_place: trip.from_place || '', to_place: trip.to_place || '', km: String(trip.km), round_trip: !!trip.round_trip });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const remove = async (trip) => {
    if (!window.confirm(t('mileage.deleteConfirm'))) return;
    try {
      await api(`/api/mileage/${trip.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };
  const saveTotal = async () => {
    try {
      await api(`/api/mileage/year/${year}`, { method: 'PUT', body: { total_km: totalKm } });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };
  const exportCsv = async () => {
    try {
      await download(`/api/mileage/export.csv?year=${year}&lang=${lang}`, { fallbackName: `mileage-${year}.csv` });
    } catch (err) {
      setError(err.message);
    }
  };

  const s = data ? data.summary : null;

  return (
    <AppShell active="mileage" wide>
      <div className="pd-page-header-row">
        <div className="pd-page-header">
          <h1>{t('mileage.pageTitle')}</h1>
          <p>{t('mileage.pageSubtitle')}</p>
        </div>
        <div className="pd-form-actions">
          <select className="pd-select" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label={t('mileage.year')}>
            {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2, thisYear - 3].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button type="button" className="pd-btn pd-btn-secondary" onClick={exportCsv}>{t('mileage.export')}</button>
        </div>
      </div>

      {error && <div className="pd-alert">{error}</div>}

      {s && (
        <div className="pd-statgrid">
          <div className="pd-statcard"><div className="k">{t('mileage.rentalKm')}</div><div className="v">{nf(s.rental_km)} km</div></div>
          <div className="pd-statcard"><div className="k">{t('mileage.trips')}</div><div className="v">{s.trips}</div></div>
          <div className="pd-statcard">
            <div className="k"><label htmlFor="mi-total">{t('mileage.totalKm', { year })}</label></div>
            <div className="pd-mi-total">
              <input id="mi-total" className="pd-input" inputMode="numeric" value={totalKm} onChange={(e) => setTotalKm(e.target.value)} onBlur={saveTotal} placeholder={t('mileage.totalKmPlaceholder')} />
            </div>
          </div>
          <div className="pd-statcard"><div className="k">{t('mileage.businessPct')}</div><div className="v">{s.business_pct != null ? `${nf(s.business_pct)} %` : '—'}</div></div>
        </div>
      )}

      <form className="pd-card pd-mi-form" onSubmit={submit}>
        <h2 className="pd-section-title">{editingId ? t('mileage.editTrip') : t('mileage.addTrip')}</h2>
        <div className="pd-form-row">
          <div className="pd-field"><label htmlFor="mi-date">{t('mileage.date')}</label><DatePicker id="mi-date" value={form.trip_date} onChange={(d) => setForm({ ...form, trip_date: d })} required /></div>
          <div className="pd-field">
            <label htmlFor="mi-prop">{t('mileage.property')}</label>
            <select id="mi-prop" className="pd-select" value={form.property_id} onChange={set('property_id')}>
              <option value="">{t('mileage.severalOrNone')}</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{propertyLabel(p)}</option>)}
            </select>
          </div>
          <div className="pd-field">
            <label htmlFor="mi-purpose">{t('mileage.purpose')}</label>
            <select id="mi-purpose" className="pd-select" value={form.purpose} onChange={set('purpose')}>
              {PURPOSES.map((p) => <option key={p} value={p}>{t(`mileage.p_${p}`)}</option>)}
            </select>
          </div>
        </div>
        <div className="pd-form-row">
          <div className="pd-field"><label htmlFor="mi-from">{t('mileage.from')}</label><input id="mi-from" className="pd-input" value={form.from_place} onChange={set('from_place')} placeholder={t('mileage.fromPlaceholder')} /></div>
          <div className="pd-field"><label htmlFor="mi-to">{t('mileage.to')}</label><input id="mi-to" className="pd-input" value={form.to_place} onChange={set('to_place')} placeholder={t('mileage.toPlaceholder')} /></div>
          <div className="pd-field"><label htmlFor="mi-km">{t('mileage.km')}</label><input id="mi-km" className="pd-input" inputMode="decimal" value={form.km} onChange={set('km')} required /></div>
        </div>
        <div className="pd-form-row">
          <div className="pd-field"><label htmlFor="mi-notes">{t('mileage.notes')}</label><input id="mi-notes" className="pd-input" value={form.notes} onChange={set('notes')} /></div>
          <div className="pd-field">
            <label className="pd-checkbox-label" style={{ marginTop: 26 }}>
              <input type="checkbox" checked={form.round_trip} onChange={set('round_trip')} />
              <span>{t('mileage.roundTrip')}</span>
            </label>
          </div>
        </div>
        <div className="pd-form-actions">
          <button type="submit" className="pd-btn pd-btn-primary" disabled={busy}>{editingId ? t('mileage.save') : t('mileage.add')}</button>
          {editingId && <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setEditingId(null); setForm(EMPTY); }}>{t('mileage.cancel')}</button>}
        </div>
      </form>

      {data && (data.trips.length === 0 ? (
        <p className="pd-empty">{t('mileage.empty', { year })}</p>
      ) : (
        <div className="pd-table-wrap">
          <table className="pd-table">
            <thead>
              <tr>
                <th>{t('mileage.date')}</th>
                <th>{t('mileage.purpose')}</th>
                <th>{t('mileage.property')}</th>
                <th>{t('mileage.route')}</th>
                <th className="pd-num">{t('mileage.km')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.trips.map((trip) => (
                <tr key={trip.id}>
                  <td className="pd-nowrap">{longDate(trip.trip_date, lang, { month: 'short', day: 'numeric' })}</td>
                  <td>{t(`mileage.p_${trip.purpose}`)}{trip.notes ? <div className="pd-set-muted">{trip.notes}</div> : null}</td>
                  <td>{trip.property_id ? propertyLabel(propById[String(trip.property_id)]) : '—'}</td>
                  <td>{[trip.from_place, trip.to_place].filter(Boolean).join(' → ') || '—'}</td>
                  <td className="pd-num">{nf(trip.round_trip ? trip.km * 2 : trip.km)}{trip.round_trip ? <span className="pd-set-muted"> ({t('mileage.rt')})</span> : null}</td>
                  <td className="pd-row-actions">
                    <button type="button" className="pd-link-btn" onClick={() => repeat(trip)}>{t('mileage.repeat')}</button>
                    <button type="button" className="pd-link-btn" onClick={() => edit(trip)}>{t('mileage.edit')}</button>
                    <button type="button" className="pd-link-btn pd-danger-link" onClick={() => remove(trip)}>{t('mileage.delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <div className="pd-card pd-mi-cra">
        <h2 className="pd-section-title">{t('mileage.craTitle')}</h2>
        <p>{t('mileage.craBody1')}</p>
        <p>{t('mileage.craBody2')}</p>
        <p className="pd-field-hint">{t('mileage.craDisclaimer')}</p>
      </div>
    </AppShell>
  );
}
