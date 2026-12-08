import React from 'react';
import BrandMark from './BrandMark';
import LanguageToggle from './LanguageToggle';
import '../styles/dashboard.css';
import '../styles/features.css';

// Frame for pages people open without a Praedium login (listing, owner
// portal, team invitation): brand bar, language switch, footer.
export default function PublicFrame({ children, footer }) {
  return (
    <div className="pd-shell pd-public">
      <header className="pd-pub-bar">
        <a className="pd-brand pd-brand-with-mark pd-pub-brand" href="https://praedium.pro" target="_blank" rel="noreferrer">
          <BrandMark size={24} /><span>Praedium</span>
        </a>
        <LanguageToggle />
      </header>
      <main className="pd-pub-main">{children}</main>
      <footer className="pd-pub-foot">{footer}</footer>
    </div>
  );
}
