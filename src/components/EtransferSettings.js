import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import SettingsRow from './SettingsRow';

// Settings row: what tenants see under "How to pay your rent" in their
// portal. Both fields are optional: by default tenants see the account
// email and the landlord's name.
export default function EtransferSettings() {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [payTo, setPayTo] = useState({ etransfer_email: '', cheque_payable_to: '' });
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  const call = async (body) => {
    const { data: { session } } = await supabase.auth.getSession();
    return apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/etransfer/settings`, {
      method: body ? 'PUT' : 'GET',
      headers: { Authorization: `Bearer ${session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  };

  useEffect(() => {
    (async () => {
      try {
        const d = await call();
        setData(d);
        setPayTo({ etransfer_email: d.etransfer_email || '', cheque_payable_to: d.cheque_payable_to || '' });
      } catch (err) {
        setError(err.message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setError('');
    setSaved('');
    setBusy(true);
    try {
      await call(payTo);
      setSaved(t('etransfer.payToSaved'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsRow id="etransfer" title={t('etransfer.rentPaymentsTitle')} description={t('etransfer.rentPaymentsIntro')}>
      {!data && !error && <p className="pd-set-muted">{t('settings.loading')}</p>}
      {data && (
        <>
          <div className="pd-field">
            <label htmlFor="etr-email">{t('etransfer.etransferEmail')}</label>
            <input id="etr-email" className="pd-input" type="email" value={payTo.etransfer_email}
              placeholder={data.account_email} onChange={(e) => { setPayTo({ ...payTo, etransfer_email: e.target.value }); setSaved(''); }} />
          </div>
          <div className="pd-field">
            <label htmlFor="etr-cheque">{t('etransfer.chequePayableTo')}</label>
            <input id="etr-cheque" className="pd-input" value={payTo.cheque_payable_to}
              onChange={(e) => { setPayTo({ ...payTo, cheque_payable_to: e.target.value }); setSaved(''); }} />
          </div>
          <div className="pd-set-actions">
            <button type="button" className="pd-btn pd-btn-secondary" disabled={busy} onClick={save}>
              {busy ? t('settings.saving') : t('settings.saveButton')}
            </button>
            {saved && <span className="pd-set-ok">{saved}</span>}
          </div>
        </>
      )}
      {error && <div className="pd-alert" style={{ marginTop: 10 }}>{error}</div>}
    </SettingsRow>
  );
}
