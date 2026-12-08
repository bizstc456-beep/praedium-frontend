import React, { useState, useEffect } from 'react';
import { supabaseTenant as supabase } from '../utils/supabaseClient';
import { useTranslation } from 'react-i18next';
import TenantShell from '../components/TenantShell';
import { apiRequest } from '../utils/api';
import RentReceipt from '../components/RentReceipt';
import TenantRenewalCard from '../components/TenantRenewalCard';
import TenantPayRent from '../components/TenantPayRent';
import TenantInspections from '../components/TenantInspections';

function formatMoney(cents) {
  const amount = (cents || 0) / 100;
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const parts = abs.toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${parts[0]},${parts[1]}$`;
}

// A "YYYY-MM-DD" date is a calendar day, not a moment: new Date("2026-12-04")
// is midnight UTC, which shows as Dec 3 in Quebec. Read the day from the
// string itself so the date never shifts.
function formatDate(value) {
  if (!value) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-CA');
}

const METHOD_KEYS = { 'e-transfer': 'eTransfer', cheque: 'cheque', cash: 'cash', card: 'card' };

export default function TenantPortalPage() {
  const { t } = useTranslation();
  const [tenant, setTenant] = useState(null);
  const [property, setProperty] = useState(null);
  const [payments, setPayments] = useState([]);
  const [landlordName, setLandlordName] = useState(null);
  const [landlordSignature, setLandlordSignature] = useState(null);
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [openReceipt, setOpenReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAll = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setError(t('tenantPortal.pleaseLogIn'));
        return;
      }
      const backend = process.env.REACT_APP_BACKEND_URL;
      const authHeaders = { Authorization: `Bearer ${session.access_token}` };

      const [meData, paymentsData] = await Promise.all([
        apiRequest(`${backend}/api/tenant-portal/me`, { headers: authHeaders }),
        apiRequest(`${backend}/api/tenant-portal/payments`, { headers: authHeaders }),
      ]);

      setTenant(meData.tenant);
      setProperty(meData.property);
      setLandlordName(meData.landlord_name || null);
      setLandlordSignature(meData.landlord_signature || null);
      setPaymentInfo(meData.payment_info || null);
      setPayments(paymentsData.payments || []);
    } catch (err) {
      console.error('Error loading tenant portal:', err);
      setError(err.message || t('tenantPortal.loadGenericError'));
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <TenantShell active="rental">
        <div className="pd-page-header">
          <h1>{t('tenantPortal.title')}</h1>
        </div>
        <p className="pd-empty">{t('tenantPortal.loading')}</p>
      </TenantShell>
    );
  }

  return (
    <TenantShell active="rental">
      <div className="pd-page-header">
        <h1>{t('tenantPortal.title')}</h1>
        <p>{property ? property.address : t('tenantPortal.subtitleFallback')}</p>
      </div>

      {error && <div className="pd-alert-danger">{error}</div>}
      {tenant && (
        <>
          <TenantRenewalCard />
          <TenantInspections />
          <div className="pd-chips">
            <div className="pd-chip"><b>{formatMoney(tenant.rent_amount)}</b><span>{t('tenantPortal.monthlyRent')}</span></div>

            <div className="pd-chip"><b>{formatDate(tenant.lease_end_date)}</b><span>{t('tenantPortal.leaseEnds')}</span></div>
          </div>

          <TenantPayRent info={paymentInfo} rentAmount={tenant.rent_amount} />

          <div className="pd-card" style={{ marginBottom: 24 }}>
            <h2 className="pd-section-title">{t('tenantPortal.leaseDetailsTitle')}</h2>
            <div className="pd-prow-city">
              {t('tenantPortal.unitLabel')}: {tenant.unit_label || '—'}<br />
              {t('tenantPortal.leaseStartLabel')}: {formatDate(tenant.lease_start_date)}<br />
              {t('tenantPortal.leaseEndLabel')}: {formatDate(tenant.lease_end_date)}
            </div>
          </div>

          {(tenant.lowest_rent_disclosed_amount || tenant.lowest_rent_disclosure_note) && (
            <div className="pd-card" style={{ marginBottom: 24 }}>
              <h2 className="pd-section-title">{t('tenantPortal.rentHistoryTitle')}</h2>
              <div className="pd-prow-city">
                {tenant.lowest_rent_disclosed_amount ? (
                  <>{t('tenantPortal.rentHistoryAmountLabel')}: {formatMoney(tenant.lowest_rent_disclosed_amount)}<br /></>
                ) : null}
                {tenant.lowest_rent_disclosure_note ? (
                  <>{t('tenantPortal.rentHistoryNoteLabel')}: {tenant.lowest_rent_disclosure_note}</>
                ) : null}
              </div>
            </div>
          )}

          <h2 className="pd-section-title">{t('tenantPortal.paymentHistoryTitle')}</h2>
          {payments.length === 0 ? (
            <p className="pd-empty">{t('tenantPortal.noPayments')}</p>
          ) : (
            <div className="pd-table-wrap">
              <table className="pd-table pd-table-stack">
                <thead>
                  <tr>
                    <th>{t('tenantPortal.columnDate')}</th>
                    <th>{t('tenantPortal.columnAmount')}</th>
                    <th>{t('tenantPortal.columnMethod')}</th>
                    <th>{t('tenantPortal.columnStatus')}</th>
                    <th>{t('tenantPortal.columnReceipt')}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td data-label={t('tenantPortal.columnDate')}>{formatDate(p.payment_date || p.created_at)}</td>
                      <td data-label={t('tenantPortal.columnAmount')}>{formatMoney(p.amount)}</td>
                      <td data-label={t('tenantPortal.columnMethod')}>{METHOD_KEYS[p.payment_method] ? t(`properties.paymentMethods.${METHOD_KEYS[p.payment_method]}`) : (p.payment_method || '—')}</td>
                      <td data-label={t('tenantPortal.columnStatus')}>
                        <span className={`pd-badge ${p.status === 'paid' ? 'good' : 'warn'}`}>
                          {p.status === 'paid' ? t('tenantPortal.statusPaid') : p.status}
                        </span>
                      </td>
                      <td data-label={t('tenantPortal.columnReceipt')}>
                        {p.status === 'paid' ? (
                          <button
                            type="button"
                            className="pd-link-btn"
                            onClick={() => setOpenReceipt({
                              receipt_number: p.receipt_number,
                              amount: p.amount,
                              payment_date: p.payment_date || p.created_at,
                              payment_method: p.payment_method,
                              tenant_name: tenant.name,
                              landlord_name: landlordName,
                              landlord_signature: landlordSignature,
                              address: property ? property.address : null,
                              unit_label: tenant.unit_label,
                            })}
                          >
                            {t('tenantPortal.viewReceipt')}
                          </button>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {openReceipt && <RentReceipt receipt={openReceipt} onClose={() => setOpenReceipt(null)} />}
    </TenantShell>
  );
}
