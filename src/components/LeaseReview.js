import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import { prepareFileForAi, AI_TIMEOUT_MS, AI_ACCEPT } from '../utils/aiUpload';

// Upload a lease (PDF or photo) and get a checklist-style review: the key
// terms it contains and anything a Quebec landlord should double-check.
// "Use these details" hands the extracted terms to the tenant form, where
// the landlord checks them before saving.
export default function LeaseReview({ tenant, onClose, onUseDetails }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr' : 'en';
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const analyze = async (e) => {
    const picked = e.target.files && e.target.files[0];
    if (inputRef.current) inputRef.current.value = '';
    if (!picked) return;
    setError('');
    setReview(null);
    setBusy(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('properties.pleaseLogIn'));
      const file = await prepareFileForAi(picked);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('lang', lang);
      const result = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/tenants/${tenant.id}/lease-review?lang=${lang}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: formData,
        timeoutMs: AI_TIMEOUT_MS,
      });
      setReview(result.review);
    } catch (err) {
      setError(err.message || t('aiLease.failed'));
    } finally {
      setBusy(false);
    }
  };

  const money = (v) => (v === null || v === undefined ? null
    : new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format(v));
  const date = (v) => (v ? new Date(`${v}T12:00:00Z`).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : null);

  const rows = review ? [
    [t('aiLease.tenants'), review.tenant_names.join(', ') || null],
    [t('aiLease.address'), [review.address, review.unit].filter(Boolean).join(' · ') || null],
    [t('aiLease.start'), date(review.lease_start)],
    [t('aiLease.end'), review.lease_start && !review.lease_end ? t('aiLease.indeterminate') : date(review.lease_end)],
    [t('aiLease.rent'), money(review.rent_amount)],
    [t('aiLease.dueDay'), review.rent_due_day ? String(review.rent_due_day) : null],
    [t('aiLease.lowestRent'), money(review.lowest_rent_disclosed)],
    [t('aiLease.services'), review.services_included.join(', ') || null],
  ] : [];
  const warnings = review ? review.flags.filter((f) => f.level === 'warning') : [];
  const infos = review ? review.flags.filter((f) => f.level !== 'warning') : [];
  const hasDetails = review && (review.rent_amount || review.lease_start || review.lease_end || review.rent_due_day || review.unit);

  return (
    <div className="pd-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('aiLease.title')} onClick={() => { if (!busy) onClose(); }}>
      <div className="pd-modal pd-ai-modal pd-ai-modal-wide" onClick={(e) => e.stopPropagation()}>
        <p className="pd-ai-kicker"><span className="pd-ai-spark" aria-hidden="true">✦</span>{t('aiLease.kicker')}</p>
        <h2 className="pd-modal-title">{t('aiLease.title')} · {tenant.name}</h2>

        {!review && (
          <>
            <p className="pd-modal-body">{t('aiLease.intro')}</p>
            <label className={`pd-ai-drop${busy ? ' is-busy' : ''}`} htmlFor="lease-review-file">
              <strong>{busy ? t('aiLease.reading') : t('aiLease.choose')}</strong>
              <span>{busy ? t('aiLease.readingHint') : t('aiLease.chooseHint')}</span>
            </label>
            <input
              id="lease-review-file"
              ref={inputRef}
              type="file"
              accept={AI_ACCEPT}
              className="pd-visually-hidden"
              onChange={analyze}
              disabled={busy}
            />
          </>
        )}

        {error && <div className="pd-alert" style={{ marginTop: 14 }}>{error}</div>}

        {review && (
          <div className="pd-ai-review">
            {review.summary && <p className="pd-ai-summary">{review.summary}</p>}

            <p className="pd-ai-subhead">
              {warnings.length ? t('aiLease.toCheck', { count: warnings.length }) : t('aiLease.noWarnings')}
            </p>
            {review.uses_mandatory_form === true && <p className="pd-ai-ok">✓ {t('aiLease.mandatoryForm')}</p>}
            {warnings.length > 0 && (
              <ul className="pd-ai-flags">
                {warnings.map((f, i) => (
                  <li key={`w${i}`} className="warn"><strong>{f.title}</strong><span>{f.detail}</span></li>
                ))}
              </ul>
            )}
            {infos.length > 0 && (
              <ul className="pd-ai-flags">
                {infos.map((f, i) => (
                  <li key={`i${i}`} className="info"><strong>{f.title}</strong><span>{f.detail}</span></li>
                ))}
              </ul>
            )}

            <p className="pd-ai-subhead">{t('aiLease.keyTerms')}</p>
            <dl className="pd-receipt-rows pd-ai-terms">
              {rows.filter(([, v]) => v).map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>

            <p className="pd-ai-disclaimer">{t('aiLease.disclaimer')}</p>
          </div>
        )}

        <div className="pd-modal-actions">
          {review && (
            <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setReview(null); setError(''); }}>
              {t('aiLease.another')}
            </button>
          )}
          {hasDetails && (
            <button type="button" className="pd-btn pd-btn-primary" onClick={() => onUseDetails(review)}>
              {t('aiLease.useDetails')}
            </button>
          )}
          <button type="button" className="pd-btn pd-btn-secondary" onClick={onClose} disabled={busy}>{t('aiLease.close')}</button>
        </div>
      </div>
    </div>
  );
}
