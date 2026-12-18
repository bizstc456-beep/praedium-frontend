import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { useTranslation } from 'react-i18next';
import LanguageToggle from '../components/LanguageToggle';
import PasswordInput from '../components/PasswordInput';
import { apiRequest } from '../utils/api';
import { getAttribution, getPartner } from '../utils/attribution';
import { trackSignup } from '../utils/tracking';
import '../styles/dashboard.css';
import BrandMark from '../components/BrandMark';

// Keep in sync with HEARD_ABOUT_OPTIONS in the backend (server.js).
const HEARD_ABOUT_OPTIONS = ['google', 'facebook', 'instagram', 'linkedin', 'video', 'word_of_mouth', 'professional', 'podcast_event', 'ai_assistant', 'ad', 'other'];
// Answers where knowing "which one" helps (which accountant, which podcast...).
const HEARD_ABOUT_WITH_DETAIL = ['word_of_mouth', 'professional', 'podcast_event', 'facebook', 'other'];

export default function RegisterPage() {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [confirmEmailSent, setConfirmEmailSent] = useState(false);
  // Optional referral code. Pre-filled from a shared link (?ref=CODE) if
  // there is one, but always visible and editable so someone who was just
  // told a code can type it in directly.
  const [referralCode, setReferralCode] = useState(
    () => new URLSearchParams(window.location.search).get('ref') || ''
  );
  // Affiliate partner from a partner link (see utils/attribution.js). The
  // backend only keeps it if the code belongs to an active partner.
  const [partner, setPartner] = useState(null);
  useEffect(() => {
    const code = getPartner();
    if (!code) return undefined;
    let cancelled = false;
    fetch(`${process.env.REACT_APP_BACKEND_URL}/api/public/partner-code/${encodeURIComponent(code)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d && d.name) setPartner({ code: d.code, name: d.name }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  // "How did you hear about Praedium?" -- tells us which marketing works.
  const [heardAbout, setHeardAbout] = useState('');
  const [heardAboutDetail, setHeardAboutDetail] = useState('');
  const navigate = useNavigate();

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setConfirmEmailSent(false);

    if (password.length < 6) {
      setError(t('register.passwordTooShort'));
      return;
    }

    if (password !== confirmPassword) {
      setError(t('register.passwordsDontMatch'));
      return;
    }

    if (!agreedToTerms) {
      setError(t('register.mustAgreeToTerms'));
      return;
    }

    setLoading(true);
    try {
      // Registration goes through the backend, not straight to Supabase --
      // this is what also creates the landlord's "customers" record (trial,
      // billing status). A direct supabase.auth.signUp() here would create a
      // login with no customer record behind it, and property creation would
      // fail the moment they tried to add their first building.
      const referredByCode = referralCode.trim().toUpperCase();

      await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          name,
          phone,
          preferred_language: String(i18n.language || '').startsWith('en') ? 'en' : 'fr',
          ...(referredByCode ? { referred_by_code: referredByCode } : {}),
          ...(getPartner() ? { partner_code: getPartner() } : {}),
          heard_about: heardAbout,
          ...(heardAboutDetail.trim() ? { heard_about_detail: heardAboutDetail.trim() } : {}),
          ...(getAttribution() ? { attribution: getAttribution() } : {}),
        }),
      });

      // GA4 conversion: the account now exists in the backend regardless of
      // which branch runs next (immediate sign-in vs. email confirmation),
      // so this is the one point common to both paths.
      trackSignup();

      // Backend creates the account but doesn't hand back a session --
      // sign in immediately so the new landlord lands straight in the app.
      // When the Supabase project requires email confirmation, this sign-in
      // fails right after every signup with "Email not confirmed" even
      // though the account was created successfully -- show that as the
      // expected next step instead of a scary raw error.
      const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
      if (loginError) {
        if (loginError.message === 'Email not confirmed' || loginError.code === 'email_not_confirmed') {
          setError('');
          setConfirmEmailSent(true);
        } else {
          setError(loginError.message);
        }
      } else {
        // Send the new landlord straight into the mandatory plan-selection
        // page instead of the dashboard. This only runs in the rare case
        // sign-in succeeds immediately after registering (email
        // confirmation disabled); the normal path is confirming by email,
        // which server.js now sends straight to /subscribe too (see
        // emailRedirectTo in /api/auth/register).
        navigate('/subscribe');
      }
    } catch (err) {
      if (err.code === 'invalid_referral_code') {
        setError(t('register.invalidReferralCode'));
      } else if (err.code === 'self_referral') {
        setError(t('register.selfReferral'));
      } else {
        setError(err.message || t('register.genericError'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pd-auth-page">
      <div className="pd-auth-card">
        <div className={`pd-auth-top-row${confirmEmailSent ? ' pd-auth-top-row-center' : ''}`}>
          <div className="pd-auth-brand"><BrandMark size={38} /></div>
          <LanguageToggle />
        </div>
        {confirmEmailSent ? (
          // Once the account exists, the form fields (name/phone/email/
          // password) no longer serve any purpose -- there's nothing left
          // to submit, and leaving them on screen under the success
          // message just reads as clutter / unfinished state. Swap the
          // whole card body for a single centered confirmation instead.
          <div className="pd-auth-header pd-auth-confirm-sent">
            <div className="pd-auth-confirm-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M4 7l8 6 8-6" /></svg>
            </div>
            <h1>{t('register.checkYourEmailTitle')}</h1>
            <p>{t('register.checkEmailToConfirm')}</p>
            <Link to="/login" className="pd-btn pd-btn-primary pd-btn-block">{t('register.signIn')}</Link>
          </div>
        ) : (
          <>
        <div className="pd-auth-header">
          <h1>{t('register.createAccount')}</h1>
          <p>{t('register.trialSubtitle')}</p>
        </div>
        {partner && (
          <div className="pd-partner-note" role="note">
            {t('register.partnerNote', { name: partner.name })}
          </div>
        )}
        <form onSubmit={handleRegister}>
          {error && <div className="pd-alert-danger">{error}</div>}
          <div className="pd-field">
            <label htmlFor="register-name">{t('register.fullNameLabel')}</label>
            <input
              id="register-name"
              className="pd-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('register.fullNamePlaceholder')}
              required
            />
          </div>
          <div className="pd-field">
            <label htmlFor="register-phone">{t('register.phoneLabel')}</label>
            <input
              id="register-phone"
              className="pd-input"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="514-555-0123"
            />
          </div>
          <div className="pd-field">
            <label htmlFor="register-email">{t('register.emailLabel')}</label>
            <input
              id="register-email"
              className="pd-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('register.emailPlaceholder')}
              required
            />
          </div>
          <div className="pd-field">
            <label htmlFor="register-password">{t('register.passwordLabel')}</label>
            <PasswordInput
              id="register-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              required
            />
          </div>
          <div className="pd-field">
            <label htmlFor="register-confirm-password">{t('register.confirmPasswordLabel')}</label>
            <PasswordInput
              id="register-confirm-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              required
            />
          </div>
          <div className="pd-field">
            <label htmlFor="register-heard-about">{t('register.heardAboutLabel')}</label>
            <select
              id="register-heard-about"
              className="pd-select"
              value={heardAbout}
              onChange={(e) => setHeardAbout(e.target.value)}
              required
            >
              <option value="" disabled>{t('register.heardAboutPlaceholder')}</option>
              {HEARD_ABOUT_OPTIONS.map((key) => (
                <option key={key} value={key}>{t(`register.heardAbout_${key}`)}</option>
              ))}
            </select>
          </div>
          {HEARD_ABOUT_WITH_DETAIL.includes(heardAbout) && (
            <div className="pd-field">
              <label htmlFor="register-heard-about-detail">{t(`register.heardAboutDetail_${heardAbout}`)}</label>
              <input
                id="register-heard-about-detail"
                className="pd-input"
                type="text"
                value={heardAboutDetail}
                onChange={(e) => setHeardAboutDetail(e.target.value)}
                placeholder={t('register.heardAboutDetailPlaceholder')}
                maxLength={200}
              />
            </div>
          )}
          <div className="pd-field">
            <label htmlFor="register-referral-code">{t('register.referralCodeLabel')}</label>
            <input
              id="register-referral-code"
              className="pd-input"
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder={t('register.referralCodePlaceholder')}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              aria-describedby="register-referral-code-hint"
            />
            <p id="register-referral-code-hint" style={{ margin: '6px 0 0', fontSize: 13, color: '#6b6357' }}>
              {t('register.referralCodeHint')}
            </p>
          </div>
          <div className="pd-field pd-field-checkbox">
            <label className="pd-checkbox-label">
              <input
                type="checkbox"
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
              />
              <span>
                {t('register.agreeTo')}{' '}
                <Link to="/terms" target="_blank" rel="noopener noreferrer">{t('register.termsOfService')}</Link>
                {' '}{t('register.and')}{' '}
                <Link to="/privacy" target="_blank" rel="noopener noreferrer">{t('register.privacyPolicy')}</Link>
              </span>
            </label>
          </div>
          <button type="submit" className="pd-btn pd-btn-primary pd-btn-block" disabled={loading || !agreedToTerms}>
            {loading ? t('register.creatingAccount') : t('register.signUp')}
          </button>
        </form>
        <div className="pd-auth-footer">
          <p>{t('register.alreadyHaveAccount')} <Link to="/login">{t('register.signIn')}</Link></p>
          <p className="pd-auth-support">{t('register.needHelp')} <a href="mailto:support@praedium.pro">{t('register.contactSupport')}</a></p>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
