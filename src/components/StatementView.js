import React from 'react';
import { useTranslation } from 'react-i18next';
import { money, longDate } from '../utils/backend';

// One owner statement (used by the Owners page and the owner portal).
export default function StatementView({ statement, lang }) {
  const { t } = useTranslation();
  const st = statement;
  const m = (c) => money(c, lang);
  const d = (s) => longDate(s, lang, { month: 'short', day: 'numeric' });
  return (
    <div className="pd-stmt">
      <div className="pd-statgrid pd-stmt-grid">
        <div className="pd-statcard"><div className="k">{t('owners.rent')}</div><div className="v">{m(st.totals.rent)}</div></div>
        <div className="pd-statcard"><div className="k">{t('owners.expenses')}</div><div className="v">{m(st.totals.expenses)}</div></div>
        {st.fee_pct > 0 && <div className="pd-statcard"><div className="k">{t('owners.fee', { pct: st.fee_pct })}</div><div className="v">{m(st.totals.fee)}</div></div>}
        <div className="pd-statcard pd-stmt-net"><div className="k">{t('owners.net')}</div><div className="v">{m(st.totals.net)}</div></div>
        {st.payouts.length > 0 && <div className="pd-statcard"><div className="k">{t('owners.balance')}</div><div className="v">{m(st.balance)}</div></div>}
      </div>
      {st.properties.map((p) => (
        <section key={p.id} className="pd-stmt-prop">
          <div className="pd-stmt-prop-head"><h3>{p.address}</h3><strong>{t('owners.netShort')} {m(p.net)}</strong></div>
          {p.payments.length === 0 && p.expenses.length === 0 ? (
            <p className="pd-empty">{t('owners.noActivity')}</p>
          ) : (
            <div className="pd-table-wrap">
              <table className="pd-table pd-stmt-table">
                <tbody>
                  {p.payments.map((x, i) => (
                    <tr key={`p${i}`}><td>{d(x.date)}</td><td>{t('owners.rentFrom', { name: x.tenant })}{x.unit ? ` · ${x.unit}` : ''}</td><td className="pd-num pd-good-text">{m(x.amount)}</td></tr>
                  ))}
                  {p.expenses.map((x, i) => (
                    <tr key={`e${i}`}><td>{d(x.date)}</td><td>{t(`owners.cat_${x.category}`, x.category)}{x.notes ? ` — ${x.notes}` : ''}</td><td className="pd-num">– {m(x.amount)}</td></tr>
                  ))}
                  {p.fee > 0 && <tr><td /><td>{t('owners.fee', { pct: st.fee_pct })}</td><td className="pd-num">– {m(p.fee)}</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      {st.payouts.length > 0 && (
        <section className="pd-stmt-prop">
          <div className="pd-stmt-prop-head"><h3>{t('owners.payouts')}</h3><strong>{m(st.paid_out)}</strong></div>
          <div className="pd-table-wrap">
            <table className="pd-table pd-stmt-table">
              <tbody>
                {st.payouts.map((x, i) => <tr key={i}><td>{d(x.date)}</td><td>{[x.method, x.note].filter(Boolean).join(' · ') || '—'}</td><td className="pd-num">{m(x.amount)}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
