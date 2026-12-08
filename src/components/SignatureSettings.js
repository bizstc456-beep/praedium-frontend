import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import SignaturePad from './SignaturePad';
import SettingsRow from './SettingsRow';

// Settings rows: the landlord's saved signature (added to lease notices and
// rent receipts) and the contact details printed on notices.
export default function SignatureSettings() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState('');
  const [sigNote, setSigNote] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [error, setError] = useState('');

  const call = async (body) => {
    const { data: { session } } = await supabase.auth.getSession();
    return apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/account`, {
      method: body ? 'PUT' : 'GET',
      headers: { Authorization: `Bearer ${session.access_token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  };

  useEffect(() => {
    (async () => {
      try {
        const data = await call();
        setSaved(data.signature_png || null);
        setAddress(data.mailing_address || '');
        setPhone(data.contact_phone || '');
        setDrawing(!data.signature_png);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveSignature = async (value) => {
    setBusy('sig');
    setError('');
    setSigNote('');
    try {
      const data = await call({ signature_png: value });
      setSaved(data.signature_png || null);
      setDrawing(!data.signature_png);
      setDraft(null);
      setSigNote(value ? t('signature.savedMsg') : t('signature.removedMsg'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const saveContact = async () => {
    setBusy('contact');
    setError('');
    setContactNote('');
    try {
      await call({ mailing_address: address, contact_phone: phone });
      setContactNote(t('signature.contactSaved'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <SettingsRow title={t('signature.rowSignature')} description={t('signature.rowSignatureDesc')}>
        {loading ? <p className="pd-set-muted">{t('settings.loading')}</p> : (
          <>
            {!drawing && saved && (
              <div className="pd-sig-saved">
                <img src={saved} alt={t('signature.yourSignature')} />
                <div className="pd-set-actions">
                  <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setDrawing(true); setSigNote(''); }}>{t('signature.redraw')}</button>
                  <button type="button" className="pd-link-btn" disabled={!!busy} onClick={() => saveSignature(null)}>{t('signature.remove')}</button>
                </div>
              </div>
            )}
            {drawing && (
              <>
                <SignaturePad id="settings-signature" onChange={setDraft} height={130} />
                <div className="pd-set-actions">
                  <button type="button" className="pd-btn pd-btn-primary" disabled={!!busy || !draft} onClick={() => saveSignature(draft)}>
                    {busy === 'sig' ? t('settings.saving') : t('signature.save')}
                  </button>
                  {saved && <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setDrawing(false); setDraft(null); }}>{t('signature.cancel')}</button>}
                </div>
              </>
            )}
            {sigNote && <p className="pd-set-ok">{sigNote}</p>}
          </>
        )}
      </SettingsRow>

      <SettingsRow title={t('signature.rowContact')} description={t('signature.rowContactDesc')}>
        <div className="pd-field">
          <label htmlFor="sig-address">{t('signature.mailingAddress')}</label>
          <input id="sig-address" className="pd-input" value={address} onChange={(e) => { setAddress(e.target.value); setContactNote(''); }}
            placeholder={t('signature.mailingAddressPlaceholder')} />
        </div>
        <div className="pd-field">
          <label htmlFor="sig-phone">{t('signature.contactPhone')}</label>
          <input id="sig-phone" className="pd-input" type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setContactNote(''); }}
            placeholder="514 555-0123" />
        </div>
        <div className="pd-set-actions">
          <button type="button" className="pd-btn pd-btn-secondary" disabled={!!busy} onClick={saveContact}>
            {busy === 'contact' ? t('settings.saving') : t('settings.saveButton')}
          </button>
          {contactNote && <span className="pd-set-ok">{contactNote}</span>}
        </div>
        {error && <div className="pd-alert" style={{ marginTop: 10 }}>{error}</div>}
      </SettingsRow>
    </>
  );
}
