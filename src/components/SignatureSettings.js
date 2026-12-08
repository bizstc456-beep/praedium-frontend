import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../utils/supabaseClient';
import { apiRequest } from '../utils/api';
import SignaturePad from './SignaturePad';

// Settings: the landlord's saved signature and the contact details printed
// on lease notices. The signature is added to notices and rent receipts.
export default function SignatureSettings() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(null); // saved signature (data URL)
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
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

  const save = async (body, done) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await call(body);
      setSaved(data.signature_png || null);
      setMessage(done);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveSignature = async () => {
    if (!draft) { setError(t('signature.drawFirst')); return; }
    if (await save({ signature_png: draft }, t('signature.savedMsg'))) { setDrawing(false); setDraft(null); }
  };

  return (
    <section className="pd-card pd-sig-settings" style={{ marginBottom: 24 }}>
      <h2 style={{ marginTop: 0, fontSize: 18 }}>{t('signature.sectionTitle')}</h2>
      <p style={{ color: 'var(--pd-ink2)', marginTop: 0 }}>{t('signature.sectionDescription')}</p>
      {loading ? <p style={{ color: 'var(--pd-ink2)' }}>{t('settings.loading')}</p> : (
        <>
          {!drawing && saved && (
            <div className="pd-sig-saved">
              <img src={saved} alt={t('signature.yourSignature')} />
              <div className="pd-sig-saved-actions">
                <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setDrawing(true); setMessage(''); }}>{t('signature.redraw')}</button>
                <button type="button" className="pd-link-btn" disabled={busy} onClick={() => save({ signature_png: null }, t('signature.removedMsg'))}>{t('signature.remove')}</button>
              </div>
            </div>
          )}
          {drawing && (
            <>
              <SignaturePad id="settings-signature" onChange={setDraft} />
              <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                <button type="button" className="pd-btn pd-btn-primary" disabled={busy || !draft} onClick={saveSignature}>
                  {busy ? t('settings.saving') : t('signature.save')}
                </button>
                {saved && <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setDrawing(false); setDraft(null); }}>{t('signature.cancel')}</button>}
              </div>
            </>
          )}

          <div className="pd-form-row" style={{ marginTop: 22 }}>
            <div className="pd-field">
              <label htmlFor="sig-address">{t('signature.mailingAddress')}</label>
              <input id="sig-address" className="pd-input" value={address} onChange={(e) => setAddress(e.target.value)}
                placeholder={t('signature.mailingAddressPlaceholder')} />
            </div>
            <div className="pd-field">
              <label htmlFor="sig-phone">{t('signature.contactPhone')}</label>
              <input id="sig-phone" className="pd-input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="514 555-0123" />
            </div>
          </div>
          <button type="button" className="pd-btn pd-btn-secondary" disabled={busy}
            onClick={() => save({ mailing_address: address, contact_phone: phone }, t('signature.contactSaved'))}>
            {t('signature.saveContact')}
          </button>
          {message && <span className="pd-sig-ok">{message}</span>}
          {error && <div className="pd-alert" style={{ marginTop: 12 }}>{error}</div>}
        </>
      )}
    </section>
  );
}
