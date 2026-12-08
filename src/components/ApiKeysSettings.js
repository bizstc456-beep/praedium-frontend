import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SettingsRow from './SettingsRow';
import { api, longDate, BACKEND } from '../utils/backend';

// Settings: personal read-only API keys (Zapier, Make, Google Sheets, a
// developer's own tools).
export default function ApiKeysSettings() {
  const { t, i18n } = useTranslation();
  const [keys, setKeys] = useState(null);
  const [secret, setSecret] = useState('');
  const [name, setName] = useState('');
  const [showDocs, setShowDocs] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const d = await api('/api/api-keys');
      setKeys(d.keys || []);
    } catch (err) {
      setError(err.message);
      setKeys([]);
    }
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    setError('');
    try {
      const d = await api('/api/api-keys', { method: 'POST', body: { name } });
      setSecret(d.secret);
      setName('');
      await load();
    } catch (err) {
      setError(err.message);
    }
  };
  const revoke = async (k) => {
    if (!window.confirm(t('apiKeys.revokeConfirm', { name: k.name }))) return;
    try {
      await api(`/api/api-keys/${k.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const base = `${BACKEND}/api/v1`;
  return (
    <SettingsRow title={t('apiKeys.title')} description={t('apiKeys.description')}>
      {error && <div className="pd-alert">{error}</div>}
      {secret && (
        <div className="pd-alert pd-alert-success pd-key-reveal">
          <p>{t('apiKeys.copyNow')}</p>
          <code className="pd-set-code">{secret}</code>
          <div className="pd-set-actions">
            <button type="button" className="pd-btn pd-btn-secondary pd-btn-sm" onClick={() => navigator.clipboard && navigator.clipboard.writeText(secret)}>{t('apiKeys.copy')}</button>
            <button type="button" className="pd-link-btn" onClick={() => setSecret('')}>{t('apiKeys.done')}</button>
          </div>
        </div>
      )}
      {keys && keys.length > 0 && (
        <ul className="pd-team-list">
          {keys.map((k) => (
            <li key={k.id}>
              <div className="pd-team-who">
                <strong>{k.name}</strong>
                <span className="pd-set-muted"><code>{k.prefix}…</code> · {k.last_used_at ? t('apiKeys.lastUsed', { date: longDate(String(k.last_used_at).slice(0, 10), i18n.language, { month: 'short', day: 'numeric' }) }) : t('apiKeys.neverUsed')}</span>
              </div>
              <button type="button" className="pd-link-btn pd-danger-link" onClick={() => revoke(k)}>{t('apiKeys.revoke')}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="pd-set-actions">
        <label className="pd-visually-hidden" htmlFor="api-key-name">{t('apiKeys.name')}</label>
        <input id="api-key-name" className="pd-input pd-input-sm" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('apiKeys.namePlaceholder')} maxLength={60} />
        <button type="button" className="pd-btn pd-btn-secondary" onClick={create}>{t('apiKeys.create')}</button>
        <button type="button" className="pd-link-btn" onClick={() => setShowDocs((v) => !v)} aria-expanded={showDocs}>{showDocs ? t('apiKeys.hideDocs') : t('apiKeys.showDocs')}</button>
      </div>
      {showDocs && (
        <div className="pd-api-docs">
          <p>{t('apiKeys.docsIntro')}</p>
          <pre>{`curl ${base}/payments?from=2026-01-01&to=2026-12-31 \\
  -H "Authorization: Bearer pdm_…"`}</pre>
          <table className="pd-table">
            <tbody>
              <tr><td><code>GET /properties</code></td><td>{t('apiKeys.epProperties')}</td></tr>
              <tr><td><code>GET /tenants</code></td><td>{t('apiKeys.epTenants')}</td></tr>
              <tr><td><code>GET /payments</code></td><td>{t('apiKeys.epPayments')}</td></tr>
              <tr><td><code>GET /expenses</code></td><td>{t('apiKeys.epExpenses')}</td></tr>
              <tr><td><code>GET /transactions</code></td><td>{t('apiKeys.epTransactions')}</td></tr>
            </tbody>
          </table>
          <p className="pd-field-hint">{t('apiKeys.docsNotes')}</p>
        </div>
      )}
    </SettingsRow>
  );
}
