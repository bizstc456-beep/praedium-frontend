import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PublicFrame from '../components/PublicFrame';
import StatementView from '../components/StatementView';
import { api, download, money, todayStr, isFr } from '../utils/backend';
import DatePicker from '../components/DatePicker';

// Read-only page an owner opens from their private link.
export default function OwnerPortalPage() {
  const { token } = useParams();
  const { t, i18n } = useTranslation();
  const lang = isFr(i18n.language) ? 'fr' : 'en';
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [langSet, setLangSet] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const d = await api(`/api/public/owner/${encodeURIComponent(token)}?month=${month}`, { auth: 'none' });
        setData(d);
        setError('');
        let chosen = null;
        try { chosen = localStorage.getItem('pd-language'); } catch { /* private mode */ }
        if (!langSet && d.owner.preferred_language && !chosen) i18n.changeLanguage(d.owner.preferred_language);
        setLangSet(true);
      } catch (err) {
        setError(err.message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, month]);

  const footer = <span>{t('ownerPortal.footer')}</span>;
  if (error && !data) {
    return <PublicFrame footer={footer}><div className="pd-card pd-pub-missing"><h1>{t('ownerPortal.invalidTitle')}</h1><p>{error}</p></div></PublicFrame>;
  }
  if (!data) return <PublicFrame footer={footer}><p className="pd-empty">{t('ownerPortal.loading')}</p></PublicFrame>;

  const max = Math.max(1, ...data.ytd.months.map((m) => Math.max(m.rent, m.expenses + m.fee)));
  const monthName = (key) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA', { month: 'short' });

  return (
    <PublicFrame footer={footer}>
      <div className="pd-owner-portal">
        <div className="pd-page-header-row">
          <div className="pd-page-header">
            <h1>{t('ownerPortal.title', { name: data.owner.company || data.owner.name })}</h1>
            <p>{data.manager ? t('ownerPortal.managedBy', { name: data.manager }) : ''}</p>
          </div>
          <div className="pd-form-actions">
            <DatePicker mode="month" className="pd-month" value={month} onChange={(m) => setMonth(m || month)} ariaLabel={t('ownerPortal.month')} clearable={false} />
            <button type="button" className="pd-btn pd-btn-secondary" onClick={() => download(`/api/public/owner/${encodeURIComponent(token)}/pdf?month=${month}&lang=${lang}`, { auth: 'none', fallbackName: 'statement.pdf' }).catch((e) => setError(e.message))}>{t('ownerPortal.pdf')}</button>
          </div>
        </div>
        {error && <div className="pd-alert">{error}</div>}

        <section className="pd-card pd-ytd">
          <div className="pd-ytd-head">
            <h2 className="pd-section-title">{t('ownerPortal.ytd', { year: data.ytd.year })}</h2>
            <div className="pd-ytd-totals">
              <span>{t('owners.rent')} <strong>{money(data.ytd.totals.rent, lang)}</strong></span>
              <span>{t('owners.net')} <strong>{money(data.ytd.totals.net, lang)}</strong></span>
            </div>
          </div>
          <div className="pd-ytd-chart" role="img" aria-label={t('ownerPortal.chartLabel')}>
            {data.ytd.months.map((m) => (
              <button key={m.month} type="button" className={`pd-ytd-col${m.month === month ? ' is-on' : ''}`} onClick={() => setMonth(m.month)} title={`${monthName(m.month)} · ${t('owners.rent')} ${money(m.rent, lang)} · ${t('owners.net')} ${money(m.net, lang)}`}>
                <span className="pd-ytd-bars">
                  <span className="pd-ytd-bar rent" style={{ height: `${(m.rent / max) * 100}%` }} />
                  <span className="pd-ytd-bar cost" style={{ height: `${((m.expenses + m.fee) / max) * 100}%` }} />
                </span>
                <span className="pd-ytd-label">{monthName(m.month)}</span>
              </button>
            ))}
          </div>
          <div className="pd-ytd-legend"><span><i className="rent" />{t('owners.rent')}</span><span><i className="cost" />{t('ownerPortal.costs')}</span></div>
        </section>

        <StatementView statement={data.statement} lang={lang} />
      </div>
    </PublicFrame>
  );
}
