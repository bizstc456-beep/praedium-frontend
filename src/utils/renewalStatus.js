// Where a tenant's lease renewal stands, in words, for the Lease Renewals
// page and the tenant card on Properties. `r` is a tenant or renewal row with
// the renewal_* fields and its follow-up (follow_up or renewal_follow_up).
// Returns null when no notice has been sent.
export function renewalStatus(r, t, locale) {
  if (!r || !r.renewal_notice_sent_at) return null;
  const f = r.follow_up || r.renewal_follow_up || {};
  const date = (v) => {
    if (!v) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  };
  const money = (cents) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
  const how = r.renewal_response_source === 'tenant' && r.renewal_tenant_signed_at
    ? t('renewalStatus.signedOnline', { date: date(r.renewal_tenant_signed_at) })
    : (r.renewal_response_at ? t('renewalStatus.recorded', { date: date(r.renewal_response_at) }) : '');

  switch (r.renewal_response || f.stage) {
    case 'accepted':
      return {
        tone: 'good',
        badge: t('renewalStatus.agreed'),
        detail: [
          r.renewal_new_rent && r.renewal_effective_date
            ? t('renewalStatus.agreedDetail', { rent: money(r.renewal_new_rent), date: date(r.renewal_effective_date) })
            : null,
          how,
        ].filter(Boolean).join(' · '),
      };
    case 'refused':
      return {
        tone: 'warn',
        badge: t('renewalStatus.refused'),
        detail: [f.tal_deadline ? t('renewalStatus.refusedDetail', { date: date(f.tal_deadline) }) : null, how].filter(Boolean).join(' · '),
      };
    case 'leaving':
      return {
        tone: 'neutral',
        badge: t('renewalStatus.leaving'),
        detail: [r.lease_end_date ? t('renewalStatus.leavingDetail', { date: date(r.lease_end_date) }) : null, how].filter(Boolean).join(' · '),
      };
    case 'deemed_accepted':
      return { tone: 'good', badge: t('renewalStatus.deemed'), detail: t('renewalStatus.deemedDetail') };
    default:
      return {
        tone: 'neutral',
        badge: t('renewalStatus.waiting'),
        detail: f.answer_by ? t('renewalStatus.waitingDetail', { date: date(f.answer_by) }) : '',
      };
  }
}
