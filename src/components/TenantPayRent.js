import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

// Tenant portal: how to pay rent, from the landlord's settings and the
// method set for this tenant.
export default function TenantPayRent({ info, rentAmount }) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr-CA' : 'en-CA';
  const [copied, setCopied] = useState(false);
  if (!info || !info.method || info.method === 'other') return null;
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format((rentAmount || 0) / 100);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(info.etransfer_email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* selectable anyway */ }
  };

  return (
    <div className="pd-card" style={{ marginBottom: 24 }}>
      <h2 className="pd-section-title">{t('payRent.title')}</h2>
      {info.method === 'etransfer' && info.etransfer_email && (
        <>
          <p className="pd-tenant-renewal-lead">{t('payRent.etransfer', { amount: money })}</p>
          <div className="pd-etr-address">
            <code>{info.etransfer_email}</code>
            <button type="button" className="pd-btn pd-btn-secondary" onClick={copy}>{copied ? t('etransfer.copied') : t('etransfer.copy')}</button>
          </div>
          <p className="pd-ai-subhead">{t('payRent.recurringTitle')}</p>
          <p className="pd-ai-hint" style={{ marginTop: 0 }}>{t('payRent.recurring')}</p>
        </>
      )}
      {info.method === 'cheque' && <p className="pd-tenant-renewal-lead">{t('payRent.cheque', { amount: money, name: info.cheque_payable_to || '—' })}</p>}
      {info.method === 'cash' && <p className="pd-tenant-renewal-lead">{t('payRent.cash', { amount: money })}</p>}
      {info.method === 'pad' && <p className="pd-tenant-renewal-lead">{t('payRent.pad')}</p>}
    </div>
  );
}
