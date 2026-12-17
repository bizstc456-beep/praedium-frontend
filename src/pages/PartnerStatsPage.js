import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PublicFrame from '../components/PublicFrame';
import { api, isFr } from '../utils/backend';

// A partner's private results page (no login; the link itself is the key).
// Shows counts and dates only, never who signed up.
const SITE = 'https://praedium.pro';

function money(cents, fr) {
  return ((cents || 0) / 100).toLocaleString(fr ? 'fr-CA' : 'en-CA', { style: 'currency', currency: 'CAD' });
}

export default function PartnerStatsPage() {
  const { token } = useParams();
  const { t, i18n } = useTranslation();
  const fr = isFr(i18n.language);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api(`/api/public/partner/${encodeURIComponent(token)}`, { auth: 'none' })
      .then((d) => { if (!cancelled) setData(d.partner); })
      .catch((e) => { if (!cancelled) setError(e.message || t('partnerStats.loadError')); });
    return () => { cancelled = true; };
  }, [token, t]);

  const link = data ? `${SITE}/?partner=${data.code}` : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };
  const date = (v) => (v ? new Date(v).toLocaleDateString(fr ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'short', day: 'numeric' }) : '—');

  return (
    <PublicFrame footer={<span>{t('partnerStats.footer')}</span>}>
      <div className="pd-partner-page">
        {error && <div className="pd-alert-danger">{error}</div>}
        {!data && !error && <div className="pd-state"><p>{t('partnerStats.loading')}</p></div>}
        {data && (
          <>
            <p className="pd-partner-kicker">{t('partnerStats.kicker')}</p>
            <h1>{data.name}</h1>
            {!data.active && <div className="pd-alert">{t('partnerStats.paused')}</div>}

            <div className="pd-partner-tiles">
              <div><span>{t('partnerStats.signups')}</span><b>{data.signups}</b></div>
              <div><span>{t('partnerStats.trialing')}</span><b>{data.trialing}</b></div>
              <div><span>{t('partnerStats.paying')}</span><b>{data.paying}</b></div>
              <div><span>{t('partnerStats.owed')}</span><b>{money(data.owed_cents, fr)}</b></div>
              <div><span>{t('partnerStats.paid')}</span><b>{money(data.paid_cents, fr)}</b></div>
            </div>

            <section className="pd-card pd-partner-link">
              <h2>{t('partnerStats.yourLink')}</h2>
              <div className="pd-partner-link-row">
                <code>{link}</code>
                <button type="button" className="pd-btn pd-btn-primary" onClick={copy}>{copied ? t('partnerStats.copied') : t('partnerStats.copy')}</button>
              </div>
              <p>{t('partnerStats.how', { amount: money(data.bounty_cents, fr) })}</p>
            </section>

            <section className="pd-card">
              <h2>{t('partnerStats.referralsTitle')}</h2>
              {data.referrals.length === 0 ? (
                <p className="pd-field-hint">{t('partnerStats.none')}</p>
              ) : (
                <div className="pd-table-wrap">
                  <table className="pd-table">
                    <thead><tr><th>{t('partnerStats.colSignedUp')}</th><th>{t('partnerStats.colStatus')}</th><th>{t('partnerStats.colBounty')}</th></tr></thead>
                    <tbody>
                      {data.referrals.map((r, i) => (
                        <tr key={i}>
                          <td>{date(r.signed_up_at)}</td>
                          <td>{t(`partnerStats.status_${r.status}`)}</td>
                          <td>
                            {r.status === 'paid' && t('partnerStats.bountyPaid', { amount: money(r.bounty_cents, fr), date: date(r.paid_at) })}
                            {r.status === 'earned' && t('partnerStats.bountyEarned', { amount: money(r.bounty_cents, fr), date: date(r.earned_at) })}
                            {r.status !== 'paid' && r.status !== 'earned' && '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="pd-field-hint">{t('partnerStats.privacy')}</p>
            </section>
          </>
        )}
      </div>
    </PublicFrame>
  );
}
