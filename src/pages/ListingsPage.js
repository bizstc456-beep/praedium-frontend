import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AppShell from '../components/AppShell';
import { api, money, longDate, toCents, loadPropertiesAndTenants, propertyLabel, isFr } from '../utils/backend';
import { prepareFileForAi } from '../utils/aiUpload';
import { buildListingKit, INCLUDED_KEYS, includedLabel, publicListingUrl } from '../utils/listingKit';
import DatePicker from '../components/DatePicker';
import '../styles/dashboard.css';
import '../styles/features.css';

const ROOMS = ['1 1/2', '2 1/2', '3 1/2', '4 1/2', '5 1/2', '6 1/2', '7 1/2', '8 1/2'];
const roomsLabel = (r) => String(r || '').replace(' 1/2', '½');
const STATUS_BADGE = { draft: 'muted', published: 'good', closed: 'neutral' };
const APP_BADGE = { new: 'warn', shortlisted: 'good', declined: 'muted', approved: 'good' };

function toForm(l) {
  return {
    title: l.title || '',
    unit_label: l.unit_label || '',
    rent: l.rent ? (l.rent / 100).toFixed(2) : '',
    available_date: l.available_date || '',
    rooms: l.rooms || '',
    bedrooms: l.bedrooms ?? '',
    bathrooms: l.bathrooms ?? '',
    size_sqft: l.size_sqft ?? '',
    included: l.included || [],
    pets: l.pets || 'discuss',
    smoking_allowed: !!l.smoking_allowed,
    lease_term: l.lease_term || '',
    show_street: !!l.show_street,
    description: l.description || '',
  };
}

function fromForm(f) {
  return {
    ...f,
    rent: toCents(f.rent),
    bedrooms: f.bedrooms === '' ? null : Number(f.bedrooms),
    bathrooms: f.bathrooms === '' ? null : Number(String(f.bathrooms).replace(',', '.')),
    size_sqft: f.size_sqft === '' ? null : Number(f.size_sqft),
  };
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  return Promise.resolve();
}

function CopyButton({ text, label }) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="pd-btn pd-btn-secondary pd-btn-sm"
      onClick={() => copyText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1800); })}
    >
      {done ? t('listings.copied') : (label || t('listings.copy'))}
    </button>
  );
}

// ---------- Listing kit (Kijiji, Marketplace) ----------
function ListingKit({ listing, property, onClose }) {
  const { t, i18n } = useTranslation();
  const [lang, setLang] = useState(isFr(i18n.language) ? 'fr' : 'en');
  const kit = useMemo(() => buildListingKit(listing, lang, property ? property.city : ''), [listing, lang, property]);
  return (
    <div className="pd-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('listings.kitTitle')} onClick={onClose}>
      <div className="pd-modal pd-modal-wide" onClick={(e) => e.stopPropagation()}>
        <h2 className="pd-modal-title">{t('listings.kitTitle')}</h2>
        <p className="pd-modal-body">{t('listings.kitIntro')}</p>
        <div className="pd-seg" role="group" aria-label={t('listings.kitLanguage')}>
          <button type="button" className={lang === 'fr' ? 'is-on' : ''} onClick={() => setLang('fr')}>Français</button>
          <button type="button" className={lang === 'en' ? 'is-on' : ''} onClick={() => setLang('en')}>English</button>
        </div>

        <div className="pd-kit-block">
          <div className="pd-kit-head"><strong>{t('listings.kitAdTitle')}</strong><CopyButton text={kit.title} /></div>
          <div className="pd-kit-text">{kit.title}</div>
        </div>
        <div className="pd-kit-block">
          <div className="pd-kit-head"><strong>{t('listings.kitAdBody')}</strong><CopyButton text={kit.body} /></div>
          <pre className="pd-kit-text pd-kit-pre">{kit.body}</pre>
        </div>
        <div className="pd-kit-block">
          <div className="pd-kit-head"><strong>{t('listings.kitLink')}</strong><CopyButton text={kit.link} /></div>
          <a className="pd-kit-text pd-kit-link" href={kit.link} target="_blank" rel="noreferrer">{kit.link}</a>
        </div>
        {(listing.photo_urls || []).length > 0 && (
          <div className="pd-kit-block">
            <div className="pd-kit-head"><strong>{t('listings.kitPhotos')}</strong></div>
            <p className="pd-field-hint">{t('listings.kitPhotosHint')}</p>
            <div className="pd-kit-photos">
              {listing.photo_urls.map((p, i) => (
                <a key={p.path} href={p.url} target="_blank" rel="noreferrer" download={`photo-${i + 1}.jpg`}>
                  <img src={p.url} alt={t('listings.photoAlt', { n: i + 1 })} />
                </a>
              ))}
            </div>
          </div>
        )}
        <ul className="pd-kit-where">
          <li><strong>Kijiji</strong> — {t('listings.kitKijiji')}</li>
          <li><strong>Facebook Marketplace</strong> — {t('listings.kitMarketplace')}</li>
          <li><strong>{t('listings.kitOther')}</strong> — {t('listings.kitOtherHint')}</li>
        </ul>
        <div className="pd-modal-actions">
          <button type="button" className="pd-btn pd-btn-primary" onClick={onClose}>{t('listings.done')}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Applications ----------
function Applications({ listing, onCounts }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [apps, setApps] = useState(null);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState({});

  const load = useCallback(async () => {
    try {
      const data = await api(`/api/applications?listing_id=${listing.id}`);
      setApps(data.applications || []);
    } catch (err) {
      setError(err.message);
      setApps([]);
    }
  }, [listing.id]);
  useEffect(() => { load(); }, [load]);

  const update = async (a, changes) => {
    setError('');
    try {
      const data = await api(`/api/applications/${a.id}`, { method: 'PUT', body: changes });
      setApps((prev) => prev.map((x) => (x.id === a.id ? data.application : x)));
      if (onCounts) onCounts();
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (a) => {
    if (!window.confirm(t('listings.appDeleteConfirm', { name: a.full_name }))) return;
    try {
      await api(`/api/applications/${a.id}`, { method: 'DELETE' });
      setApps((prev) => prev.filter((x) => x.id !== a.id));
      if (onCounts) onCounts();
    } catch (err) {
      setError(err.message);
    }
  };

  const createTenant = (a) => {
    const q = new URLSearchParams({
      newTenant: listing.property_id,
      name: a.full_name,
      email: a.email,
      phone: a.phone || '',
      unit: listing.unit_label || '',
      rent: listing.rent ? (listing.rent / 100).toFixed(2) : '',
      start: (a.details && a.details.move_in_date) || listing.available_date || '',
      lang: a.lang || '',
    });
    navigate(`/properties?${q.toString()}`);
  };

  if (apps === null) return <p className="pd-empty">{t('listings.loading')}</p>;
  return (
    <div className="pd-apps">
      {error && <div className="pd-alert">{error}</div>}
      {apps.length === 0 ? (
        <p className="pd-empty">{listing.status === 'published' ? t('listings.noAppsYet') : t('listings.noAppsDraft')}</p>
      ) : (
        <ul className="pd-apps-list">
          {apps.map((a) => {
            const d = a.details || {};
            const isOpen = open === a.id;
            return (
              <li key={a.id} className={`pd-app${isOpen ? ' is-open' : ''}`}>
                <button type="button" className="pd-app-row" onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen}>
                  <span className="pd-app-name">{a.full_name}</span>
                  <span className="pd-app-meta">
                    {t('listings.appliedOn', { date: longDate(String(a.created_at).slice(0, 10), i18n.language, { month: 'short', day: 'numeric' }) })}
                    {d.move_in_date ? ` · ${t('listings.moveIn', { date: longDate(d.move_in_date, i18n.language, { month: 'short', day: 'numeric' }) })}` : ''}
                    {d.occupants ? ` · ${t('listings.occupants', { count: d.occupants })}` : ''}
                  </span>
                  <span className={`pd-badge ${APP_BADGE[a.status]}`}>{t(`listings.appStatus_${a.status}`)}</span>
                </button>
                {isOpen && (
                  <div className="pd-app-detail">
                    <dl className="pd-app-dl">
                      <div><dt>{t('listings.f_email')}</dt><dd><a href={`mailto:${a.email}`}>{a.email}</a></dd></div>
                      <div><dt>{t('listings.f_phone')}</dt><dd><a href={`tel:${a.phone}`}>{a.phone}</a></dd></div>
                      {d.current_address && <div><dt>{t('listings.f_current_address')}</dt><dd>{d.current_address}</dd></div>}
                      {(d.current_landlord_name || d.current_landlord_phone) && <div><dt>{t('listings.f_current_landlord')}</dt><dd>{[d.current_landlord_name, d.current_landlord_phone, d.years_at_current].filter(Boolean).join(' · ')}</dd></div>}
                      {(Array.isArray(d.references) && d.references.length
                        ? d.references
                        : ((d.reference_name || d.reference_phone) ? [{ name: d.reference_name, phone: d.reference_phone }] : [])
                      ).map((r, i) => (
                        <div key={`ref-${i}`}><dt>{t('listings.f_reference')}{i > 0 || (Array.isArray(d.references) && d.references.length > 1) ? ` ${i + 1}` : ''}</dt><dd>{[r.name, r.phone].filter(Boolean).join(' · ')}</dd></div>
                      ))}
                      {d.pets && <div><dt>{t('listings.f_pets')}</dt><dd>{d.pets}</dd></div>}
                      {d.smoker && <div><dt>{t('listings.f_smoker')}</dt><dd>{d.smoker === 'yes' ? t('listings.yes') : t('listings.no')}</dd></div>}
                      {d.message && <div className="pd-app-wide"><dt>{t('listings.f_message')}</dt><dd>{d.message}</dd></div>}
                    </dl>
                    <div className="pd-field">
                      <label htmlFor={`notes-${a.id}`}>{t('listings.privateNotes')}</label>
                      <textarea
                        id={`notes-${a.id}`}
                        className="pd-input"
                        rows={2}
                        value={notes[a.id] ?? a.landlord_notes ?? ''}
                        onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })}
                        onBlur={() => { if ((notes[a.id] ?? a.landlord_notes ?? '') !== (a.landlord_notes ?? '')) update(a, { landlord_notes: notes[a.id] }); }}
                      />
                    </div>
                    <div className="pd-app-actions">
                      {a.status !== 'shortlisted' && a.status !== 'approved' && <button type="button" className="pd-btn pd-btn-secondary" onClick={() => update(a, { status: 'shortlisted' })}>{t('listings.shortlist')}</button>}
                      {a.status !== 'approved' && <button type="button" className="pd-btn pd-btn-primary" onClick={() => update(a, { status: 'approved' })}>{t('listings.approve')}</button>}
                      {a.status === 'approved' && <button type="button" className="pd-btn pd-btn-primary" onClick={() => createTenant(a)}>{t('listings.createTenant')}</button>}
                      {a.status !== 'declined' && <button type="button" className="pd-btn pd-btn-secondary" onClick={() => update(a, { status: 'declined' })}>{t('listings.decline')}</button>}
                      <button type="button" className="pd-link-btn pd-danger-link" onClick={() => remove(a)}>{t('listings.deleteApp')}</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="pd-field-hint">{t('listings.appsPrivacy')}</p>
    </div>
  );
}

// ---------- Editor ----------
function ListingEditor({ listing: initial, property, onClose, onChanged }) {
  const { t, i18n } = useTranslation();
  const [listing, setListing] = useState(initial);
  const [form, setForm] = useState(() => toForm(initial));
  const [photos, setPhotos] = useState(initial.photo_urls || []);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = async (extra = {}) => {
    setBusy(extra.status || 'save');
    setError('');
    try {
      const data = await api(`/api/listings/${listing.id}`, { method: 'PUT', body: { ...fromForm(form), ...extra } });
      setListing({ ...data.listing, photo_urls: photos });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      onChanged();
      return data.listing;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy('');
    }
  };

  const upload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setBusy('photo');
    setError('');
    try {
      for (const file of files) {
        const ready = await prepareFileForAi(file);
        const fd = new FormData();
        fd.append('file', ready);
        const data = await api(`/api/listings/${listing.id}/photos`, { method: 'POST', form: fd, timeoutMs: 60000 });
        setPhotos(data.photo_urls || []);
      }
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const photoAction = async (body) => {
    setError('');
    try {
      const data = await api(`/api/listings/${listing.id}/photos`, { method: 'PATCH', body });
      setPhotos(data.photo_urls || []);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  };
  const move = (i, dir) => {
    const order = photos.map((p) => p.path);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    photoAction({ order });
  };

  const del = async () => {
    if (!window.confirm(t('listings.deleteConfirm'))) return;
    try {
      await api(`/api/listings/${listing.id}`, { method: 'DELETE' });
      onChanged();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleIncluded = (k) => setForm({ ...form, included: form.included.includes(k) ? form.included.filter((x) => x !== k) : [...form.included, k] });
  const lang = isFr(i18n.language) ? 'fr' : 'en';

  return (
    <div className="pd-card pd-lst-editor">
      <div className="pd-lst-editor-head">
        <div>
          <button type="button" className="pd-link-btn" onClick={onClose}>← {t('listings.backToListings')}</button>
          <h2 className="pd-section-title" style={{ margin: '6px 0 2px' }}>{form.title || t('listings.untitled')}</h2>
          <p className="pd-field-hint" style={{ margin: 0 }}>{propertyLabel(property)}</p>
        </div>
        <span className={`pd-badge ${STATUS_BADGE[listing.status]}`}>{t(`listings.status_${listing.status}`)}</span>
      </div>
      {error && <div className="pd-alert">{error}</div>}

      <div className="pd-form-row">
        <div className="pd-field pd-field-wide">
          <label htmlFor="lst-title">{t('listings.f_title')}</label>
          <input id="lst-title" className="pd-input" value={form.title} onChange={set('title')} maxLength={120} placeholder={t('listings.titlePlaceholder')} />
        </div>
      </div>
      <div className="pd-form-row">
        <div className="pd-field">
          <label htmlFor="lst-unit">{t('listings.f_unit')}</label>
          <input id="lst-unit" className="pd-input" value={form.unit_label} onChange={set('unit_label')} maxLength={40} />
        </div>
        <div className="pd-field">
          <label htmlFor="lst-rent">{t('listings.f_rent')}</label>
          <input id="lst-rent" className="pd-input" inputMode="decimal" value={form.rent} onChange={set('rent')} placeholder="1250" />
        </div>
        <div className="pd-field">
          <label htmlFor="lst-available">{t('listings.f_available')}</label>
          <DatePicker id="lst-available" value={form.available_date} onChange={(d) => setForm({ ...form, available_date: d })} />
        </div>
      </div>
      <div className="pd-form-row">
        <div className="pd-field">
          <label htmlFor="lst-rooms">{t('listings.f_rooms')}</label>
          <select id="lst-rooms" className="pd-select" value={form.rooms} onChange={set('rooms')}>
            <option value="">—</option>
            {ROOMS.map((r) => <option key={r} value={r}>{roomsLabel(r)}</option>)}
          </select>
        </div>
        <div className="pd-field">
          <label htmlFor="lst-bedrooms">{t('listings.f_bedrooms')}</label>
          <input id="lst-bedrooms" className="pd-input" inputMode="numeric" value={form.bedrooms} onChange={set('bedrooms')} />
        </div>
        <div className="pd-field">
          <label htmlFor="lst-bathrooms">{t('listings.f_bathrooms')}</label>
          <input id="lst-bathrooms" className="pd-input" inputMode="decimal" value={form.bathrooms} onChange={set('bathrooms')} />
        </div>
        <div className="pd-field">
          <label htmlFor="lst-size">{t('listings.f_size')}</label>
          <input id="lst-size" className="pd-input" inputMode="numeric" value={form.size_sqft} onChange={set('size_sqft')} />
        </div>
      </div>

      <fieldset className="pd-fieldset">
        <legend>{t('listings.f_included')}</legend>
        <div className="pd-chip-grid">
          {INCLUDED_KEYS.map((k) => (
            <label key={k} className={`pd-chip-check${form.included.includes(k) ? ' is-on' : ''}`}>
              <input type="checkbox" checked={form.included.includes(k)} onChange={() => toggleIncluded(k)} />
              <span>{includedLabel(k, lang)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="pd-form-row">
        <div className="pd-field">
          <label htmlFor="lst-pets">{t('listings.f_pets')}</label>
          <select id="lst-pets" className="pd-select" value={form.pets} onChange={set('pets')}>
            <option value="discuss">{t('listings.pets_discuss')}</option>
            <option value="yes">{t('listings.pets_yes')}</option>
            <option value="no">{t('listings.pets_no')}</option>
          </select>
        </div>
        <div className="pd-field">
          <label htmlFor="lst-term">{t('listings.f_term')}</label>
          <input id="lst-term" className="pd-input" value={form.lease_term} onChange={set('lease_term')} placeholder={t('listings.termPlaceholder')} maxLength={60} />
        </div>
        <div className="pd-field">
          <label className="pd-checkbox-label" style={{ marginTop: 26 }}>
            <input type="checkbox" checked={form.smoking_allowed} onChange={set('smoking_allowed')} />
            <span>{t('listings.f_smoking')}</span>
          </label>
        </div>
      </div>

      <div className="pd-field">
        <label htmlFor="lst-desc">{t('listings.f_description')}</label>
        <textarea id="lst-desc" className="pd-input" rows={6} value={form.description} onChange={set('description')} maxLength={5000} placeholder={t('listings.descPlaceholder')} />
      </div>
      <label className="pd-checkbox-label">
        <input type="checkbox" checked={form.show_street} onChange={set('show_street')} />
        <span>{t('listings.f_show_street')}</span>
      </label>

      <div className="pd-lst-photos">
        <div className="pd-kit-head">
          <strong>{t('listings.photos', { count: photos.length })}</strong>
          <label className={`pd-btn pd-btn-secondary pd-btn-sm${busy === 'photo' ? ' is-busy' : ''}`} htmlFor="lst-photo-input">
            {busy === 'photo' ? t('listings.uploading') : t('listings.addPhotos')}
          </label>
          <input id="lst-photo-input" type="file" accept="image/*,.heic,.heif" multiple className="pd-visually-hidden" onChange={upload} disabled={busy === 'photo'} />
        </div>
        {photos.length === 0 ? (
          <p className="pd-field-hint">{t('listings.photosHint')}</p>
        ) : (
          <ul className="pd-photo-grid">
            {photos.map((p, i) => (
              <li key={p.path}>
                <img src={p.url} alt={t('listings.photoAlt', { n: i + 1 })} />
                {i === 0 && <span className="pd-photo-cover">{t('listings.cover')}</span>}
                <div className="pd-photo-tools">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('listings.moveLeft')}>←</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} aria-label={t('listings.moveRight')}>→</button>
                  <button type="button" onClick={() => photoAction({ remove: p.path })} aria-label={t('listings.removePhoto')}>✕</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="pd-lst-actions">
        <button type="button" className="pd-btn pd-btn-secondary" onClick={() => save()} disabled={!!busy}>
          {busy === 'save' ? t('listings.saving') : t('listings.save')}
        </button>
        {listing.status !== 'published' && (
          <button type="button" className="pd-btn pd-btn-primary" onClick={() => save({ status: 'published' })} disabled={!!busy}>
            {busy === 'published' ? t('listings.publishing') : t('listings.publish')}
          </button>
        )}
        {listing.status === 'published' && (
          <>
            <a className="pd-btn pd-btn-secondary" href={publicListingUrl(listing.slug)} target="_blank" rel="noreferrer">{t('listings.viewPublic')}</a>
            <button type="button" className="pd-btn pd-btn-secondary" onClick={() => save({ status: 'closed' })} disabled={!!busy}>{t('listings.closeListing')}</button>
          </>
        )}
        {saved && <span className="pd-set-ok">{t('listings.saved')}</span>}
        <span className="pd-spacer" />
        <button type="button" className="pd-link-btn pd-danger-link" onClick={del}>{t('listings.delete')}</button>
      </div>
      {listing.status === 'published' && <p className="pd-field-hint">{t('listings.publishedHint')}</p>}
      {listing.status === 'closed' && <p className="pd-field-hint">{t('listings.closedHint')}</p>}
    </div>
  );
}

// ---------- Page ----------
export default function ListingsPage() {
  const { t, i18n } = useTranslation();
  const [listings, setListings] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [newPropertyId, setNewPropertyId] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [kitFor, setKitFor] = useState(null);
  const [appsFor, setAppsFor] = useState(() => new URLSearchParams(window.location.search).get('listing'));

  const load = useCallback(async () => {
    try {
      const [l, pt] = await Promise.all([api('/api/listings'), loadPropertiesAndTenants()]);
      setListings(l.listings || []);
      setProperties(pt.properties);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const propById = useMemo(() => Object.fromEntries(properties.map((p) => [String(p.id), p])), [properties]);

  const openFull = async (l, then) => {
    try {
      const data = await api(`/api/listings/${l.id}`);
      then({ ...data.listing, photo_urls: data.listing.photo_urls || [] });
    } catch (err) {
      setError(err.message);
    }
  };

  const create = async (e) => {
    e.preventDefault();
    if (!newPropertyId) return;
    setCreating(true);
    setError('');
    try {
      const data = await api('/api/listings', { method: 'POST', body: { property_id: newPropertyId, unit_label: newUnit } });
      setNewOpen(false);
      setNewUnit('');
      await load();
      setEditing({ ...data.listing, photo_urls: [] });
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <AppShell active="listings" wide>
      <div className="pd-page-header-row">
        <div className="pd-page-header">
          <h1>{t('listings.pageTitle')}</h1>
          <p>{t('listings.pageSubtitle')}</p>
        </div>
        {!editing && (
          <button type="button" className="pd-btn pd-btn-primary" onClick={() => { setNewOpen(true); setNewPropertyId(properties[0] ? String(properties[0].id) : ''); }} disabled={!properties.length}>
            {t('listings.newListing')}
          </button>
        )}
      </div>

      {error && <div className="pd-alert">{error}</div>}

      {newOpen && !editing && (
        <form className="pd-card pd-lst-new" onSubmit={create}>
          <h2 className="pd-section-title">{t('listings.newListing')}</h2>
          <div className="pd-form-row">
            <div className="pd-field">
              <label htmlFor="new-lst-property">{t('listings.f_property')}</label>
              <select id="new-lst-property" className="pd-select" value={newPropertyId} onChange={(e) => setNewPropertyId(e.target.value)}>
                {properties.map((p) => <option key={p.id} value={p.id}>{propertyLabel(p)}</option>)}
              </select>
            </div>
            <div className="pd-field">
              <label htmlFor="new-lst-unit">{t('listings.f_unit')}</label>
              <input id="new-lst-unit" className="pd-input" value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="2" />
            </div>
          </div>
          <div className="pd-form-actions">
            <button type="submit" className="pd-btn pd-btn-primary" disabled={creating}>{creating ? t('listings.creating') : t('listings.create')}</button>
            <button type="button" className="pd-btn pd-btn-secondary" onClick={() => setNewOpen(false)}>{t('listings.cancel')}</button>
          </div>
        </form>
      )}

      {editing ? (
        <ListingEditor
          key={editing.id}
          listing={editing}
          property={propById[String(editing.property_id)]}
          onClose={() => setEditing(null)}
          onChanged={load}
        />
      ) : loading ? (
        <p className="pd-empty">{t('listings.loading')}</p>
      ) : listings.length === 0 ? (
        <div className="pd-card pd-lst-empty">
          <h2 className="pd-section-title">{t('listings.emptyTitle')}</h2>
          <p className="pd-empty">{properties.length ? t('listings.emptyBody') : t('listings.emptyNoProperty')}</p>
          <ol className="pd-lst-steps">
            <li>{t('listings.step1')}</li>
            <li>{t('listings.step2')}</li>
            <li>{t('listings.step3')}</li>
          </ol>
        </div>
      ) : (
        <div className="pd-lst-grid">
          {listings.map((l) => {
            const p = propById[String(l.property_id)];
            const showApps = String(appsFor) === String(l.id);
            return (
              <article key={l.id} className={`pd-card pd-lst-card${showApps ? ' is-expanded' : ''}`}>
                <div className="pd-lst-cover">
                  {l.cover_url ? <img src={l.cover_url} alt="" /> : <span>{t('listings.noPhoto')}</span>}
                  <span className={`pd-badge ${STATUS_BADGE[l.status]}`}>{t(`listings.status_${l.status}`)}</span>
                </div>
                <div className="pd-lst-body">
                  <h3>{l.title || t('listings.untitled')}</h3>
                  <p className="pd-lst-sub">{propertyLabel(p)}{l.unit_label ? ` · ${t('listings.unitShort', { unit: l.unit_label })}` : ''}</p>
                  <p className="pd-lst-facts">
                    {l.rent ? <strong>{money(l.rent, i18n.language)}{t('listings.perMonth')}</strong> : <em>{t('listings.noRent')}</em>}
                    {l.rooms ? ` · ${roomsLabel(l.rooms)}` : ''}
                    {l.available_date ? ` · ${t('listings.availableShort', { date: longDate(l.available_date, i18n.language, { month: 'short', day: 'numeric' }) })}` : ''}
                  </p>
                  <div className="pd-lst-buttons">
                    <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => openFull(l, setEditing)}>{t('listings.edit')}</button>
                    {l.status === 'published' && <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => openFull(l, setKitFor)}>{t('listings.kitButton')}</button>}
                    <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => setAppsFor(showApps ? null : l.id)} aria-expanded={showApps}>
                      {t('listings.applicationsButton', { count: l.applications.total })}
                      {l.applications.new > 0 && <span className="pd-dot-count">{l.applications.new}</span>}
                    </button>
                  </div>
                </div>
                {showApps && <Applications listing={l} onCounts={load} />}
              </article>
            );
          })}
        </div>
      )}

      {kitFor && <ListingKit listing={kitFor} property={propById[String(kitFor.property_id)]} onClose={() => setKitFor(null)} />}
    </AppShell>
  );
}
