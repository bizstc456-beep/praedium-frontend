import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabaseTenant as supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import { downloadFile } from '../utils/downloadFile';
import SignaturePad from './SignaturePad';

const OPTIONS = ['accepted', 'refused', 'leaving'];

// Tenant portal: the landlord's lease-modification notice, answered and
// signed online. Shown only while there is a notice on file.
export default function TenantRenewalCard() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr-CA' : 'en-CA';
  const [renewal, setRenewal] = useState(null);
  const [showNotice, setShowNotice] = useState(false);
  const [answer, setAnswer] = useState('');
  const [signature, setSignature] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const token = async () => (await supabase.auth.getSession()).data.session?.access_token;

  const load = async () => {
    try {
      const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/tenant-portal/renewal`, {
        headers: { Authorization: `Bearer ${await token()}` },
      });
      setRenewal(data.renewal);
    } catch {
      /* the rest of the portal still works */
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!renewal) return null;

  const date = (v) => {
    if (!v) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
  };
  const money = (cents) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);

  const submit = async () => {
    setError('');
    if (!answer) { setError(t('tenantRenewal.chooseAnswer')); return; }
    if (!signature) { setError(t('tenantRenewal.signFirst')); return; }
    if (!window.confirm(t('tenantRenewal.confirm', { answer: t(`tenantRenewal.option_${answer}`) }))) return;
    setBusy(true);
    try {
      await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/tenant-portal/renewal-response`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
        body: JSON.stringify({ response: answer, signature_png: signature }),
      });
      await load();
    } catch (err) {
      setError(err.message || t('tenantRenewal.failed'));
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setError('');
    try {
      await downloadFile(`${process.env.REACT_APP_BACKEND_URL}/api/tenant-portal/renewal/pdf`, await token());
    } catch (err) {
      setError(err.message || t('tenantRenewal.failed'));
    }
  };

  const answered = !!renewal.response;

  return (
    <div className={`pd-card pd-tenant-renewal${answered ? '' : ' is-open'}`} style={{ marginBottom: 24 }}>
      <p className="pd-ai-kicker">{t('tenantRenewal.kicker')}</p>
      <h2 className="pd-section-title" style={{ marginBottom: 6 }}>
        {answered ? t('tenantRenewal.titleAnswered') : t('tenantRenewal.title')}
      </h2>

      {!answered && (
        <p className="pd-tenant-renewal-lead">
          {t('tenantRenewal.lead', { rent: money(renewal.new_rent), date: date(renewal.effective_date) })}
          {renewal.answer_by && <> {t('tenantRenewal.answerBy', { date: date(renewal.answer_by) })}</>}
        </p>
      )}
      {answered && (
        <p className="pd-tenant-renewal-lead">
          {renewal.response_source === 'tenant'
            ? t('tenantRenewal.youAnswered', { answer: t(`tenantRenewal.option_${renewal.response}`), date: date(renewal.signed_at) })
            : t('tenantRenewal.landlordRecorded', { answer: t(`tenantRenewal.option_${renewal.response}`) })}
        </p>
      )}

      <div className="pd-tenant-renewal-links">
        <button type="button" className="pd-link-btn" onClick={() => setShowNotice((v) => !v)}>
          {showNotice ? t('tenantRenewal.hideNotice') : t('tenantRenewal.readNotice')}
        </button>
        <button type="button" className="pd-link-btn" onClick={download}>{t('tenantRenewal.downloadPdf')}</button>
      </div>
      {showNotice && <div className="pd-notice-paper" dangerouslySetInnerHTML={{ __html: renewal.notice_html }} />}

      {!answered && (
        <>
          <p className="pd-ai-subhead">{t('tenantRenewal.yourAnswer')}</p>
          <div className="pd-answer-options" role="radiogroup" aria-label={t('tenantRenewal.yourAnswer')}>
            {OPTIONS.map((o) => (
              <label key={o} className={`pd-answer-option${answer === o ? ' is-selected' : ''}`} htmlFor={`renewal-answer-${o}`}>
                <input id={`renewal-answer-${o}`} type="radio" name="renewal-answer" value={o} checked={answer === o} onChange={() => setAnswer(o)} />
                <span>
                  <strong>{t(`tenantRenewal.option_${o}`)}</strong>
                  <small>{t(`tenantRenewal.explain_${o}`)}</small>
                </span>
              </label>
            ))}
          </div>
          <p className="pd-ai-subhead">{t('tenantRenewal.signature')}</p>
          <SignaturePad id="tenant-renewal-signature" onChange={setSignature} height={130} />
          {error && <div className="pd-alert" style={{ marginTop: 12 }}>{error}</div>}
          <div className="pd-form-actions" style={{ marginTop: 14 }}>
            <button type="button" className="pd-btn pd-btn-primary" onClick={submit} disabled={busy}>
              {busy ? t('tenantRenewal.sending') : t('tenantRenewal.send')}
            </button>
          </div>
          <p className="pd-ai-disclaimer">{t('tenantRenewal.legal')}</p>
        </>
      )}
      {answered && error && <div className="pd-alert" style={{ marginTop: 12 }}>{error}</div>}
    </div>
  );
}
