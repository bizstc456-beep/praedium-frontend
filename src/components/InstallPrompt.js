import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const KEY = 'pd-install-dismissed';
let deferred = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
}

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !/crios|fxios/i.test(window.navigator.userAgent);
const isPhone = () => window.matchMedia('(max-width: 820px)').matches;

// A small, dismissible suggestion to add Praedium to the phone's home screen.
export default function InstallPrompt() {
  const { t } = useTranslation();
  const [mode, setMode] = useState(null); // 'prompt' | 'ios' | null

  useEffect(() => {
    let dismissed = false;
    try { dismissed = !!localStorage.getItem(KEY); } catch { /* private mode */ }
    if (dismissed || isStandalone() || !isPhone()) return undefined;
    if (deferred) { setMode('prompt'); return undefined; }
    if (isIos()) { setMode('ios'); return undefined; }
    const onPrompt = () => setTimeout(() => { if (deferred) setMode('prompt'); }, 0);
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (!mode) return null;
  const dismiss = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ }
    setMode(null);
  };
  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch { /* closed */ }
    deferred = null;
    dismiss();
  };

  return (
    <div className="pd-install" role="status">
      <img src="/apple-touch-icon.png" alt="" width="36" height="36" />
      <div className="pd-install-text">
        <strong>{t('install.title')}</strong>
        <span>{mode === 'ios' ? t('install.ios') : t('install.body')}</span>
      </div>
      {mode === 'prompt' && <button type="button" className="pd-btn pd-btn-primary pd-btn-sm" onClick={install}>{t('install.button')}</button>}
      <button type="button" className="pd-icon-btn" onClick={dismiss} aria-label={t('install.dismiss')}>✕</button>
    </div>
  );
}
