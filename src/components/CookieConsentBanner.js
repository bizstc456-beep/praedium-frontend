import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { loadTracking } from '../utils/tracking';
import '../styles/cookieConsent.css';

// v2 (Dec 2026): the choice now also covers ad measurement (Meta, Google
// Ads), so earlier answers, given for analytics only, are asked again.
export const COOKIE_CONSENT_KEY = 'pd-cookie-consent-v2';
const CONSENT_KEY = COOKIE_CONSENT_KEY;

export default function CookieConsentBanner() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let stored = null;
    try {
      stored = localStorage.getItem(CONSENT_KEY);
    } catch (_) {
      // Private browsing / blocked storage -- fall back to asking every
      // visit rather than silently tracking or silently never tracking.
    }
    if (stored === 'accepted') {
      loadTracking();
    } else if (stored !== 'declined') {
      setVisible(true);
    }
  }, []);

  const choose = (choice) => {
    try {
      localStorage.setItem(CONSENT_KEY, choice);
    } catch (_) {
      /* best-effort */
    }
    setVisible(false);
    if (choice === 'accepted') loadTracking();
  };

  if (!visible) return null;

  return (
    <div className="pd-cookie-banner" role="dialog" aria-label={t('cookieConsent.ariaLabel')}>
      <p>
        {t('cookieConsent.message')}{' '}
        <Link to="/privacy">{t('cookieConsent.learnMore')}</Link>
      </p>
      <div className="pd-cookie-actions">
        <button type="button" className="pd-cookie-btn pd-cookie-decline" onClick={() => choose('declined')}>
          {t('cookieConsent.decline')}
        </button>
        <button type="button" className="pd-cookie-btn pd-cookie-accept" onClick={() => choose('accepted')}>
          {t('cookieConsent.accept')}
        </button>
      </div>
    </div>
  );
}
