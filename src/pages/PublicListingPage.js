import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PublicFrame from '../components/PublicFrame';
import { api, money, longDate, isFr } from '../utils/backend';
import { includedLabel } from '../utils/listingKit';
import DatePicker from '../components/DatePicker';

const EMPTY = {
  full_name: '', email: '', phone: '', current_address: '', move_in_date: '', occupants: '',
  pets: '', smoker: '',
  current_landlord_name: '', current_landlord_phone: '', years_at_current: '',
  references: [], message: '', consent: false, website: '',
};

// Extra references beyond the current landlord, added one line at a time.
const MAX_REFERENCES = 5;

export default function PublicListingPage() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const lang = isFr(i18n.language) ? 'fr' : 'en';
  const [listing, setListing] = useState(null);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState('');
  const thumbsRef = useRef(null);
  const touchX = useRef(null);
  const photoCount = listing && listing.photos ? listing.photos.length : 0;
  const step = (d) => setPhoto((p) => (photoCount ? (p + d + photoCount) % photoCount : 0));

  // Left / right arrow keys change the photo (but not while typing in the form).
  useEffect(() => {
    if (photoCount < 2) return undefined;
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable)) return;
      if (e.key === 'ArrowLeft') setPhoto((p) => (p - 1 + photoCount) % photoCount);
      if (e.key === 'ArrowRight') setPhoto((p) => (p + 1) % photoCount);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photoCount]);

  // Keep the selected thumbnail in view.
  useEffect(() => {
    const strip = thumbsRef.current;
    const btn = strip && strip.children[photo];
    if (btn && btn.scrollIntoView) btn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [photo]);

  useEffect(() => {
    (async () => {
      try {
        const data = await api(`/api/public/listings/${encodeURIComponent(slug)}`, { auth: 'none' });
        setListing(data.listing);
        document.title = `${data.listing.title} · Praedium`;
      } catch (err) {
        setError(err.message);
      }
    })();
  }, [slug]);

  const addReference = () => {
    if (form.references.length >= MAX_REFERENCES) return;
    setForm({ ...form, references: [...form.references, { name: '', phone: '' }] });
    // Focus the new name field once it's on screen.
    const next = form.references.length;
    setTimeout(() => { const el = document.getElementById(`ap-ref-${next}`); if (el) el.focus(); }, 0);
  };
  const setReference = (i, k) => (e) => setForm({
    ...form,
    references: form.references.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)),
  });
  const removeReference = (i) => setForm({ ...form, references: form.references.filter((_, j) => j !== i) });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.consent) { setFormError(t('publicListing.needConsent')); return; }
    setSending(true);
    try {
      const references = form.references
        .map((r) => ({ name: r.name.trim(), phone: r.phone.trim() }))
        .filter((r) => r.name || r.phone);
      await api(`/api/public/listings/${encodeURIComponent(slug)}/apply`, { method: 'POST', auth: 'none', body: { ...form, references, lang } });
      setSent(true);
      window.scrollTo({ top: document.getElementById('apply').offsetTop - 20, behavior: 'smooth' });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSending(false);
    }
  };

  const footer = <span>{t('publicListing.footer')}</span>;

  if (error) {
    return (
      <PublicFrame footer={footer}>
        <div className="pd-card pd-pub-missing">
          <h1>{t('publicListing.notFoundTitle')}</h1>
          <p>{t('publicListing.notFoundBody')}</p>
        </div>
      </PublicFrame>
    );
  }
  if (!listing) return <PublicFrame footer={footer}><p className="pd-empty">{t('publicListing.loading')}</p></PublicFrame>;

  const l = listing;
  const closed = l.status !== 'published';
  const rooms = l.rooms ? String(l.rooms).replace(' 1/2', '½') : null;
  const where = [l.location.street, l.location.city].filter(Boolean).join(', ');
  const facts = [
    rooms,
    l.bedrooms != null ? t('publicListing.bedrooms', { count: Number(l.bedrooms) }) : null,
    l.bathrooms ? t('publicListing.bathrooms', { count: Number(l.bathrooms) }) : null,
    l.size_sqft ? t('publicListing.size', { n: l.size_sqft }) : null,
  ].filter(Boolean);

  return (
    <PublicFrame footer={footer}>
      <article className="pd-pub-listing">
        {l.photos.length > 0 && (
          <div className="pd-pub-gallery">
            <div
              className="pd-pub-stage"
              onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
              onTouchEnd={(e) => {
                if (touchX.current == null) return;
                const dx = e.changedTouches[0].clientX - touchX.current;
                touchX.current = null;
                if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
              }}
            >
              <img className="pd-pub-hero" src={l.photos[photo]} alt={t('publicListing.photoAlt', { n: photo + 1, total: l.photos.length })} />
              {l.photos.length > 1 && (
                <>
                  <button type="button" className="pd-pub-nav pd-pub-prev" onClick={() => step(-1)} aria-label={t('publicListing.prevPhoto')}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                  </button>
                  <button type="button" className="pd-pub-nav pd-pub-next" onClick={() => step(1)} aria-label={t('publicListing.nextPhoto')}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                  </button>
                  <span className="pd-pub-count" aria-live="polite">{photo + 1} / {l.photos.length}</span>
                </>
              )}
            </div>
            {l.photos.length > 1 && (
              <div className="pd-pub-thumbs" role="list" ref={thumbsRef}>
                {l.photos.map((src, i) => (
                  <button key={src} type="button" role="listitem" className={i === photo ? 'is-on' : ''} onClick={() => setPhoto(i)} aria-label={t('publicListing.photoAlt', { n: i + 1, total: l.photos.length })}>
                    <img src={src} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="pd-pub-cols">
          <div className="pd-pub-info">
            {closed && <div className="pd-alert">{t('publicListing.closed')}</div>}
            <h1>{l.title}</h1>
            <p className="pd-pub-where">{where}{l.location.postal_prefix ? ` (${l.location.postal_prefix})` : ''}</p>
            <div className="pd-pub-price">
              <strong>{money(l.rent, lang)}</strong><span>{t('publicListing.perMonth')}</span>
            </div>
            {!closed && !sent && <a className="pd-btn pd-btn-primary pd-pub-jump" href="#apply">{t('publicListing.applyNow')}</a>}
            <ul className="pd-pub-facts">
              {l.available_date && <li><span>{t('publicListing.available')}</span><strong>{longDate(l.available_date, lang)}</strong></li>}
              {facts.length > 0 && <li><span>{t('publicListing.layout')}</span><strong>{facts.join(' · ')}</strong></li>}
              {l.lease_term && <li><span>{t('publicListing.lease')}</span><strong>{l.lease_term}</strong></li>}
              <li><span>{t('publicListing.pets')}</span><strong>{t(`publicListing.pets_${l.pets || 'discuss'}`)}</strong></li>
              <li><span>{t('publicListing.smoking')}</span><strong>{l.smoking_allowed ? t('publicListing.smokingYes') : t('publicListing.smokingNo')}</strong></li>
            </ul>
            {l.included.length > 0 && (
              <>
                <h2>{t('publicListing.included')}</h2>
                <ul className="pd-pub-chips">{l.included.map((k) => <li key={k}>{includedLabel(k, lang)}</li>)}</ul>
              </>
            )}
            {l.description && (
              <>
                <h2>{t('publicListing.description')}</h2>
                <p className="pd-pub-desc">{l.description}</p>
              </>
            )}
            {l.landlord_name && <p className="pd-field-hint">{t('publicListing.listedBy', { name: l.landlord_name })}</p>}
          </div>

          <section className="pd-card pd-pub-apply" id="apply">
            {sent ? (
              <div className="pd-pub-sent" role="status">
                <h2>{t('publicListing.sentTitle')}</h2>
                <p>{t('publicListing.sentBody')}</p>
              </div>
            ) : closed ? (
              <p className="pd-empty">{t('publicListing.closedApply')}</p>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2>{t('publicListing.applyTitle')}</h2>
                <p className="pd-field-hint">{t('publicListing.applyIntro')}</p>
                {formError && <div className="pd-alert" role="alert">{formError}</div>}

                <div className="pd-pub-grid">
                  <div className="pd-field"><label htmlFor="ap-name">{t('publicListing.f_name')} *</label><input id="ap-name" className="pd-input" value={form.full_name} onChange={set('full_name')} autoComplete="name" required /></div>
                  <div className="pd-field"><label htmlFor="ap-email">{t('publicListing.f_email')} *</label><input id="ap-email" type="email" className="pd-input" value={form.email} onChange={set('email')} autoComplete="email" required /></div>
                  <div className="pd-field"><label htmlFor="ap-phone">{t('publicListing.f_phone')} *</label><input id="ap-phone" type="tel" className="pd-input" value={form.phone} onChange={set('phone')} autoComplete="tel" required /></div>
                  <div className="pd-field"><label htmlFor="ap-movein">{t('publicListing.f_move_in')}</label><DatePicker id="ap-movein" value={form.move_in_date} onChange={(d) => setForm({ ...form, move_in_date: d })} /></div>
                  <div className="pd-field"><label htmlFor="ap-occ">{t('publicListing.f_occupants')}</label><input id="ap-occ" className="pd-input" inputMode="numeric" value={form.occupants} onChange={set('occupants')} /></div>
                  <div className="pd-field"><label htmlFor="ap-addr">{t('publicListing.f_current_address')}</label><input id="ap-addr" className="pd-input" value={form.current_address} onChange={set('current_address')} autoComplete="street-address" /></div>
                </div>

                <h3>{t('publicListing.refsTitle')}</h3>
                <div className="pd-pub-grid">
                  <div className="pd-field"><label htmlFor="ap-ll">{t('publicListing.f_current_landlord')}</label><input id="ap-ll" className="pd-input" value={form.current_landlord_name} onChange={set('current_landlord_name')} /></div>
                  <div className="pd-field"><label htmlFor="ap-llp">{t('publicListing.f_current_landlord_phone')}</label><input id="ap-llp" type="tel" className="pd-input" value={form.current_landlord_phone} onChange={set('current_landlord_phone')} /></div>
                  <div className="pd-field"><label htmlFor="ap-years">{t('publicListing.f_years_at_current')}</label><input id="ap-years" className="pd-input" value={form.years_at_current} onChange={set('years_at_current')} /></div>
                  {form.references.map((r, i) => (
                    <React.Fragment key={i}>
                      <div className="pd-field"><label htmlFor={`ap-ref-${i}`}>{t('publicListing.f_reference_n', { n: i + 1 })}</label><input id={`ap-ref-${i}`} className="pd-input" value={r.name} onChange={setReference(i, 'name')} /></div>
                      <div className="pd-field"><label htmlFor={`ap-refp-${i}`}>{t('publicListing.f_reference_phone')}</label><input id={`ap-refp-${i}`} type="tel" className="pd-input" value={r.phone} onChange={setReference(i, 'phone')} /></div>
                      <div className="pd-pub-ref-remove">
                        <button type="button" className="pd-pub-ref-x" onClick={() => removeReference(i)} aria-label={t('publicListing.removeReference', { n: i + 1 })}>
                          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                          <span>{t('publicListing.remove')}</span>
                        </button>
                      </div>
                    </React.Fragment>
                  ))}
                </div>
                {form.references.length < MAX_REFERENCES && (
                  <button type="button" className="pd-pub-add-ref" onClick={addReference}>
                    <span className="pd-pub-add-ref-plus" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
                    </span>
                    {t('publicListing.addReference')}
                  </button>
                )}

                <h3>{t('publicListing.otherTitle')}</h3>
                <div className="pd-pub-grid">
                  <div className="pd-field"><label htmlFor="ap-pets">{t('publicListing.f_pets')}</label><input id="ap-pets" className="pd-input" value={form.pets} onChange={set('pets')} placeholder={t('publicListing.petsPlaceholder')} /></div>
                  <div className="pd-field">
                    <label htmlFor="ap-smoke">{t('publicListing.f_smoker')}</label>
                    <select id="ap-smoke" className="pd-select" value={form.smoker} onChange={set('smoker')}>
                      <option value="">—</option>
                      <option value="no">{t('publicListing.no')}</option>
                      <option value="yes">{t('publicListing.yes')}</option>
                    </select>
                  </div>
                  <div className="pd-field pd-pub-span-all"><label htmlFor="ap-msg">{t('publicListing.f_message')}</label><textarea id="ap-msg" className="pd-input" rows={4} value={form.message} onChange={set('message')} maxLength={2000} /></div>
                </div>

                <div className="pd-hp" aria-hidden="true">
                  <label htmlFor="ap-website">Website</label>
                  <input id="ap-website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} />
                </div>

                <div className="pd-pub-submit">
                  <div>
                    <label className="pd-checkbox-label pd-consent">
                      <input type="checkbox" checked={form.consent} onChange={set('consent')} />
                      <span>{t('publicListing.consent')}</span>
                    </label>
                    <p className="pd-field-hint">{t('publicListing.privacy')}</p>
                  </div>
                  <button type="submit" className="pd-btn pd-btn-primary" disabled={sending}>
                    {sending ? t('publicListing.sending') : t('publicListing.send')}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </article>
    </PublicFrame>
  );
}
