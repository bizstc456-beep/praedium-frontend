import { captureFirstTouch, getAttribution } from './attribution';

const loc = (search, pathname = '/register') => ({ search, pathname });
beforeEach(() => localStorage.clear());

test('keeps campaign tags and the external site that sent the visitor', () => {
  captureFirstTouch(loc('?utm_source=instagram&utm_medium=social&utm_campaign=founding&x=1'), 'https://l.instagram.com/');
  const a = getAttribution();
  expect(a).toMatchObject({ utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'founding', referrer: 'l.instagram.com', landing_page: '/register' });
  expect(a.first_seen_at).toBeTruthy();
});

test('the first touch wins over later visits', () => {
  captureFirstTouch(loc('?utm_source=facebook'), '');
  captureFirstTouch(loc('?utm_source=google'), '');
  expect(getAttribution().utm_source).toBe('facebook');
});

test('a direct visit or one from our own site stores nothing', () => {
  captureFirstTouch(loc(''), '');
  captureFirstTouch(loc(''), 'https://praedium.pro/tools/');
  expect(getAttribution()).toBeNull();
});

test('the website can pass the original referrer and landing page', () => {
  captureFirstTouch(loc('?pd_ref=www.google.com&pd_landing=%2Fpricing%2F'), 'https://praedium.pro/pricing/');
  expect(getAttribution()).toMatchObject({ referrer: 'www.google.com', landing_page: '/pricing/' });
});

test('records older than 90 days are ignored', () => {
  localStorage.setItem('pd-first-touch', JSON.stringify({ utm_source: 'old', first_seen_at: '2020-01-01T00:00:00Z' }));
  expect(getAttribution()).toBeNull();
  captureFirstTouch(loc('?utm_source=new'), '');
  expect(getAttribution().utm_source).toBe('new');
});

describe('partner links', () => {
  const { capturePartner, getPartner } = require('./attribution');
  beforeEach(() => localStorage.clear());

  test('remembers a cleaned partner code and the latest one wins', () => {
    capturePartner({ search: '?partner=mrex' });
    expect(getPartner()).toBe('MREX');
    capturePartner({ search: '?utm_source=x' });
    expect(getPartner()).toBe('MREX');
    capturePartner({ search: '?partner=apq<script>' });
    expect(getPartner()).toBe('APQSCRIPT');
  });

  test('expires after 90 days', () => {
    localStorage.setItem('pd-partner', JSON.stringify({ code: 'OLD', at: new Date(Date.now() - 91 * 86400000).toISOString() }));
    expect(getPartner()).toBeNull();
  });
});
