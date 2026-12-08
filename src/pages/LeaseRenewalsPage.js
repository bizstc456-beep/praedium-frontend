import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../utils/supabaseClient';
import { useTranslation } from 'react-i18next';
import AppShell from '../components/AppShell';
import { apiRequest } from '../utils/api';
import { formatUnitLabel } from '../utils/formatUnitLabel';
import RenewalNotice from '../components/RenewalNotice';
import { downloadFile } from '../utils/downloadFile';

const STATUS_META = {
  upcoming: { labelKey: 'leaseRenewals.statusUpcoming', badge: 'neutral' },
  in_window: { labelKey: 'leaseRenewals.statusInWindow', badge: 'warn' },
  window_passed: { labelKey: 'leaseRenewals.statusWindowPassed', badge: 'warn' },
  lease_ended: { labelKey: 'leaseRenewals.statusLeaseEnded', badge: 'good' },
  month_to_month_no_date: { labelKey: 'leaseRenewals.statusMonthToMonthNoDate', badge: 'neutral' },
  month_to_month_date_passed: { labelKey: 'leaseRenewals.statusMonthToMonthDatePassed', badge: 'neutral' },
};

// "YYYY-MM-DD" dates are shown as that calendar day (no time zone shift);
// full timestamps use the browser's local day.
function formatDate(value, locale) {
  if (!value) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(value);
  return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatMoney(cents, locale) {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
}

async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

export default function LeaseRenewalsPage() {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr-CA' : 'en-CA';
  const [renewals, setRenewals] = useState([]);
  const [noticeFor, setNoticeFor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [filter, setFilter] = useState('attention'); // 'attention' | 'all'

  const loadRenewals = useCallback(async () => {
    try {
      const session = await getSession();
      if (!session) {
        setError(t('leaseRenewals.pleaseLogIn'));
        return;
      }
      const data = await apiRequest(
        `${process.env.REACT_APP_BACKEND_URL}/api/lease-renewals/landlord/${session.user.id}`,
        { headers: { Authorization: `Bearer ${session.access_token}` } }
      );
      setRenewals(data.renewals || []);
    } catch (err) {
      console.error('Error loading lease renewals:', err);
      setError(err.message || t('leaseRenewals.loadGenericError'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadRenewals();
  }, [loadRenewals]);

  const markSent = async (renewal) => {
    setUpdatingId(renewal.tenant_id);
    setError('');
    try {
      const session = await getSession();
      if (!session) {
        setError(t('leaseRenewals.pleaseLogIn'));
        return;
      }
      const data = await apiRequest(
        `${process.env.REACT_APP_BACKEND_URL}/api/tenants/${renewal.tenant_id}/renewal-notice-sent`,
        { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } }
      );
      setRenewals((prev) => prev.map((r) =>
        r.tenant_id === renewal.tenant_id ? { ...r, renewal_notice_sent_at: data.tenant.renewal_notice_sent_at } : r
      ));
    } catch (err) {
      setError(err.message || t('leaseRenewals.updateFailed'));
    } finally {
      setUpdatingId(null);
    }
  };

  const undoSent = async (renewal) => {
    setUpdatingId(renewal.tenant_id);
    setError('');
    try {
      const session = await getSession();
      if (!session) {
        setError(t('leaseRenewals.pleaseLogIn'));
        return;
      }
      await apiRequest(
        `${process.env.REACT_APP_BACKEND_URL}/api/tenants/${renewal.tenant_id}/renewal-notice-sent`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${session.access_token}` } }
      );
      setRenewals((prev) => prev.map((r) =>
        r.tenant_id === renewal.tenant_id ? { ...r, renewal_notice_sent_at: null } : r
      ));
    } catch (err) {
      setError(err.message || t('leaseRenewals.updateFailed'));
    } finally {
      setUpdatingId(null);
    }
  };

  const applyRenewal = (tenantId, fields) => {
    setRenewals((prev) => prev.map((r) => (r.tenant_id === tenantId ? { ...r, ...fields } : r)));
  };

  const setResponse = async (renewal, response) => {
    setUpdatingId(renewal.tenant_id);
    setError('');
    try {
      const session = await getSession();
      if (!session) {
        setError(t('leaseRenewals.pleaseLogIn'));
        return;
      }
      const data = await apiRequest(
        `${process.env.REACT_APP_BACKEND_URL}/api/tenants/${renewal.tenant_id}/renewal-response`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ response: response || null }),
        }
      );
      applyRenewal(renewal.tenant_id, data.renewal);
    } catch (err) {
      setError(err.message || t('leaseRenewals.updateFailed'));
    } finally {
      setUpdatingId(null);
    }
  };

  // One line telling the landlord where the renewal stands and what's next.
  const followUpText = (r) => {
    const f = r.follow_up;
    if (!f) return null;
    if (f.stage === 'waiting') return { tone: '', text: t('leaseRenewals.followWaiting', { date: formatDate(f.answer_by, locale) }) };
    if (f.stage === 'deemed_accepted') return { tone: 'good', text: t('leaseRenewals.followDeemed') };
    if (f.stage === 'accepted') {
      return {
        tone: 'good',
        text: r.renewal_new_rent && r.renewal_effective_date
          ? t('leaseRenewals.followAccepted', { rent: formatMoney(r.renewal_new_rent, locale), date: formatDate(r.renewal_effective_date, locale) })
          : t('leaseRenewals.followAcceptedNoRent'),
      };
    }
    if (f.stage === 'refused') return { tone: 'warn', text: t('leaseRenewals.followRefused', { date: formatDate(f.tal_deadline, locale) }) };
    if (f.stage === 'leaving') return { tone: '', text: t('leaseRenewals.followLeaving') };
    return null;
  };

  const downloadPdf = async (renewal) => {
    setError('');
    try {
      const session = await getSession();
      if (!session) {
        setError(t('leaseRenewals.pleaseLogIn'));
        return;
      }
      await downloadFile(`${process.env.REACT_APP_BACKEND_URL}/api/tenants/${renewal.tenant_id}/renewal-notice/pdf`, session.access_token);
    } catch (err) {
      setError(err.message || t('leaseRenewals.updateFailed'));
    }
  };

  const formatDateTime = (value) => (value
    ? new Date(value).toLocaleString(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '');

  const visible = filter === 'attention'
    ? renewals.filter((r) => !r.renewal_notice_sent_at && (r.status === 'in_window' || r.status === 'window_passed'))
    : renewals;

  if (loading) {
    return (
      <AppShell active="renewals">
        <div className="pd-page-header">
          <h1>{t('leaseRenewals.title')}</h1>
        </div>
        <p className="pd-empty">{t('leaseRenewals.loading')}</p>
      </AppShell>
    );
  }

  return (
    <AppShell active="renewals">
      <div className="pd-page-header">
        <h1>{t('leaseRenewals.title')}</h1>
      </div>

      {error && <div className="pd-alert-danger">{error}</div>}
      {noticeFor && (
        <RenewalNotice
          renewal={noticeFor}
          onClose={() => setNoticeFor(null)}
          onSaved={applyRenewal}
        />
      )}

      <div className="pd-card" style={{ marginBottom: 20 }}>
        <div className="pd-range-presets">
          <button
            className={`pd-btn ${filter === 'attention' ? 'pd-btn-primary' : 'pd-btn-secondary'}`}
            onClick={() => setFilter('attention')}
          >
            {t('leaseRenewals.filterNeedsAttention')}
          </button>
          <button
            className={`pd-btn ${filter === 'all' ? 'pd-btn-primary' : 'pd-btn-secondary'}`}
            onClick={() => setFilter('all')}
          >
            {t('leaseRenewals.filterAllLeases')}
          </button>
          <span className="pd-info-tip">
            <span className="pd-info-icon">i</span>
            <span className="pd-info-bubble">
              {t('leaseRenewals.noticeWindowTip')}
            </span>
          </span>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="pd-empty">
          {renewals.length === 0
            ? t('leaseRenewals.emptyNoneOnFile')
            : t('leaseRenewals.emptyNothingNeedsAttention')}
        </p>
      ) : (
        <div className="pd-table-wrap">
          <table className="pd-table">
            <thead>
              <tr>
                <th>{t('leaseRenewals.columnProperty')}</th>
                <th>{t('leaseRenewals.columnTenant')}</th>
                <th>{t('leaseRenewals.columnLeaseEnds')}</th>
                <th>{t('leaseRenewals.columnNoticeWindow')}</th>
                <th>{t('leaseRenewals.columnStatus')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const meta = STATUS_META[r.status] || STATUS_META.upcoming;
                return (
                  <tr key={r.tenant_id}>
                    <td>{r.property_address || '—'}</td>
                    <td>{r.tenant_name}{r.unit_label ? ` — ${formatUnitLabel(r.unit_label, t('properties.unitLabel'))}` : ''}</td>
                    <td>
                      {r.is_month_to_month ? (
                        <>
                          {t('leaseRenewals.monthToMonth')}
                          {r.planned_rent_change_date && (
                            <div className="pd-prow-city" style={{ marginTop: 2 }}>
                              {t('leaseRenewals.plannedChangeOn', { date: formatDate(r.planned_rent_change_date, locale) })}
                            </div>
                          )}
                        </>
                      ) : (
                        formatDate(r.lease_end_date, locale)
                      )}
                    </td>
                    <td>
                      {formatDate(r.window_start, locale)} – {formatDate(r.window_end, locale)}
                      <div className="pd-prow-city" style={{ marginTop: 2 }}>{r.bracket}</div>
                    </td>
                    <td><span className={`pd-badge ${meta.badge}`}>{t(meta.labelKey)}</span></td>
                    <td>
                      {r.renewal_notice_sent_at ? (
                        <div className="pd-renewal-actions">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span className="pd-badge good">{t('leaseRenewals.sentOn', { date: formatDate(r.renewal_notice_sent_at, locale) })}</span>
                            <button
                              className="pd-link-btn"
                              disabled={updatingId === r.tenant_id}
                              onClick={() => undoSent(r)}
                            >
                              {t('leaseRenewals.undo')}
                            </button>
                          </div>
                          {r.has_notice && (
                            <button type="button" className="pd-link-btn" onClick={() => downloadPdf(r)}>
                              {r.renewal_response_source === 'tenant' ? t('leaseRenewals.downloadSignedPdf') : t('leaseRenewals.downloadPdf')}
                            </button>
                          )}
                          {r.renewal_response_source === 'tenant' && (
                            <span className="pd-badge good">
                              ✍ {t('leaseRenewals.signedOnline', { date: formatDateTime(r.renewal_tenant_signed_at) })}
                            </span>
                          )}
                          <label className="pd-visually-hidden" htmlFor={`renewal-response-${r.tenant_id}`}>{t('leaseRenewals.tenantAnswer')}</label>
                          <select
                            id={`renewal-response-${r.tenant_id}`}
                            className="pd-select pd-renewal-response"
                            value={r.renewal_response || ''}
                            disabled={updatingId === r.tenant_id}
                            onChange={(e) => {
                              if (r.renewal_response_source === 'tenant' && !window.confirm(t('leaseRenewals.resetSignedConfirm'))) return;
                              setResponse(r, e.target.value);
                            }}
                          >
                            <option value="">{t('leaseRenewals.answerWaiting')}</option>
                            {['accepted', 'refused', 'leaving'].map((v) => (
                              <option
                                key={v}
                                value={v}
                                disabled={r.renewal_response_source === 'tenant' && v !== r.renewal_response}
                              >
                                {t(`leaseRenewals.answer${v.charAt(0).toUpperCase()}${v.slice(1)}`)}
                              </option>
                            ))}
                          </select>
                          {followUpText(r) && (
                            <p className={`pd-renewal-follow ${followUpText(r).tone}`}>{followUpText(r).text}</p>
                          )}
                        </div>
                      ) : (
                        <div className="pd-renewal-actions">
                          <button
                            className="pd-btn pd-btn-primary"
                            disabled={updatingId === r.tenant_id || r.status === 'lease_ended' || r.status === 'month_to_month_no_date'}
                            title={r.status === 'month_to_month_no_date' ? t('leaseRenewals.setDateFirst') : ''}
                            onClick={() => setNoticeFor(r)}
                          >
                            {t('leaseRenewals.prepareNotice')}
                          </button>
                          <button
                            className="pd-link-btn"
                            disabled={updatingId === r.tenant_id}
                            onClick={() => markSent(r)}
                          >
                            {updatingId === r.tenant_id ? t('leaseRenewals.saving') : t('leaseRenewals.alreadySent')}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
