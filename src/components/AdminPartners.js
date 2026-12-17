import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../utils/backend';

// Admin: affiliate partners. Each partner gets a link (praedium.pro/?partner=CODE)
// and a private stats page; they earn a one-time bounty when a landlord they
// sent pays their first month (lib/partners.js on the server).
const SITE = 'https://praedium.pro';
const money = (cents) => `$${((cents || 0) / 100).toFixed(2).replace(/\.00$/, '')}`;

export default function AdminPartners() {
  const { t } = useTranslation();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', code: '' });
  const [busy, setBusy] = useState(null);
  const [copied, setCopied] = useState('');
  const [sent, setSent] = useState('');
  // Partner whose "Send links" button was clicked: we then ask which language.
  const [choosing, setChoosing] = useState('');

  // Emails the partner their share link and private stats link.
  const sendLinks = async (p, lang) => {
    setBusy(p.id + 'send');
    setChoosing('');
    setError('');
    try {
      await api(`/api/admin/partners/${p.id}/send-links`, { method: 'POST', body: { lang } });
      setSent(p.id);
      setTimeout(() => setSent(''), 4000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const load = async () => {
    try {
      const d = await api('/api/admin/partners');
      setList(d.partners || []);
      setError('');
    } catch (e) {
      setError(e.message || t('adminPartners.loadError'));
      setList([]);
    }
  };
  useEffect(() => { load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setBusy('create');
    try {
      await api('/api/admin/partners', { method: 'POST', body: form });
      setForm({ name: '', email: '', code: '' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const act = async (id, path, body) => {
    setBusy(id + path);
    try {
      await api(`/api/admin/partners/${id}/${path}`, { method: 'POST', body: body || {} });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const copy = async (key, text) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(''), 2000); } catch { /* ignore */ }
  };

  return (
    <section className="pd-admin-partners">
      <h2 className="pd-section-title">{t('adminPartners.title')}</h2>
      <p className="pd-field-hint">{t('adminPartners.intro')}</p>
      {error && <div className="pd-alert-danger">{error}</div>}

      <form className="pd-admin-partner-form" onSubmit={create}>
        <div className="pd-field"><label htmlFor="pt-name">{t('adminPartners.name')}</label><input id="pt-name" className="pd-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
        <div className="pd-field"><label htmlFor="pt-email">{t('adminPartners.email')}</label><input id="pt-email" type="email" className="pd-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="pd-field"><label htmlFor="pt-code">{t('adminPartners.code')}</label><input id="pt-code" className="pd-input" value={form.code} placeholder={t('adminPartners.codePlaceholder')} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></div>
        <button type="submit" className="pd-btn pd-btn-primary" disabled={busy === 'create' || !form.name.trim()}>{t('adminPartners.add')}</button>
      </form>

      {list === null ? (
        <p className="pd-field-hint">{t('adminPartners.loading')}</p>
      ) : list.length === 0 ? (
        <p className="pd-field-hint">{t('adminPartners.empty')}</p>
      ) : (
        <div className="pd-table-wrap">
          <table className="pd-table">
            <thead>
              <tr>
                <th>{t('adminPartners.colPartner')}</th>
                <th>{t('adminPartners.colSignups')}</th>
                <th>{t('adminPartners.colPaying')}</th>
                <th>{t('adminPartners.colOwed')}</th>
                <th>{t('adminPartners.colPaid')}</th>
                <th>{t('adminPartners.colLinks')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const partnerLink = `${SITE}/?partner=${p.code}`;
                const statsLink = `${window.location.origin}/partner/${p.stats_token}`;
                return (
                  <tr key={p.id} className={p.active ? '' : 'pd-row-muted'}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--pd-ink2)' }}>{p.code}{p.email ? ` · ${p.email}` : ''}{p.active ? '' : ` · ${t('adminPartners.paused')}`}</div>
                    </td>
                    <td>{p.signups}{p.trialing ? <span style={{ color: 'var(--pd-ink2)' }}> ({t('adminPartners.inTrial', { count: p.trialing })})</span> : null}</td>
                    <td>{p.paying}</td>
                    <td>{money(p.owed_cents)}</td>
                    <td>{money(p.paid_cents)}</td>
                    <td>
                      <div className="pd-admin-partner-links">
                        {choosing === p.id ? (
                          <div className="pd-admin-send-choice" role="group" aria-label={t('adminPartners.chooseLanguage')}>
                            <span>{t('adminPartners.chooseLanguage')}</span>
                            <button type="button" className="pd-btn pd-btn-primary pd-btn-sm" onClick={() => sendLinks(p, 'fr')}>Français</button>
                            <button type="button" className="pd-btn pd-btn-primary pd-btn-sm" onClick={() => sendLinks(p, 'en')}>English</button>
                            <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => setChoosing('')} aria-label={t('adminPartners.cancel')}>×</button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="pd-btn pd-btn-primary pd-btn-sm"
                            disabled={!p.email || busy !== null}
                            title={p.email ? t('adminPartners.sendLinksTo', { email: p.email }) : t('adminPartners.noEmail')}
                            onClick={() => setChoosing(p.id)}
                          >
                            {busy === p.id + 'send' ? t('adminPartners.sending') : sent === p.id ? t('adminPartners.sent') : t('adminPartners.sendLinks')}
                          </button>
                        )}
                        <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => copy(`l${p.id}`, partnerLink)}>{copied === `l${p.id}` ? t('adminPartners.copied') : t('adminPartners.copyLink')}</button>
                        <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => copy(`s${p.id}`, statsLink)}>{copied === `s${p.id}` ? t('adminPartners.copied') : t('adminPartners.copyStats')}</button>
                      </div>
                    </td>
                    <td>
                      <div className="pd-admin-partner-links">
                        {p.owed_cents > 0 && (
                          <button type="button" className="pd-btn pd-btn-primary pd-btn-sm" disabled={busy !== null} onClick={() => act(p.id, 'mark-paid')}>
                            {t('adminPartners.markPaid', { amount: money(p.owed_cents) })}
                          </button>
                        )}
                        <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" disabled={busy !== null} onClick={() => act(p.id, 'active', { active: !p.active })}>
                          {p.active ? t('adminPartners.pause') : t('adminPartners.resume')}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
