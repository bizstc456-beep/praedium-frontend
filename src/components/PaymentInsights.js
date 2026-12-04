import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import { AI_TIMEOUT_MS } from '../utils/aiUpload';

const LABEL_BADGE = { reliable: 'good', mostly_on_time: 'neutral', often_late: 'warn', insufficient: 'muted' };
const STATUS_CLASS = { on_time: 'good', late: 'warn', unpaid: 'danger' };

// A tenant's rent payment pattern over the last 12 months, computed from
// the payments recorded in Praedium, plus a short AI write-up.
export default function PaymentInsights({ tenant, onClose }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language || 'en').slice(0, 2) === 'fr' ? 'fr' : 'en';
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error(t('properties.pleaseLogIn'));
        const result = await apiRequest(
          `${process.env.REACT_APP_BACKEND_URL}/api/tenants/${tenant.id}/payment-insights?lang=${lang}`,
          { headers: { Authorization: `Bearer ${session.access_token}` }, timeoutMs: AI_TIMEOUT_MS },
        );
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) setError(err.message || t('aiInsights.failed'));
      }
    })();
    return () => { cancelled = true; };
  }, [tenant.id, lang, t]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const stats = data && data.stats;
  const monthName = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' });

  return (
    <div className="pd-modal-backdrop" role="dialog" aria-modal="true" aria-label={t('aiInsights.title')} onClick={onClose}>
      <div className="pd-modal pd-ai-modal" onClick={(e) => e.stopPropagation()}>
        <p className="pd-ai-kicker"><span className="pd-ai-spark" aria-hidden="true">✦</span>{t('aiInsights.kicker')}</p>
        <h2 className="pd-modal-title">{t('aiInsights.title')} · {tenant.name}</h2>

        {error && <div className="pd-alert">{error}</div>}
        {!error && !data && <p className="pd-ai-loading">{t('aiInsights.loading')}</p>}

        {stats && (
          <>
            <span className={`pd-badge ${LABEL_BADGE[stats.label] || 'muted'}`}>{t(`aiInsights.labels.${stats.label}`)}</span>

            {stats.months_considered > 0 && (
              <>
                <dl className="pd-ai-stats">
                  <div><dt>{t('aiInsights.onTime')}</dt><dd>{stats.on_time}<span>/{stats.months_considered}</span></dd></div>
                  <div><dt>{t('aiInsights.late')}</dt><dd>{stats.late}</dd></div>
                  <div><dt>{t('aiInsights.unpaid')}</dt><dd>{stats.unpaid}</dd></div>
                  <div><dt>{t('aiInsights.avgLate')}</dt><dd>{stats.late ? t('aiInsights.days', { count: stats.avg_days_late }) : '—'}</dd></div>
                </dl>

                <p className="pd-ai-subhead">{t('aiInsights.lastMonths')}</p>
                <ol className="pd-ai-months">
                  {stats.recent.map((m) => (
                    <li key={m.due} className={STATUS_CLASS[m.status]}>
                      <span className="pd-ai-month-dot" aria-hidden="true" />
                      <span className="pd-ai-month-name">{monthName(m.due)}</span>
                      <span className="pd-ai-month-status">
                        {m.status === 'late' ? t('aiInsights.daysLate', { count: m.days_late }) : t(`aiInsights.status.${m.status}`)}
                        {m.partial ? ` · ${t('aiInsights.partial')}` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
                {stats.trend !== 'stable' && (
                  <p className="pd-ai-trend">{t(`aiInsights.trend.${stats.trend}`)}</p>
                )}
              </>
            )}

            {data.summary
              ? <p className="pd-ai-summary">{data.summary}</p>
              : stats.label === 'insufficient' && <p className="pd-ai-summary">{t('aiInsights.notEnough')}</p>}

            <p className="pd-ai-disclaimer">{t('aiInsights.disclaimer')}</p>
          </>
        )}

        <div className="pd-modal-actions">
          <button type="button" className="pd-btn pd-btn-secondary" onClick={onClose}>{t('aiInsights.close')}</button>
        </div>
      </div>
    </div>
  );
}
