import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import AppShell from '../components/AppShell';
import CountUp from '../components/CountUp';
import { apiRequest } from '../utils/api';
import AdminPartners from '../components/AdminPartners';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function shortDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Shared money formatter for every dollar stat on this page -- expects a
// plain dollar amount (not cents).
function formatCurrency(amount) {
  const n = amount || 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const parts = abs.toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${parts[0]},${parts[1]}$`;
}

// Turns a list of weekly signup counts into an SVG sparkline (area fill +
// line + a dot on the latest point), scaled to a fixed 300x64 viewBox.
function buildSparkline(counts) {
  if (!counts || counts.length === 0) return null;
  const max = Math.max(...counts, 1);
  const min = Math.min(...counts, 0);
  const w = 300;
  const h = 64;
  const padTop = 8;
  const padBottom = 8;
  const usableH = h - padTop - padBottom;
  const stepX = counts.length > 1 ? w / (counts.length - 1) : 0;

  const points = counts.map((c, i) => {
    const x = i * stepX;
    const ratio = max === min ? 0.5 : (c - min) / (max - min);
    const y = padTop + (1 - ratio) * usableH;
    return [x, y];
  });

  const linePath = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${w.toFixed(1)},${h} L0,${h} Z`;

  return { linePath, areaPath, last: points[points.length - 1] };
}

export default function AdminDashboardPage() {
  const { t } = useTranslation();
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalProperties: 0,
    totalTenants: 0,
    totalRevenue: 0,
    paymentsThisMonth: 0,
    maintenanceOpen: 0,
    propertiesThisWeek: 0,
  });
  const [subscription, setSubscription] = useState({
    mrr: 0,
    arr: 0,
    atRiskRevenue: 0,
    arpu: 0,
    activeSubscriberCount: 0,
    statusCounts: { none: 0, trialing: 0, active: 0, past_due: 0, canceled: 0 },
    tierBreakdown: {},
  });
  const [users, setUsers] = useState([]);
  const [signupsByWeek, setSignupsByWeek] = useState([]);
  const [needsAttention, setNeedsAttention] = useState([]);
  const [acquisition, setAcquisition] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);

  const REASON_LABEL = {
    no_properties: t('adminDashboard.reasonNoProperties'),
    payment_failed: t('adminDashboard.reasonPaymentFailed'),
    canceled: t('adminDashboard.reasonCanceled'),
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    loadAdminData();
  }, []);

  const loadAdminData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setAccessDenied(true);
        return;
      }

      // Admin stats are fetched through the backend, which uses the service-role
      // key server-side and checks the caller's email against an admin allowlist.
      // This can never be done safely with a direct client-side Supabase call.
      let data;
      try {
        data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/admin/stats`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          setAccessDenied(true);
          return;
        }
        throw err;
      }

      setStats(data.stats);
      if (data.subscription) setSubscription(data.subscription);
      setUsers(data.users || []);
      setSignupsByWeek(data.signupsByWeek || []);
      setNeedsAttention(data.needsAttention || []);
      setAcquisition(data.acquisition || null);
    } catch (error) {
      console.error('Error loading admin data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <AppShell active="admin">
        <div className="pd-state"><p>{t('adminDashboard.loadingMessage')}</p></div>
      </AppShell>
    );
  }

  if (accessDenied) {
    return (
      <AppShell active="admin">
        <div className="pd-state"><p>{t('adminDashboard.accessDenied')}</p></div>
      </AppShell>
    );
  }

  const spark = buildSparkline(signupsByWeek.map((w) => w.count));
  const signupsTotal = signupsByWeek.reduce((sum, w) => sum + w.count, 0);

  return (
    <AppShell active="admin" wide>
      <div className="pd-page-header">
        <h1>{t('adminDashboard.pageTitle')}</h1>
        <p>{t('adminDashboard.pageSubtitle')}</p>
      </div>

      <div className="pd-statgrid">
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '0ms' }}>
          <div className="k">{t('adminDashboard.statTotalUsers')}</div>
          <div className="v"><CountUp value={stats.totalUsers} /></div>
        </div>
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '50ms' }}>
          <div className="k">{t('adminDashboard.statProperties')}</div>
          <div className="v"><CountUp value={stats.totalProperties} /></div>
        </div>
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '100ms' }}>
          <div className="k">{t('adminDashboard.statTenants')}</div>
          <div className="v"><CountUp value={stats.totalTenants} /></div>
        </div>
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '150ms' }}>
          <div className="k">{t('adminDashboard.statRentPaymentsProcessed')}</div>
          <div className="v">
            <CountUp value={(stats.totalRevenue || 0) / 100} format={formatCurrency} />
          </div>
        </div>
      </div>

      <h2 className="pd-section-title">{t('adminDashboard.subscriptionRevenueTitle')}</h2>
      <div className="pd-statgrid">
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '0ms' }}>
          <div className="k">{t('adminDashboard.statMrr')}</div>
          <div className="v"><CountUp value={subscription.mrr} format={formatCurrency} /></div>
        </div>
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '50ms' }}>
          <div className="k">{t('adminDashboard.statArr')}</div>
          <div className="v"><CountUp value={subscription.arr} format={formatCurrency} /></div>
        </div>
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '100ms' }}>
          <div className="k">{t('adminDashboard.statAtRiskRevenue')}</div>
          <div className="v"><CountUp value={subscription.atRiskRevenue} format={formatCurrency} /></div>
        </div>
        <div className="pd-statcard pd-anim-in" style={{ animationDelay: '150ms' }}>
          <div className="k">{t('adminDashboard.statRevenuePerSubscriber')}</div>
          <div className="v"><CountUp value={subscription.arpu} format={formatCurrency} /></div>
        </div>
      </div>

      <div className="pd-subs-overview pd-anim-in" style={{ animationDelay: '0ms' }}>
        <span className="pd-badge good">{t('adminDashboard.badgeActive')} {subscription.statusCounts.active}</span>
        <span className="pd-badge warn">{t('adminDashboard.badgeTrialing')} {subscription.statusCounts.trialing}</span>
        <span className="pd-badge danger">{t('adminDashboard.badgePastDue')} {subscription.statusCounts.past_due}</span>
        <span className="pd-badge muted">{t('adminDashboard.badgeCanceled')} {subscription.statusCounts.canceled}</span>
        <span className="pd-badge neutral">{t('adminDashboard.badgeNeverSubscribed')} {subscription.statusCounts.none}</span>
      </div>

      <h2 className="pd-section-title">{t('adminDashboard.subscribersByPlanTitle')}</h2>
      <div className="pd-tier-grid">
        {Object.entries(subscription.tierBreakdown).map(([key, tier]) => {
          const tierTotal = (tier.trialing || 0) + (tier.active || 0) + (tier.past_due || 0);
          const maxTotal = Math.max(
            1,
            ...Object.values(subscription.tierBreakdown).map(
              (t) => (t.trialing || 0) + (t.active || 0) + (t.past_due || 0)
            )
          );
          return (
            <div className="pd-tier-card" key={key}>
              <div className="pd-tier-card-head">
                <span className="pd-tier-card-label">{tier.label}</span>
                <span className="pd-tier-card-total">{tierTotal}</span>
              </div>
              <div className="pd-tier-bar-track">
                <div className="pd-tier-bar-fill" style={{ width: `${(tierTotal / maxTotal) * 100}%` }} />
              </div>
              <div className="pd-tier-card-detail">
                <span>{tier.active || 0} {t('adminDashboard.tierActive')}</span>
                <span>{tier.trialing || 0} {t('adminDashboard.tierTrialing')}</span>
                <span>{tier.past_due || 0} {t('adminDashboard.tierPastDue')}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pd-dash-grid">
        <div className="pd-dash-main">
          <h2 className="pd-section-title">{t('adminDashboard.registeredUsersTitle')}</h2>
          <div className="pd-table-wrap">
            <table className="pd-table">
              <thead>
                <tr>
                  <th>{t('adminDashboard.columnEmail')}</th>
                  <th>{t('adminDashboard.columnCreated')}</th>
                  <th>{t('adminDashboard.columnStatus')}</th>
                  <th>{t('adminDashboard.columnSource')}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.email}</td>
                    <td>{new Date(user.created_at).toLocaleDateString()}</td>
                    <td>
                      <span className={`pd-badge ${user.confirmed_at ? 'good' : 'warn'}`}>
                        {user.confirmed_at ? t('adminDashboard.userActive') : t('adminDashboard.userPending')}
                      </span>
                    </td>
                    <td>
                      {user.source && user.source.heard_about ? t(`register.heardAbout_${user.source.heard_about}`) : '—'}
                      {user.source && user.source.heard_about_detail ? <span style={{ color: 'var(--pd-ink2)' }}> · {user.source.heard_about_detail}</span> : null}
                      {user.source && user.source.campaign ? <div style={{ fontSize: 12, color: 'var(--pd-ink2)' }}>{user.source.campaign}</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminPartners />
        </div>

        <div className="pd-rail">
          <div className="pd-rail-card pd-anim-in" style={{ animationDelay: '0ms' }}>
            <div className="pd-rail-card-title">{t('adminDashboard.signupsTitle')}</div>
            <div className="pd-signups-delta">
              <b>+{signupsTotal}</b>
              <span>{t('adminDashboard.signupsLast8Weeks')}</span>
            </div>
            {spark && (
              <svg viewBox="0 0 300 64" width="100%" height="64" style={{ display: 'block' }}>
                <defs>
                  <linearGradient id="pd-sparkfill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#d9a441" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#d9a441" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={spark.areaPath} fill="url(#pd-sparkfill)" />
                <path
                  d={spark.linePath}
                  fill="none"
                  stroke="#9c6b1d"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx={spark.last[0]} cy={spark.last[1]} r="3.5" fill="#9c6b1d" />
              </svg>
            )}
          </div>

          {acquisition && (
            <div className="pd-rail-card pd-anim-in" style={{ animationDelay: '35ms' }}>
              <div className="pd-rail-card-title">{t('adminDashboard.sourcesTitle')}</div>
              {acquisition.bySource.length === 0 ? (
                <p className="pd-rail-empty">{t('adminDashboard.sourcesEmpty')}</p>
              ) : (
                <div className="pd-rail-mini-list">
                  {acquisition.bySource.map((row) => (
                    <div className="pd-activity-stat-row" key={row.source}>
                      <span>{row.source === 'unknown' ? t('adminDashboard.source_unknown') : t(`register.heardAbout_${row.source}`)}</span>
                      <span>{row.signups} · {t('adminDashboard.sourcesPaying', { count: row.paying })}</span>
                    </div>
                  ))}
                </div>
              )}
              {acquisition.byCampaign.length > 0 && (
                <>
                  <div className="pd-rail-card-title" style={{ marginTop: 14 }}>{t('adminDashboard.campaignsTitle')}</div>
                  <div className="pd-rail-mini-list">
                    {acquisition.byCampaign.map((row) => (
                      <div className="pd-activity-stat-row" key={row.campaign}>
                        <span>{row.campaign}</span>
                        <span>{row.signups} · {t('adminDashboard.sourcesPaying', { count: row.paying })}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="pd-rail-card pd-anim-in" style={{ animationDelay: '70ms' }}>
            <div className="pd-rail-card-title">{t('adminDashboard.needsAttentionTitle')}</div>
            {needsAttention.length === 0 ? (
              <p className="pd-rail-empty">{t('adminDashboard.needsAttentionEmpty')}</p>
            ) : (
              <div className="pd-activity-list">
                {needsAttention.map((n, i) => {
                  const daysAgo = n.since
                    ? Math.max(0, Math.floor((Date.now() - new Date(n.since)) / MS_PER_DAY))
                    : null;
                  const detail = n.reason === 'payment_failed'
                    ? t('adminDashboard.detailPastDueSince', { date: shortDate(n.since) })
                    : n.reason === 'canceled'
                      ? t('adminDashboard.detailCanceled')
                      : t('adminDashboard.detailSignedUp', { count: daysAgo });
                  const badgeClass = n.reason === 'payment_failed' ? 'danger' : n.reason === 'canceled' ? 'muted' : 'warn';
                  return (
                    <div className="pd-attention-row" key={`${n.email}-${i}`}>
                      <div className="pd-attention-head">
                        <span className="pd-attention-email">{n.email}</span>
                        <span className={`pd-badge ${badgeClass}`}>
                          {REASON_LABEL[n.reason] || n.reason}
                        </span>
                      </div>
                      <div className="pd-attention-reason">{detail}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pd-rail-card pd-anim-in" style={{ animationDelay: '140ms' }}>
            <div className="pd-rail-card-title">{t('adminDashboard.platformActivityTitle')}</div>
            <div className="pd-rail-mini-list">
              <div className="pd-activity-stat-row">
                <span>{t('adminDashboard.paymentsProcessedLabel')}</span>
                <span>{t('adminDashboard.paymentsProcessedValue', { count: stats.paymentsThisMonth })}</span>
              </div>
              <div className="pd-activity-stat-row">
                <span>{t('adminDashboard.maintenanceOpenLabel')}</span>
                <span>{t('adminDashboard.maintenanceOpenValue', { count: stats.maintenanceOpen })}</span>
              </div>
              <div className="pd-activity-stat-row">
                <span>{t('adminDashboard.propertiesAddedLabel')}</span>
                <span>{t('adminDashboard.propertiesAddedValue', { count: stats.propertiesThisWeek })}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
