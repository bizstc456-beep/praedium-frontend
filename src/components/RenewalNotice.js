import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import { computeTalIncrease, talRateFor } from '../utils/talRentIncrease';
import { downloadFile } from '../utils/downloadFile';
import DatePicker from './DatePicker';

// Calendar math on "YYYY-MM-DD" strings (no time zone shift).
function addDays(value, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return '';
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)).toISOString().slice(0, 10);
}
function addMonths(value, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return '';
  const first = new Date(Date.UTC(+m[1], +m[2] - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(+m[3], last));
  return first.toISOString().slice(0, 10);
}
const day = (v) => (v ? String(v).slice(0, 10) : '');
const dollars = (cents) => (cents ? (cents / 100).toFixed(2) : '');

const SENDER_KEY = 'pd-notice-sender';
function loadSender() {
  try { return JSON.parse(window.localStorage.getItem(SENDER_KEY)) || {}; } catch { return {}; }
}
function saveSender(value) {
  try { window.localStorage.setItem(SENDER_KEY, JSON.stringify(value)); } catch { /* private mode */ }
}

// Lease-renewal toolkit for one tenant: work out the increase with the
// TAL method, then produce the lease-modification notice to print or email.
export default function RenewalNotice({ renewal, onClose, onSaved }) {
  const { t, i18n } = useTranslation();
  const uiLang = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr' : 'en';
  const locale = uiLang === 'fr' ? 'fr-CA' : 'en-CA';
  const money = (v) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format(v || 0);
  const signed = (v) => `${v < -0.004 ? '−' : '+'}${money(Math.abs(v))}`;

  const fixedTerm = !renewal.is_month_to_month && !!renewal.lease_end_date;
  const defaultEffective = renewal.renewal_effective_date
    || (renewal.is_month_to_month ? day(renewal.planned_rent_change_date) : addDays(day(renewal.lease_end_date), 1));
  const sender = useMemo(loadSender, []);

  const [calc, setCalc] = useState({
    rent: dollars(renewal.rent_amount),
    buildingAnnualRent: dollars(renewal.building_annual_rent),
    taxesLast: '', taxesThis: '', insuranceLast: '', insuranceThis: '',
    majorWork: '', newServices: '',
  });
  const [prefillNote, setPrefillNote] = useState('');
  const [form, setForm] = useState({
    newRent: renewal.renewal_new_rent ? dollars(renewal.renewal_new_rent) : '',
    effectiveDate: defaultEffective || '',
    newEndDate: fixedTerm ? (day(renewal.renewal_new_end_date) || addMonths(day(renewal.lease_end_date), 12)) : '',
    otherChanges: '',
    lang: renewal.preferred_language || uiLang,
    landlordName: sender.name || renewal.landlord_name || '',
    landlordAddress: sender.address || '',
    landlordPhone: sender.phone || '',
  });
  const [rentTouched, setRentTouched] = useState(!!renewal.renewal_new_rent);
  const [profile, setProfile] = useState(null); // saved signature + contact details
  const [useSignature, setUseSignature] = useState(true);
  const [step, setStep] = useState('terms');
  const [previewHtml, setPreviewHtml] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const effectiveYear = Number(String(form.effectiveDate).slice(0, 4)) || new Date().getFullYear() + 1;
  const thisYear = effectiveYear - 1;
  const lastYear = effectiveYear - 2;
  const tal = talRateFor(effectiveYear);
  const result = computeTalIncrease({ ...calc, rate: tal.rate });

  // Suggested rent follows the calculator until the landlord types their own.
  useEffect(() => {
    if (!rentTouched && Number(calc.rent) > 0) {
      setForm((f) => ({ ...f, newRent: String(Math.round(result.newRent)) }));
    }
  }, [result.newRent, rentTouched, calc.rent]);

  // Saved signature and contact details (Settings).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/account`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (cancelled) return;
        setProfile(data);
        setForm((f) => ({
          ...f,
          landlordAddress: f.landlordAddress || data.mailing_address || '',
          landlordPhone: f.landlordPhone || data.contact_phone || '',
        }));
      } catch {
        /* the form still works by hand */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Taxes and insurance from the expenses recorded for this building.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/expenses/landlord/${session.user.id}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const sums = {};
        (data.expenses || []).forEach((e) => {
          if (e.property_id !== renewal.property_id) return;
          if (e.category !== 'taxes' && e.category !== 'insurance') return;
          const y = Number(String(e.expense_date || '').slice(0, 4));
          const key = `${e.category}-${y}`;
          sums[key] = (sums[key] || 0) + (e.amount || 0);
        });
        if (cancelled) return;
        const pick = (cat, y) => (sums[`${cat}-${y}`] ? (sums[`${cat}-${y}`] / 100).toFixed(2) : '');
        const filled = {
          taxesLast: pick('taxes', lastYear), taxesThis: pick('taxes', thisYear),
          insuranceLast: pick('insurance', lastYear), insuranceThis: pick('insurance', thisYear),
        };
        if (Object.values(filled).some(Boolean)) {
          setCalc((c) => ({
            ...c,
            taxesLast: c.taxesLast || filled.taxesLast,
            taxesThis: c.taxesThis || filled.taxesThis,
            insuranceLast: c.insuranceLast || filled.insuranceLast,
            insuranceThis: c.insuranceThis || filled.insuranceThis,
          }));
          setPrefillNote(t('renewalNotice.prefilled', { last: lastYear, this: thisYear }));
        }
      } catch {
        /* the calculator still works by hand */
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renewal.property_id, lastYear, thisYear]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const send = async (action) => {
    setError('');
    setBusy(action);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error(t('leaseRenewals.pleaseLogIn'));
      saveSender({ name: form.landlordName, address: form.landlordAddress, phone: form.landlordPhone });
      // Keep the address and phone in Settings so the next notice is ready.
      if (profile && (form.landlordAddress !== (profile.mailing_address || '') || form.landlordPhone !== (profile.contact_phone || ''))) {
        apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/account`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ mailing_address: form.landlordAddress, contact_phone: form.landlordPhone }),
        }).then((d) => setProfile(d)).catch(() => {});
      }
      const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/tenants/${renewal.tenant_id}/renewal-notice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          action,
          new_rent: Math.round(Number(form.newRent) * 100),
          effective_date: form.effectiveDate,
          new_end_date: fixedTerm ? form.newEndDate : null,
          other_changes: form.otherChanges,
          lang: form.lang,
          landlord_name: form.landlordName,
          landlord_address: form.landlordAddress,
          landlord_phone: form.landlordPhone,
          use_signature: useSignature,
        }),
      });
      setPreviewHtml(data.notice_html);
      if (data.renewal) onSaved(renewal.tenant_id, data.renewal);
      return data;
    } catch (err) {
      setError(err.message || t('renewalNotice.failed'));
      return null;
    } finally {
      setBusy('');
    }
  };

  const preview = async (e) => {
    e.preventDefault();
    if (!(Number(form.newRent) > 0)) { setError(t('renewalNotice.enterRent')); return; }
    if (!form.landlordName.trim()) { setError(t('renewalNotice.enterName')); return; }
    const data = await send('preview');
    if (data) { setStep('preview'); setDone(''); }
  };

  const downloadPdf = async () => {
    const data = await send('save');
    if (!data) return;
    setBusy('pdf');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      await downloadFile(`${process.env.REACT_APP_BACKEND_URL}/api/tenants/${renewal.tenant_id}/renewal-notice/pdf`, session.access_token);
    } catch (err) {
      setError(err.message || t('renewalNotice.failed'));
    } finally {
      setBusy('');
    }
  };

  const emailIt = async () => {
    const data = await send('email');
    if (data) setDone(t('renewalNotice.emailed', { email: data.emailed_to }));
  };

  const delivered = async () => {
    const data = await send('delivered');
    if (data) setDone(t('renewalNotice.markedSent'));
  };

  const setC = (k) => (e) => setCalc({ ...calc, [k]: e.target.value });
  const setF = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const moneyInput = (id, k, label, placeholder) => (
    <div className="pd-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="pd-input" type="number" step="0.01" min="0" inputMode="decimal"
        value={calc[k]} onChange={setC(k)} placeholder={placeholder} />
    </div>
  );
  const lineRows = [
    ['base', t('renewalNotice.lineBase', { rate: (tal.rate * 100).toFixed(1).replace('.', uiLang === 'fr' ? ',' : '.') })],
    ['taxes', t('renewalNotice.lineTaxes')],
    ['insurance', t('renewalNotice.lineInsurance')],
    ['majorWork', t('renewalNotice.lineMajorWork')],
    ['services', t('renewalNotice.lineServices')],
  ];
  const typed = Number(form.newRent) || 0;
  const current = Number(calc.rent) || 0;

  return (
    <div className="pd-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('renewalNotice.title')} onClick={() => { if (!busy) onClose(); }}>
      <div className="pd-modal pd-ai-modal pd-renewal-modal" onClick={(e) => e.stopPropagation()}>
        <p className="pd-ai-kicker">{t('renewalNotice.kicker')}</p>
        <h2 className="pd-modal-title">{t('renewalNotice.title')} · {renewal.tenant_name}</h2>

        {step === 'terms' && (
          <form onSubmit={preview}>
            <p className="pd-ai-subhead">{t('renewalNotice.step1')}</p>
            <p className="pd-ai-hint">{t('renewalNotice.calcIntro', { last: lastYear, this: thisYear })}</p>
            {prefillNote && <div className="pd-ai-note">{prefillNote}</div>}
            <div className="pd-form-row">
              {moneyInput('rn-rent', 'rent', t('renewalNotice.currentRent'), '1250')}
              {moneyInput('rn-building', 'buildingAnnualRent', t('renewalNotice.buildingRent'), '60000')}
            </div>
            <div className="pd-form-row">
              {moneyInput('rn-tax-last', 'taxesLast', t('renewalNotice.taxesYear', { year: lastYear }), '4450')}
              {moneyInput('rn-tax-this', 'taxesThis', t('renewalNotice.taxesYear', { year: thisYear }), '4740')}
            </div>
            <div className="pd-form-row">
              {moneyInput('rn-ins-last', 'insuranceLast', t('renewalNotice.insuranceYear', { year: lastYear }), '3200')}
              {moneyInput('rn-ins-this', 'insuranceThis', t('renewalNotice.insuranceYear', { year: thisYear }), '3650')}
            </div>
            <div className="pd-form-row">
              {moneyInput('rn-work', 'majorWork', t('renewalNotice.majorWork', { year: thisYear }), '0')}
              {moneyInput('rn-services', 'newServices', t('renewalNotice.newServices'), '0')}
            </div>

            <div className="pd-renewal-result">
              <div className="pd-renewal-result-head">
                <span>{t('renewalNotice.suggested')}</span>
                <strong>{money(result.newRent)}</strong>
                <em>{signed(result.increase)} · {(result.percent * 100).toFixed(2)} %</em>
              </div>
              <dl>
                {lineRows.map(([k, label]) => (
                  <div key={k}><dt>{label}</dt><dd>{signed(result.lines[k])}</dd></div>
                ))}
              </dl>
              <p className="pd-ai-disclaimer" style={{ margin: '10px 0 0' }}>
                {tal.isEstimate
                  ? t('renewalNotice.rateEstimate', { year: tal.year, next: effectiveYear })
                  : t('renewalNotice.rateNote', { year: tal.year })}
                {' '}{t('renewalNotice.shareNote', { share: Math.round(result.share * 100) })}
              </p>
            </div>

            <p className="pd-ai-subhead">{t('renewalNotice.step2')}</p>
            <div className="pd-form-row">
              <div className="pd-field">
                <label htmlFor="rn-new-rent">{t('renewalNotice.newRent')}</label>
                <input id="rn-new-rent" className="pd-input" type="number" step="0.01" min="0" inputMode="decimal"
                  value={form.newRent} onChange={(e) => { setRentTouched(true); setF('newRent')(e); }} />
                {current > 0 && typed > 0 && (
                  <small className="pd-field-hint">
                    {t('renewalNotice.vsCurrent', { amount: signed(typed - current), pct: (((typed - current) / current) * 100).toFixed(2) })}
                  </small>
                )}
              </div>
              <div className="pd-field">
                <label htmlFor="rn-effective">{t('renewalNotice.effectiveDate')}</label>
                <DatePicker id="rn-effective" value={form.effectiveDate} onChange={(d) => setForm({ ...form, effectiveDate: d })} />
              </div>
            </div>
            <div className="pd-form-row">
              {fixedTerm && (
                <div className="pd-field">
                  <label htmlFor="rn-end">{t('renewalNotice.newEndDate')}</label>
                  <DatePicker id="rn-end" value={form.newEndDate} onChange={(d) => setForm({ ...form, newEndDate: d })} />
                </div>
              )}
              <div className="pd-field">
                <label htmlFor="rn-lang">{t('renewalNotice.language')}</label>
                <select id="rn-lang" className="pd-select" value={form.lang} onChange={setF('lang')}>
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
                <small className="pd-field-hint">{t('renewalNotice.languageHint')}</small>
              </div>
            </div>
            <div className="pd-field">
              <label htmlFor="rn-other">{t('renewalNotice.otherChanges')}</label>
              <textarea id="rn-other" className="pd-input" rows={2} value={form.otherChanges} onChange={setF('otherChanges')}
                placeholder={t('renewalNotice.otherChangesPlaceholder')} />
            </div>
            <div className="pd-form-row">
              <div className="pd-field">
                <label htmlFor="rn-name">{t('renewalNotice.yourName')}</label>
                <input id="rn-name" className="pd-input" value={form.landlordName} onChange={setF('landlordName')} />
              </div>
              <div className="pd-field">
                <label htmlFor="rn-phone">{t('renewalNotice.yourPhone')}</label>
                <input id="rn-phone" className="pd-input" value={form.landlordPhone} onChange={setF('landlordPhone')} />
              </div>
            </div>
            {profile && (profile.signature_png ? (
              <label className="pd-check-row" htmlFor="rn-use-signature">
                <input id="rn-use-signature" type="checkbox" checked={useSignature} onChange={(e) => setUseSignature(e.target.checked)} />
                <span>{t('renewalNotice.useSignature')}</span>
                <img src={profile.signature_png} alt="" className="pd-sig-thumb" />
              </label>
            ) : (
              <p className="pd-ai-hint">
                {t('renewalNotice.noSignature')} <Link to="/settings">{t('renewalNotice.addSignature')}</Link>
              </p>
            ))}
            <div className="pd-field">
              <label htmlFor="rn-address">{t('renewalNotice.yourAddress')}</label>
              <input id="rn-address" className="pd-input" value={form.landlordAddress} onChange={setF('landlordAddress')}
                placeholder={t('renewalNotice.yourAddressPlaceholder')} />
            </div>

            {error && <div className="pd-alert">{error}</div>}
            <div className="pd-modal-actions">
              <button type="button" className="pd-btn pd-btn-secondary" onClick={onClose}>{t('renewalNotice.close')}</button>
              <button type="submit" className="pd-btn pd-btn-primary" disabled={!!busy}>
                {busy ? t('renewalNotice.working') : t('renewalNotice.previewNotice')}
              </button>
            </div>
          </form>
        )}

        {step === 'preview' && (
          <>
            <div className="pd-notice-paper" dangerouslySetInnerHTML={{ __html: previewHtml }} />
            <p className="pd-ai-hint pd-notice-actions">{t('renewalNotice.deliveryTip')}</p>
            {error && <div className="pd-alert pd-notice-actions">{error}</div>}
            {done && <div className="pd-alert-success pd-notice-actions" style={{ marginBottom: 12 }}>{done}</div>}
            <div className="pd-modal-actions pd-notice-actions">
              <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setStep('terms'); setDone(''); }} disabled={!!busy}>
                {t('renewalNotice.back')}
              </button>
              <button type="button" className="pd-btn pd-btn-secondary" onClick={downloadPdf} disabled={!!busy}>
                {busy === 'save' || busy === 'pdf' ? t('renewalNotice.working') : t('renewalNotice.downloadPdf')}
              </button>
              <button type="button" className="pd-btn pd-btn-secondary" onClick={emailIt} disabled={!!busy || !renewal.has_email}
                title={renewal.has_email ? '' : t('renewalNotice.noEmail')}>
                {busy === 'email' ? t('renewalNotice.working') : t('renewalNotice.email')}
              </button>
              {done
                ? <button type="button" className="pd-btn pd-btn-primary" onClick={onClose}>{t('renewalNotice.done')}</button>
                : (
                  <button type="button" className="pd-btn pd-btn-primary" onClick={delivered} disabled={!!busy}>
                    {busy === 'delivered' ? t('renewalNotice.working') : t('renewalNotice.delivered')}
                  </button>
                )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
