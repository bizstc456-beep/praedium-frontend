/**
 * @jest-environment node
 */
jest.mock('../i18n', () => ({ t: (k) => k, language: 'en' }));
jest.mock('./supabaseClient', () => {
  const client = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } };
  return { supabase: client, supabaseTenant: client };
});
const { apiStream } = require('./backend');

const { TextEncoder, TextDecoder } = require('util');

if (!global.TextDecoder) global.TextDecoder = TextDecoder;

// A minimal stand-in for fetch's Response.
const response = ({ status = 200, type, chunks, json }) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (h) => (h.toLowerCase() === 'content-type' ? type : null) },
  json: async () => json,
  body: chunks && {
    getReader() {
      const queue = chunks.map((c) => new TextEncoder().encode(c));
      return { read: async () => (queue.length ? { done: false, value: queue.shift() } : { done: true }) };
    },
  },
});
const sse = (chunks) => response({ type: 'text/event-stream; charset=utf-8', chunks });

afterEach(() => { delete global.fetch; });

test('streams pieces of text, even when events are split across chunks', async () => {
  global.fetch = jest.fn(async () => sse(['data: {"type":"text","text":"Bon"}\n\ndata: {"type":"te', 'xt","text":"jour"}\n\n', 'data: {"type":"done"}\n\n']));
  const pieces = [];
  const full = await apiStream('/api/assistant', { body: { q: 1 }, onText: (t) => pieces.push(t) });
  expect(pieces).toEqual(['Bon', 'jour']);
  expect(full).toBe('Bonjour');
  expect(global.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
});

test('an error event becomes an ApiError with the server message', async () => {
  global.fetch = jest.fn(async () => sse(['data: {"type":"error","error":"Try again"}\n\n']));
  await expect(apiStream('/x', { body: {} })).rejects.toThrow('Try again');
});

test('a JSON error response keeps the server message', async () => {
  global.fetch = jest.fn(async () => response({ status: 429, type: 'application/json', json: { error: 'Too many requests' } }));
  await expect(apiStream('/x', { body: {} })).rejects.toThrow('Too many requests');
});

test('a plain JSON answer (older server) still works', async () => {
  global.fetch = jest.fn(async () => response({ type: 'application/json', json: { success: true, answer: 'Hi' } }));
  const pieces = [];
  expect(await apiStream('/x', { body: {}, onText: (t) => pieces.push(t) })).toBe('Hi');
  expect(pieces).toEqual(['Hi']);
});
