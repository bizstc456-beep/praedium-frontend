import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SignaturePad from './SignaturePad';
import { api, download, longDate, isFr } from '../utils/backend';
import '../styles/dashboard.css';
import '../styles/features.css';

// Tenant portal: move-in / move-out inspection reports the landlord sent,
// to read (PDF) and sign, with room for the tenant's own comments.
export default function TenantInspections() {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState([]);
  const [signing, setSigning] = useState(null);
  const [sig, setSig] = useState(null);
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const data = await api('/api/tenant-portal/inspections', { auth: 'tenant' });
      setList(data.inspections || []);
    } catch { /* the rest of the portal still works */ }
  };
  useEffect(() => { load(); }, []);

  if (!list.length) return null;

  const pdf = async (x) => {
    setError('');
    try {
      await download(`/api/tenant-portal/inspections/${x.id}/pdf?lang=${isFr(i18n.language) ? 'fr' : 'en'}`, { auth: 'tenant', fallbackName: 'inspection.pdf' });
    } catch (err) {
      setError(err.message);
    }
  };

  const sign = async (x) => {
    setError('');
    if (!sig) { setError(t('tenantInspections.signFirst')); return; }
    setBusy(true);
    try {
      await api(`/api/tenant-portal/inspections/${x.id}/sign`, { method: 'POST', auth: 'tenant', body: { signature_png: sig, comments } });
      setSigning(null);
      setSig(null);
      setComments('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pd-card pd-tenant-insp">
      <h2 className="pd-section-title">{t('tenantInspections.title')}</h2>
      {error && <div className="pd-alert">{error}</div>}
      <ul className="pd-tenant-insp-list">
        {list.map((x) => (
          <li key={x.id}>
            <div className="pd-tenant-insp-row">
              <div>
                <strong>{t(`tenantInspections.type_${x.type}`)}</strong>
                <span className="pd-set-muted"> · {longDate(x.inspection_date, i18n.language)}</span>
              </div>
              <div className="pd-tenant-insp-actions">
                <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => pdf(x)}>{t('tenantInspections.read')}</button>
                {x.tenant_signed_at
                  ? <span className="pd-badge good">{t('tenantInspections.signed')}</span>
                  : signing !== x.id && <button type="button" className="pd-btn pd-btn-primary pd-btn-sm" onClick={() => { setSigning(x.id); setError(''); }}>{t('tenantInspections.review')}</button>}
              </div>
            </div>
            {signing === x.id && (
              <div className="pd-tenant-insp-sign">
                <p className="pd-field-hint">{t('tenantInspections.hint')}</p>
                <div className="pd-field">
                  <label htmlFor={`ti-comments-${x.id}`}>{t('tenantInspections.comments')}</label>
                  <textarea id={`ti-comments-${x.id}`} className="pd-input" rows={3} value={comments} onChange={(e) => setComments(e.target.value)} placeholder={t('tenantInspections.commentsHint')} />
                </div>
                <SignaturePad id={`ti-sig-${x.id}`} onChange={setSig} height={130} />
                <div className="pd-form-actions" style={{ marginTop: 12 }}>
                  <button type="button" className="pd-btn pd-btn-primary" onClick={() => sign(x)} disabled={busy}>{busy ? t('tenantInspections.sending') : t('tenantInspections.sign')}</button>
                  <button type="button" className="pd-btn pd-btn-secondary" onClick={() => setSigning(null)}>{t('tenantInspections.cancel')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
