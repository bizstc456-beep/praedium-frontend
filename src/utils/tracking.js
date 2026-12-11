// Ad and analytics tracking, all behind cookie consent (see
// CookieConsentBanner). Google Analytics is always set up; the Meta Pixel
// and Google Ads conversions turn on only once their IDs are filled in
// below (or set as Vercel environment variables).
export const GA_MEASUREMENT_ID = 'G-HGG1R5FCH9';
// Meta Pixel ID, e.g. '123456789012345' (Events Manager → Data sources).
export const META_PIXEL_ID = process.env.REACT_APP_META_PIXEL_ID || '';
// Google Ads tag ID, e.g. 'AW-1234567890' (Tools → Conversions → Tag setup).
export const GOOGLE_ADS_ID = process.env.REACT_APP_GOOGLE_ADS_ID || '';
// Conversion labels from the same page, one per conversion action.
export const GOOGLE_ADS_SIGNUP_LABEL = process.env.REACT_APP_GOOGLE_ADS_SIGNUP_LABEL || '';
export const GOOGLE_ADS_TRIAL_LABEL = process.env.REACT_APP_GOOGLE_ADS_TRIAL_LABEL || '';

const gtag = (...args) => { if (typeof window.gtag === 'function') window.gtag(...args); };
const fbq = (...args) => { if (typeof window.fbq === 'function') window.fbq(...args); };

function loadScript(src) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

// Runs only after the visitor accepts cookies.
export function loadTracking() {
  if (window.__pdTrackingLoaded) return;
  window.__pdTrackingLoaded = true;
  loadScript(`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`);
  gtag('js', new Date());
  gtag('config', GA_MEASUREMENT_ID);
  if (GOOGLE_ADS_ID) gtag('config', GOOGLE_ADS_ID);
  if (META_PIXEL_ID && !window.fbq) {
    // Meta's standard loader, written out so nothing runs before consent.
    const n = function fbqShim(...args) {
      if (n.callMethod) n.callMethod(...args); else n.queue.push(args);
    };
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    window.fbq = n;
    if (!window._fbq) window._fbq = n;
    loadScript('https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', META_PIXEL_ID);
    fbq('track', 'PageView');
  }
}

export function trackPageView(path) {
  gtag('config', GA_MEASUREMENT_ID, { page_path: path });
  if (window.__pdTrackingLoaded) fbq('track', 'PageView');
}

// The account was created.
export function trackSignup() {
  gtag('event', 'sign_up', { method: 'email' });
  if (GOOGLE_ADS_ID && GOOGLE_ADS_SIGNUP_LABEL) gtag('event', 'conversion', { send_to: `${GOOGLE_ADS_ID}/${GOOGLE_ADS_SIGNUP_LABEL}` });
  fbq('track', 'CompleteRegistration');
}

// Stripe Checkout finished: the free trial really started (card on file).
export function trackTrialStart() {
  gtag('event', 'trial_started');
  if (GOOGLE_ADS_ID && GOOGLE_ADS_TRIAL_LABEL) gtag('event', 'conversion', { send_to: `${GOOGLE_ADS_ID}/${GOOGLE_ADS_TRIAL_LABEL}` });
  fbq('track', 'StartTrial', { currency: 'CAD', value: 0 });
}
