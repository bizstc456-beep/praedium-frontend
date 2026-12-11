import i18n from '../i18n';
import { supabase, supabaseTenant } from './supabaseClient';
import { apiRequest, ApiError } from './api';

// Small helpers for the newer pages: one call that adds the right login
// token (landlord, tenant or none), JSON or multipart body, and the
// backend URL.
export const BACKEND = process.env.REACT_APP_BACKEND_URL;

async function tokenFor(auth) {
  if (auth === 'none') return null;
  const client = auth === 'tenant' ? supabaseTenant : supabase;
  const { data: { session } } = await client.auth.getSession();
  if (!session) throw new ApiError(i18n.t('errors.sessionExpired', 'Your session expired. Please sign in again.'), { status: 401 });
  return session.access_token;
}

export async function api(path, { method = 'GET', body, form, auth = 'landlord', timeoutMs } = {}) {
  const token = await tokenFor(auth);
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  return apiRequest(`${BACKEND}${path}`, { method, headers, body: payload, ...(timeoutMs ? { timeoutMs } : {}) });
}

// POST that reads a streamed answer (server-sent events) and calls onText
// with each piece of text as it arrives. Errors come back as ApiError,
// like api(). Resolves with the whole text once the server says it's done.
export async function apiStream(path, { body, auth = 'landlord', timeoutMs = 120000, onText } = {}) {
  const token = await tokenFor(auth);
  const headers = { 'Content-Type': 'application/json', Accept: 'text/event-stream' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const fail = (key) => new ApiError(i18n.t(key));
  try {
    let res;
    try {
      res = await fetch(`${BACKEND}${path}`, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
    } catch {
      throw fail(timedOut ? 'errors.timeout' : 'errors.network');
    }
    const type = res.headers.get('Content-Type') || '';
    if (!res.ok || !type.includes('text/event-stream') || !res.body) {
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.ok && data && typeof data.answer === 'string') {
        if (onText) onText(data.answer);
        return data.answer;
      }
      const code = data && data.code;
      if (code === 'billing_required' && typeof window !== 'undefined' && !window.location.pathname.startsWith('/payment')) {
        window.location.href = '/payment?billing=required';
      }
      throw new ApiError((data && data.error) || i18n.t('errors.generic'), { status: res.status, code, data });
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let full = '';
    let finished = false;
    for (;;) {
      let chunk;
      try {
        chunk = await reader.read();
      } catch {
        throw fail(timedOut ? 'errors.timeout' : 'errors.network');
      }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      let cut = buffer.indexOf('\n\n');
      while (cut !== -1) {
        const event = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        cut = buffer.indexOf('\n\n');
        const line = event.split('\n').find((l) => l.startsWith('data:'));
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line.slice(5).trim()); } catch { continue; }
        if (msg.type === 'text' && msg.text) {
          full += msg.text;
          if (onText) onText(msg.text);
        } else if (msg.type === 'error') {
          throw new ApiError(msg.error || i18n.t('errors.generic'));
        } else if (msg.type === 'done') {
          finished = true;
        }
      }
    }
    if (!finished && !full) throw fail('errors.network');
    return full;
  } finally {
    clearTimeout(timer);
  }
}

// Saves a file (PDF, CSV) the API returns.
export async function download(path, { auth = 'landlord', fallbackName = 'document' } = {}) {
  const token = await tokenFor(auth);
  let res;
  try {
    res = await fetch(`${BACKEND}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ApiError(i18n.t('errors.network'));
  }
  if (!res.ok) {
    let message = i18n.t('errors.generic');
    try { message = (await res.json()).error || message; } catch { /* not JSON */ }
    throw new ApiError(message, { status: res.status });
  }
  const blob = await res.blob();
  const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = match ? match[1] : fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

export const isFr = (lang) => String(lang || i18n.language || 'en').slice(0, 2) === 'fr';
export const localeOf = (lang) => (isFr(lang) ? 'fr-CA' : 'en-CA');

export function money(cents, lang) {
  return new Intl.NumberFormat(localeOf(lang), { style: 'currency', currency: 'CAD' }).format((Number(cents) || 0) / 100);
}

// "YYYY-MM-DD" shown as a local calendar date (no time-zone shift).
export function longDate(value, lang, opts = { year: 'numeric', month: 'long', day: 'numeric' }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return '';
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(localeOf(lang), opts);
}

export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Dollars typed by a person ("1 250,50", "1250.5") to cents, or null.
export function toCents(value) {
  const s = String(value == null ? '' : value).replace(/\s| |\$/g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export const shortId = () => Math.random().toString(36).slice(2, 10);

// The landlord's properties and tenants (for pickers).
export async function loadPropertiesAndTenants() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new ApiError(i18n.t('errors.sessionExpired', 'Your session expired. Please sign in again.'), { status: 401 });
  const [p, t] = await Promise.all([
    api(`/api/properties/${session.user.id}`),
    api(`/api/tenants/landlord/${session.user.id}`),
  ]);
  return { properties: p.properties || [], tenants: t.tenants || [] };
}

export const propertyLabel = (p) => (p ? [p.address, p.city].filter(Boolean).join(', ') : '');
