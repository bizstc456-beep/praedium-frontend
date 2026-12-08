import React from 'react';

// One setting: name and short explanation on the left, the field or button
// on the right. Rows stack on narrow screens.
export function SettingsGroup({ title, children, id }) {
  return (
    <section className="pd-card pd-set-group" id={id}>
      <h2 className="pd-set-group-title">{title}</h2>
      {children}
    </section>
  );
}

export default function SettingsRow({ title, description, children, id }) {
  return (
    <div className="pd-set-row" id={id}>
      <div className="pd-set-label">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      <div className="pd-set-control">{children}</div>
    </div>
  );
}
