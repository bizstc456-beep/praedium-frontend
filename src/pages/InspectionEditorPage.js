import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AppShell from '../components/AppShell';
import SignaturePad from '../components/SignaturePad';
import { api, download, longDate, propertyLabel, isFr } from '../utils/backend';
import { prepareFileForAi } from '../utils/aiUpload';
import { newItem, newRoom } from '../utils/inspectionTemplate';
import DatePicker from '../components/DatePicker';
import '../styles/dashboard.css';
import '../styles/features.css';

const CONDITIONS = ['good', 'fair', 'poor', 'damaged', 'na'];
const STATUS_BADGE = { draft: 'muted', awaiting_tenant: 'warn', awaiting_landlord: 'warn', signed: 'good' };

function Signer({ who, inspection, onSigned, savedAvailable }) {
  const { t } = useTranslation();
  const [sig, setSig] = useState(null);
  const [name, setName] = useState(inspection.tenant_name || '');
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sign = async (useSaved) => {
    setBusy(true);
    setError('');
    try {
      const data = await api(`/api/inspections/${inspection.id}/sign`, {
        method: 'POST',
        body: { who, signature_png: useSaved ? undefined : sig, use_saved: !!useSaved, name, comments: who === 'tenant' ? comments : undefined },
      });
      onSigned(data.inspection);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pd-insp-signer">
      {who === 'tenant' && (
        <>
          <div className="pd-field">
            <label htmlFor="ins-tenant-name">{t('inspections.tenantName')}</label>
            <input id="ins-tenant-name" className="pd-input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="pd-field">
            <label htmlFor="ins-tenant-comments">{t('inspections.tenantComments')}</label>
            <textarea id="ins-tenant-comments" className="pd-input" rows={2} value={comments} onChange={(e) => setComments(e.target.value)} placeholder={t('inspections.tenantCommentsHint')} />
          </div>
        </>
      )}
      <SignaturePad id={`ins-sig-${who}`} onChange={setSig} height={130} />
      {error && <div className="pd-alert" style={{ marginTop: 10 }}>{error}</div>}
      <div className="pd-form-actions" style={{ marginTop: 10 }}>
        <button type="button" className="pd-btn pd-btn-primary" onClick={() => sign(false)} disabled={busy || !sig}>{t('inspections.sign')}</button>
        {who === 'landlord' && savedAvailable && (
          <button type="button" className="pd-btn pd-btn-secondary" onClick={() => sign(true)} disabled={busy}>{t('inspections.useSaved')}</button>
        )}
      </div>
    </div>
  );
}

export default function InspectionEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const [insp, setInsp] = useState(null);
  const [property, setProperty] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [photoUrls, setPhotoUrls] = useState({});
  const [compare, setCompare] = useState({});
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState('idle'); // idle | dirty | saving | saved
  const [uploading, setUploading] = useState(null);
  const [notice, setNotice] = useState('');
  const [signing, setSigning] = useState(null);
  const timer = useRef(null);
  const latest = useRef(null);
  const resetOk = useRef(false);
  const dirty = useRef(false);

  const load = useCallback(async () => {
    try {
      const data = await api(`/api/inspections/${id}`);
      setInsp(data.inspection);
      latest.current = data.inspection;
      setProperty(data.property);
      setTenant(data.tenant);
      setPhotoUrls(data.photo_urls || {});
      setCompare(data.compare || {});
    } catch (err) {
      setError(err.message);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const locked = insp && insp.status === 'signed';
  const anySigned = insp && (insp.landlord_signed_at || insp.tenant_signed_at);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const cur = latest.current;
    if (!cur) return null;
    // Nothing typed since the last save: don't save again. A needless save
    // after someone signed would erase their signature.
    if (!dirty.current) return cur;
    dirty.current = false;
    setSaveState('saving');
    try {
      const data = await api(`/api/inspections/${cur.id}`, {
        method: 'PUT',
        body: {
          rooms: cur.rooms, inspection_date: cur.inspection_date, unit_label: cur.unit_label, tenant_name: cur.tenant_name,
          keys_given: cur.keys_given, meter_readings: cur.meter_readings, general_notes: cur.general_notes,
        },
      });
      setInsp((prev) => ({ ...data.inspection, rooms: prev.rooms }));
      latest.current = { ...data.inspection, rooms: cur.rooms };
      setSaveState('saved');
      return data.inspection;
    } catch (err) {
      dirty.current = true;
      setError(err.message);
      setSaveState('dirty');
      return null;
    }
  }, []);

  // Every change is saved automatically a moment after typing stops.
  const change = (next) => {
    if (locked) return;
    if (anySigned && !resetOk.current) {
      if (!window.confirm(t('inspections.editResetsSignatures'))) return;
      resetOk.current = true;
    }
    setInsp(next);
    latest.current = next;
    dirty.current = true;
    setSaveState('dirty');
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, anySigned ? 0 : 1200);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const setField = (k) => (e) => change({ ...insp, [k]: e.target.value });
  const setRoom = (ri, room) => change({ ...insp, rooms: insp.rooms.map((r, i) => (i === ri ? room : r)) });
  const setItem = (ri, ii, patch) => {
    const room = insp.rooms[ri];
    setRoom(ri, { ...room, items: room.items.map((it, j) => (j === ii ? { ...it, ...patch } : it)) });
  };

  const addPhoto = async (ri, ii, e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const room = insp.rooms[ri];
    const item = room.items[ii];
    setUploading(item.id);
    setError('');
    try {
      await flush();
      const fd = new FormData();
      fd.append('file', await prepareFileForAi(file));
      fd.append('room_id', room.id);
      fd.append('item_id', item.id);
      const data = await api(`/api/inspections/${insp.id}/photos`, { method: 'POST', form: fd, timeoutMs: 60000 });
      setInsp(data.inspection);
      latest.current = data.inspection;
      setPhotoUrls((prev) => ({ ...prev, [data.path]: data.url }));
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(null);
    }
  };

  const removePhoto = async (path) => {
    try {
      await flush();
      const data = await api(`/api/inspections/${insp.id}/photos`, { method: 'DELETE', body: { path } });
      setInsp(data.inspection);
      latest.current = data.inspection;
    } catch (err) {
      setError(err.message);
    }
  };

  const pdf = async () => {
    setError('');
    try {
      await flush();
      await download(`/api/inspections/${insp.id}/pdf?lang=${isFr(i18n.language) ? 'fr' : 'en'}`, { fallbackName: 'inspection.pdf' });
    } catch (err) {
      setError(err.message);
    }
  };

  const send = async () => {
    setError('');
    setNotice('');
    try {
      await flush();
      const data = await api(`/api/inspections/${insp.id}/send`, { method: 'POST', body: {} });
      setInsp((prev) => ({ ...data.inspection, rooms: prev.rooms }));
      setNotice(data.emailed ? t('inspections.sentEmailed', { name: tenant ? tenant.name : '' }) : t('inspections.sentPortal'));
    } catch (err) {
      setError(err.message);
    }
  };

  const del = async () => {
    if (!window.confirm(t('inspections.deleteConfirm'))) return;
    try {
      await api(`/api/inspections/${insp.id}`, { method: 'DELETE' });
      navigate('/inspections');
    } catch (err) {
      setError(err.message);
    }
  };

  const onSigned = (data) => {
    setInsp((prev) => ({ ...data, rooms: prev.rooms }));
    latest.current = { ...data, rooms: latest.current.rooms };
    setSigning(null);
  };

  if (!insp) {
    return (
      <AppShell active="inspections" wide>
        <Link to="/inspections" className="pd-link-btn">← {t('inspections.back')}</Link>
        {error ? <div className="pd-alert" style={{ marginTop: 14 }}>{error}</div> : <p className="pd-empty">{t('inspections.loading')}</p>}
      </AppShell>
    );
  }

  const condLabel = (c) => t(`inspections.cond_${c}`);
  const issues = insp.rooms.reduce((n, r) => n + r.items.filter((it) => it.condition === 'poor' || it.condition === 'damaged').length, 0);
  const done = insp.rooms.reduce((n, r) => n + r.items.filter((it) => it.condition).length, 0);
  const total = insp.rooms.reduce((n, r) => n + r.items.length, 0);

  return (
    <AppShell active="inspections" wide>
      <Link to="/inspections" className="pd-link-btn">← {t('inspections.back')}</Link>
      <div className="pd-page-header-row" style={{ marginTop: 8 }}>
        <div className="pd-page-header">
          <h1>{t(`inspections.title_${insp.type}`)}</h1>
          <p>{propertyLabel(property)}{insp.unit_label ? ` · ${insp.unit_label}` : ''}{insp.tenant_name ? ` · ${insp.tenant_name}` : ''}</p>
        </div>
        <div className="pd-insp-head-actions">
          <span className={`pd-badge ${STATUS_BADGE[insp.status]}`}>{t(`inspections.status_${insp.status}`)}</span>
          <span className="pd-set-muted pd-save-state" aria-live="polite">
            {saveState === 'saving' ? t('inspections.saving') : saveState === 'saved' ? t('inspections.saved') : saveState === 'dirty' ? t('inspections.unsaved') : ''}
          </span>
        </div>
      </div>

      {error && <div className="pd-alert">{error}</div>}
      {notice && <div className="pd-alert pd-alert-success">{notice}</div>}
      {locked && <div className="pd-alert pd-alert-success">{t('inspections.lockedNotice')}</div>}

      <div className="pd-insp-progress">
        <div><strong>{done}</strong> / {total} {t('inspections.itemsChecked')}</div>
        {issues > 0 && <div><span className="pd-badge danger">{t('inspections.issueCount', { count: issues })}</span></div>}
        <span className="pd-spacer" />
        <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={pdf}>{t('inspections.downloadPdf')}</button>
        {tenant && !locked && <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={send}>{insp.sent_at ? t('inspections.resend') : t('inspections.sendTenant')}</button>}
      </div>

      <section className="pd-card pd-insp-details">
        <div className="pd-form-row">
          <div className="pd-field">
            <label htmlFor="ins-date">{t('inspections.date')}</label>
            <DatePicker id="ins-date" value={insp.inspection_date || ''} onChange={(d) => change({ ...insp, inspection_date: d })} disabled={locked} clearable={false} />
          </div>
          <div className="pd-field">
            <label htmlFor="ins-unit">{t('inspections.unit')}</label>
            <input id="ins-unit" className="pd-input" value={insp.unit_label || ''} onChange={setField('unit_label')} disabled={locked} />
          </div>
          <div className="pd-field">
            <label htmlFor="ins-tname">{t('inspections.tenantName')}</label>
            <input id="ins-tname" className="pd-input" value={insp.tenant_name || ''} onChange={setField('tenant_name')} disabled={locked} />
          </div>
        </div>
        <div className="pd-form-row">
          <div className="pd-field">
            <label htmlFor="ins-keys">{t('inspections.keys')}</label>
            <input id="ins-keys" className="pd-input" value={insp.keys_given || ''} onChange={setField('keys_given')} placeholder={t('inspections.keysHint')} disabled={locked} />
          </div>
          <div className="pd-field">
            <label htmlFor="ins-meters">{t('inspections.meters')}</label>
            <input id="ins-meters" className="pd-input" value={insp.meter_readings || ''} onChange={setField('meter_readings')} placeholder={t('inspections.metersHint')} disabled={locked} />
          </div>
        </div>
      </section>

      {insp.rooms.map((room, ri) => (
        <section key={room.id} className="pd-card pd-insp-room">
          <div className="pd-insp-room-head">
            <input className="pd-insp-room-name" value={room.name} onChange={(e) => setRoom(ri, { ...room, name: e.target.value })} aria-label={t('inspections.roomName')} disabled={locked} />
            {!locked && (
              <button type="button" className="pd-link-btn pd-danger-link" onClick={() => { if (window.confirm(t('inspections.removeRoomConfirm', { name: room.name }))) change({ ...insp, rooms: insp.rooms.filter((_, i) => i !== ri) }); }}>
                {t('inspections.removeRoom')}
              </button>
            )}
          </div>
          <ul className="pd-insp-items">
            {room.items.map((it, ii) => {
              const before = compare[`${room.name}|${it.label}`];
              return (
                <li key={it.id} className={`pd-insp-item cond-${it.condition || 'none'}`}>
                  <div className="pd-insp-item-top">
                    <input className="pd-insp-item-label" value={it.label} onChange={(e) => setItem(ri, ii, { label: e.target.value })} aria-label={t('inspections.itemName')} disabled={locked} />
                    <div className="pd-cond-group" role="radiogroup" aria-label={t('inspections.condition')}>
                      {CONDITIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          role="radio"
                          aria-checked={it.condition === c}
                          className={`pd-cond pd-cond-${c}${it.condition === c ? ' is-on' : ''}`}
                          onClick={() => setItem(ri, ii, { condition: it.condition === c ? '' : c })}
                          disabled={locked}
                        >
                          {condLabel(c)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {before && <p className="pd-insp-before">{t('inspections.atMoveIn', { cond: condLabel(before) })}</p>}
                  <div className="pd-insp-item-bottom">
                    <input className="pd-input pd-insp-notes" value={it.notes} onChange={(e) => setItem(ri, ii, { notes: e.target.value })} placeholder={t('inspections.notesPlaceholder')} disabled={locked} />
                    {!locked && (
                      <>
                        <label className="pd-btn pd-btn-secondary pd-btn-sm" htmlFor={`ph-${it.id}`}>{uploading === it.id ? t('inspections.uploading') : t('inspections.addPhoto')}</label>
                        <input id={`ph-${it.id}`} type="file" accept="image/*,.heic,.heif" capture="environment" className="pd-visually-hidden" onChange={(e) => addPhoto(ri, ii, e)} disabled={!!uploading} />
                        <button type="button" className="pd-icon-btn" aria-label={t('inspections.removeItem')} onClick={() => setRoom(ri, { ...room, items: room.items.filter((_, j) => j !== ii) })}>✕</button>
                      </>
                    )}
                  </div>
                  {(it.photos || []).length > 0 && (
                    <ul className="pd-insp-photos">
                      {it.photos.map((p) => (
                        <li key={p}>
                          {photoUrls[p] ? <a href={photoUrls[p]} target="_blank" rel="noreferrer"><img src={photoUrls[p]} alt={it.label} /></a> : <span className="pd-set-muted">…</span>}
                          {!locked && <button type="button" onClick={() => removePhoto(p)} aria-label={t('inspections.removePhoto')}>✕</button>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {!locked && (
            <button type="button" className="pd-link-btn" onClick={() => setRoom(ri, { ...room, items: [...room.items, newItem(t('inspections.newItem'))] })}>+ {t('inspections.addItem')}</button>
          )}
        </section>
      ))}
      {!locked && (
        <button type="button" className="pd-btn pd-btn-secondary" onClick={() => change({ ...insp, rooms: [...insp.rooms, newRoom(t('inspections.newRoom'))] })}>+ {t('inspections.addRoom')}</button>
      )}

      <section className="pd-card pd-insp-details" style={{ marginTop: 18 }}>
        <div className="pd-field">
          <label htmlFor="ins-notes">{t('inspections.generalNotes')}</label>
          <textarea id="ins-notes" className="pd-input" rows={3} value={insp.general_notes || ''} onChange={setField('general_notes')} disabled={locked} />
        </div>
      </section>

      <section className="pd-card pd-insp-sign">
        <h2 className="pd-section-title">{t('inspections.signatures')}</h2>
        <p className="pd-field-hint">{t('inspections.signaturesHint')}</p>
        <div className="pd-insp-sign-grid">
          {['landlord', 'tenant'].map((who) => {
            const at = insp[`${who}_signed_at`];
            return (
              <div key={who} className="pd-insp-sign-box">
                <h3>{t(`inspections.who_${who}`)}</h3>
                {at ? (
                  <>
                    {insp[`${who}_signature`] && <img className="pd-insp-sig-img" src={insp[`${who}_signature`]} alt={t('inspections.signatureOf', { who: t(`inspections.who_${who}`) })} />}
                    <p className="pd-set-ok">{t('inspections.signedOn', { date: longDate(String(at).slice(0, 10), i18n.language) })}</p>
                    {who === 'tenant' && insp.tenant_comments && <p className="pd-field-hint">“{insp.tenant_comments}”</p>}
                  </>
                ) : signing === who ? (
                  <Signer who={who} inspection={insp} onSigned={onSigned} savedAvailable />
                ) : (
                  <button type="button" className="pd-btn pd-btn-secondary" onClick={async () => { await flush(); setSigning(who); }}>
                    {who === 'tenant' ? t('inspections.tenantSignsHere') : t('inspections.signNow')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {!locked && tenant && <p className="pd-field-hint">{t('inspections.orSend')}</p>}
      </section>

      {!locked && (
        <div className="pd-form-actions" style={{ marginTop: 10 }}>
          <span className="pd-spacer" />
          <button type="button" className="pd-link-btn pd-danger-link" onClick={del}>{t('inspections.delete')}</button>
        </div>
      )}
    </AppShell>
  );
}
