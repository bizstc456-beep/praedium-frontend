// First-touch attribution: remembers where a visitor first came from
// (campaign tags in the link, ad click ids, the site that sent them, the
// page they landed on) so that, if they sign up later, the account can be
// credited to the right post, ad or partner. Kept only in this browser
// until signup, then sent once with the registration. Nothing here is sent
// to a third party.
const KEY = 'pd-first-touch';
const MAX_AGE_DAYS = 90;
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid'];
const OWN_HOSTS = /(^|\.)praedium\.pro$/i;

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || !raw.first_seen_at) return null;
    const ageDays = (Date.now() - new Date(raw.first_seen_at).getTime()) / 86400000;
    return ageDays <= MAX_AGE_DAYS ? raw : null;
  } catch {
    return null;
  }
}

// Call once when the app loads. The first visit with campaign data wins;
// a later visit only fills in a record when none is kept yet.
export function captureFirstTouch(loc = window.location, referrer = document.referrer) {
  try {
    if (read()) return;
    const q = new URLSearchParams(loc.search);
    const found = {};
    PARAMS.forEach((k) => { const v = q.get(k); if (v) found[k] = v.slice(0, 300); });
    // The marketing site passes along where the visitor came from before it
    // (pd_ref) and the page they first saw there (pd_landing).
    const passedRef = q.get('pd_ref');
    const passedLanding = q.get('pd_landing');
    let ref = passedRef || '';
    if (!ref && referrer) {
      try {
        const host = new URL(referrer).hostname;
        if (!OWN_HOSTS.test(host)) ref = host;
      } catch { /* not a URL */ }
    }
    if (ref) found.referrer = ref.slice(0, 300);
    if (!Object.keys(found).length) return; // a direct visit: nothing to remember
    found.landing_page = (passedLanding || loc.pathname).slice(0, 300);
    found.first_seen_at = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify(found));
  } catch {
    /* storage blocked: attribution is best-effort */
  }
}

export function getAttribution() {
  return read();
}

// Affiliate partner from a partner link (?partner=CODE, passed along by the
// marketing site too). Kept separately from first-touch so a partner link
// counts even after an earlier visit; the latest partner link wins. 90 days.
const PARTNER_KEY = 'pd-partner';

export function capturePartner(loc = window.location) {
  try {
    const code = new URLSearchParams(loc.search).get('partner');
    if (!code) return;
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (clean) localStorage.setItem(PARTNER_KEY, JSON.stringify({ code: clean, at: new Date().toISOString() }));
  } catch {
    /* storage blocked */
  }
}

export function getPartner() {
  try {
    const raw = JSON.parse(localStorage.getItem(PARTNER_KEY) || 'null');
    if (!raw || !raw.code) return null;
    const ageDays = (Date.now() - new Date(raw.at).getTime()) / 86400000;
    return ageDays <= MAX_AGE_DAYS ? raw.code : null;
  } catch {
    return null;
  }
}
