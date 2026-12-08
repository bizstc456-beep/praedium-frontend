import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import BrandMark from './BrandMark';
import { formatUnitLabel } from '../utils/formatUnitLabel';

// Printable rent receipt, shown in a modal. Used by the landlord right after
// recording a payment and by the tenant from their payment history.
// "Print / Save as PDF" uses the browser's print dialog; the print styles in
// dashboard.css hide everything except the receipt.
export default function RentReceipt({ receipt, onClose }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr' : 'en';
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.body.classList.add('pd-printing-receipt');
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('pd-printing-receipt');
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  if (!receipt) return null;

  const amount = new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' })
    .format((Number(receipt.amount) || 0) / 100);
  const dateValue = receipt.payment_date ? String(receipt.payment_date).slice(0, 10) : '';
  const date = dateValue
    ? new Date(`${dateValue}T12:00:00Z`).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
    : '—';
  const methodKey = { 'e-transfer': 'eTransfer', cheque: 'cheque', cash: 'cash', card: 'card' }[receipt.payment_method];
  const method = methodKey ? t(`properties.paymentMethods.${methodKey}`) : (receipt.payment_method || '—');
  const place = [receipt.address, formatUnitLabel(receipt.unit_label, t('receipt.unit')) || null].filter(Boolean).join(' · ');

  return (
    <div className="pd-modal-backdrop pd-receipt-backdrop" role="dialog" aria-modal="true" aria-label={t('receipt.title')} onClick={onClose}>
      <div className="pd-modal pd-receipt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pd-receipt" id="pd-receipt">
          <div className="pd-receipt-head">
            <BrandMark size={30} />
            <div>
              <p className="pd-receipt-kicker">{t('receipt.title')}</p>
              <p className="pd-receipt-number">{receipt.receipt_number}</p>
            </div>
          </div>
          <p className="pd-receipt-amount">{amount}</p>
          <p className="pd-receipt-date">{t('receipt.receivedOn', { date })}</p>
          <dl className="pd-receipt-rows">
            <div><dt>{t('receipt.tenant')}</dt><dd>{receipt.tenant_name || '—'}</dd></div>
            {place && <div><dt>{t('receipt.property')}</dt><dd>{place}</dd></div>}
            <div><dt>{t('receipt.method')}</dt><dd>{method}</dd></div>
            {receipt.landlord_name && <div><dt>{t('receipt.receivedBy')}</dt><dd>{receipt.landlord_name}</dd></div>}
            <div><dt>{t('receipt.number')}</dt><dd>{receipt.receipt_number}</dd></div>
          </dl>
          {receipt.landlord_signature && /^data:image\/png;base64,/.test(receipt.landlord_signature) && (
            <div className="pd-receipt-signature">
              <img src={receipt.landlord_signature} alt="" />
              <span>{receipt.landlord_name ? t('receipt.signedBy', { name: receipt.landlord_name }) : t('receipt.receivedBy')}</span>
            </div>
          )}
          <p className="pd-receipt-foot">{t('receipt.footer')}</p>
        </div>
        {receipt.emailed_to && <div className="pd-alert-success pd-receipt-actions" style={{ marginTop: 14 }}>{t('receipt.emailedTo', { email: receipt.emailed_to })}</div>}
        <div className="pd-modal-actions pd-receipt-actions">
          <button type="button" className="pd-btn pd-btn-secondary" onClick={onClose}>{t('receipt.close')}</button>
          <button type="button" className="pd-btn pd-btn-primary" onClick={() => window.print()}>{t('receipt.print')}</button>
        </div>
      </div>
    </div>
  );
}
