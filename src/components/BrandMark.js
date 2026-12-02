import React, { useId } from 'react';

// The Praedium "P" mark in its gold gradient -- the same paths as the
// marketing site's logo, so the app's sign-in/plan pages carry the real
// logo instead of a text wordmark. Each instance gets its own gradient id
// (useId) so several marks on one page never fight over one <defs> entry.
export default function BrandMark({ size = 36, className = '' }) {
  const gradientId = `pd-gold-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      className={`pd-brand-mark${className ? ` ${className}` : ''}`}
      viewBox="600 400 740 970"
      height={size}
      width={Math.round((size * 740) / 970)}
      role="img"
      aria-label="Praedium"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E3C98A" />
          <stop offset=".55" stopColor="#C9A45C" />
          <stop offset="1" stopColor="#A9843F" />
        </linearGradient>
      </defs>
      <g fill={`url(#${gradientId})`}>
        <path d="M710,520 Q710,430 620,410 L830,410 L825,1300 Q830,1342 920,1345 L920,1355 L620,1355 L620,1345 Q705,1342 710,1300 Z" />
        <path d="M825,408 H1000 C1215,408 1325,510 1325,668 C1325,830 1200,950 985,950 H900 V918 H985 C1150,918 1210,800 1210,668 C1210,535 1140,440 1000,440 H825 Z" />
        <path d="M822,795 L990,668 L1178,830 L1158,832 L990,712 L822,842 Z" />
      </g>
    </svg>
  );
}
