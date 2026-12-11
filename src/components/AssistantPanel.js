import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiStream } from '../utils/backend';
import { AI_TIMEOUT_MS } from '../utils/aiUpload';
import '../styles/dashboard.css';
import '../styles/features.css';

const STORE = 'pd-assistant-chat';

// Light formatting for the assistant's answers: paragraphs, "- " lists and
// **bold**. Everything else is plain text (React escapes it).
function Rich({ text }) {
  const blocks = String(text || '').split(/\n{2,}/);
  const inline = (s, k) => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (
    part.startsWith('**') && part.endsWith('**') ? <strong key={`${k}-${i}`}>{part.slice(2, -2)}</strong> : <React.Fragment key={`${k}-${i}`}>{part}</React.Fragment>
  ));
  return blocks.map((b, bi) => {
    const lines = b.split('\n');
    if (lines.every((l) => /^\s*([-•*]|\d+\.)\s+/.test(l))) {
      return <ul key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*([-•*]|\d+\.)\s+/, ''), `${bi}-${li}`)}</li>)}</ul>;
    }
    return <p key={bi}>{lines.map((l, li) => <React.Fragment key={li}>{li > 0 && <br />}{inline(l, `${bi}-${li}`)}</React.Fragment>)}</p>;
  });
}

export default function AssistantPanel() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(STORE) || '[]'); } catch { return []; }
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify(messages.filter((m) => m.content).slice(-20))); } catch { /* private mode */ }
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);
  useEffect(() => { if (open && inputRef.current) inputRef.current.focus(); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const ask = async (question) => {
    const q = String(question || '').trim();
    if (!q || busy) return;
    setError('');
    setInput('');
    const history = messages.filter((m) => m.content && m.content.trim()).slice(-8);
    // The answer is shown as it is written: an empty assistant bubble that
    // fills up piece by piece.
    setMessages((prev) => [...prev, { role: 'user', content: q }, { role: 'assistant', content: '' }]);
    setBusy(true);
    const append = (piece) => setMessages((prev) => {
      const next = prev.slice();
      const last = next[next.length - 1];
      next[next.length - 1] = { ...last, content: last.content + piece };
      return next;
    });
    try {
      await apiStream('/api/assistant', { body: { question: q, history, stream: true }, timeoutMs: AI_TIMEOUT_MS, onText: append });
    } catch (err) {
      // Take the unanswered question back out (so it isn't repeated in the
      // chat) and put it back in the box to try again.
      setMessages((prev) => {
        const next = prev.slice();
        if (next.length && next[next.length - 1].role === 'assistant' && !next[next.length - 1].content) next.pop();
        if (next.length && next[next.length - 1].role === 'user' && next[next.length - 1].content === q) next.pop();
        return next;
      });
      setInput(q);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const suggestions = [t('assistant.s1'), t('assistant.s2'), t('assistant.s3'), t('assistant.s4')];

  return (
    <>
      <button type="button" className={`pd-asst-fab${open ? ' is-open' : ''}`} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="pd-assistant">
        <span aria-hidden="true">✦</span>
        <span>{t('assistant.button')}</span>
      </button>
      {open && (
        <section id="pd-assistant" className="pd-asst" role="dialog" aria-label={t('assistant.title')}>
          <header className="pd-asst-head">
            <div>
              <strong>{t('assistant.title')}</strong>
              <span>{t('assistant.subtitle')}</span>
            </div>
            <div className="pd-asst-head-actions">
              {messages.length > 0 && <button type="button" className="pd-link-btn" onClick={() => { setMessages([]); setError(''); }}>{t('assistant.clear')}</button>}
              <button type="button" className="pd-icon-btn" onClick={() => setOpen(false)} aria-label={t('assistant.close')}>✕</button>
            </div>
          </header>
          <div className="pd-asst-list" ref={listRef} aria-live="polite">
            {messages.length === 0 && (
              <div className="pd-asst-empty">
                <p>{t('assistant.intro')}</p>
                <div className="pd-asst-suggest">
                  {suggestions.map((s) => <button key={s} type="button" onClick={() => ask(s)}>{s}</button>)}
                </div>
              </div>
            )}
            {messages.filter((m) => m.content).map((m, i) => (
              <div key={i} className={`pd-asst-msg ${m.role}`}>
                {m.role === 'assistant' ? <Rich text={m.content} /> : <p>{m.content}</p>}
              </div>
            ))}
            {busy && !(messages.length && messages[messages.length - 1].content) && <div className="pd-asst-msg assistant pd-asst-typing"><span /><span /><span /></div>}
            {error && <div className="pd-alert">{error}</div>}
          </div>
          <form className="pd-asst-form" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
            <textarea
              ref={inputRef}
              className="pd-input"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input); } }}
              placeholder={t('assistant.placeholder')}
              aria-label={t('assistant.placeholder')}
              maxLength={2000}
            />
            <button type="submit" className="pd-btn pd-btn-primary" disabled={busy || !input.trim()}>{t('assistant.send')}</button>
          </form>
          <p className="pd-asst-note">{t('assistant.note')}</p>
        </section>
      )}
    </>
  );
}
