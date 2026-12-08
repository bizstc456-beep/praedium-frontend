// Ready-to-paste ad text for Kijiji, Facebook Marketplace and similar sites,
// in French or English, built from a listing.
const INCLUDED = {
  fr: { heating: 'chauffage', hot_water: 'eau chaude', electricity: 'électricité', appliances: 'électroménagers', washer_dryer_hookups: 'entrées laveuse-sécheuse', washer_dryer: 'laveuse et sécheuse', parking: 'stationnement', internet: 'Internet', furnished: 'meublé', storage: 'rangement', air_conditioning: 'climatisation' },
  en: { heating: 'heating', hot_water: 'hot water', electricity: 'electricity', appliances: 'appliances', washer_dryer_hookups: 'washer/dryer hookups', washer_dryer: 'washer and dryer', parking: 'parking', internet: 'Internet', furnished: 'furnished', storage: 'storage', air_conditioning: 'air conditioning' },
};
export const INCLUDED_KEYS = Object.keys(INCLUDED.en);
export const includedLabel = (key, lang) => (INCLUDED[lang === 'fr' ? 'fr' : 'en'][key] || key);

const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function kitDate(value, lang) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!m) return '';
  const d = Number(m[3]);
  return lang === 'fr' ? `${d === 1 ? '1er' : d} ${FR_MONTHS[Number(m[2]) - 1]} ${m[1]}` : `${EN_MONTHS[Number(m[2]) - 1]} ${d}, ${m[1]}`;
}

export function kitMoney(cents, lang) {
  const n = Math.round((Number(cents) || 0) / 100);
  return lang === 'fr' ? `${n.toLocaleString('fr-CA')} $` : `$${n.toLocaleString('en-CA')}`;
}

export function publicListingUrl(slug) {
  const base = (typeof window !== 'undefined' && window.location && window.location.origin) || 'https://app.praedium.pro';
  return `${base}/l/${slug}`;
}

// listing: the listing row; place: city or area shown in the ad
export function buildListingKit(listing, lang, place) {
  const fr = lang === 'fr';
  const l = listing || {};
  const rooms = l.rooms ? String(l.rooms).replace(' 1/2', '½').replace('1/2', '½') : null;
  const what = rooms || (l.bedrooms != null ? (fr ? `${l.bedrooms} ch.` : `${l.bedrooms} bdr`) : (fr ? 'Logement' : 'Apartment'));
  const titleParts = [
    fr ? `${what} à louer` : `${what} for rent`,
    place || null,
    l.rent ? `${kitMoney(l.rent, lang)}${fr ? '/mois' : '/month'}` : null,
  ].filter(Boolean);
  let title = titleParts.join(' — ');
  if (title.length > 64) title = titleParts.filter((_, i) => i !== 1).join(' — ').slice(0, 64);

  const facts = [];
  if (l.available_date) facts.push(`${fr ? 'Disponible : ' : 'Available: '}${kitDate(l.available_date, lang)}`);
  if (l.rent) facts.push(`${fr ? 'Loyer' : 'Rent'}${fr ? ' : ' : ': '}${kitMoney(l.rent, lang)}${fr ? ' par mois' : ' per month'}`);
  const size = [rooms, l.bedrooms != null ? (fr ? `${l.bedrooms} chambre${l.bedrooms > 1 ? 's' : ''}` : `${l.bedrooms} bedroom${l.bedrooms === 1 ? '' : 's'}`) : null,
    l.bathrooms ? (fr ? `${String(l.bathrooms).replace('.', ',')} salle${l.bathrooms > 1 ? 's' : ''} de bain` : `${l.bathrooms} bathroom${l.bathrooms > 1 ? 's' : ''}`) : null,
    l.size_sqft ? (fr ? `${l.size_sqft} pi²` : `${l.size_sqft} sq ft`) : null].filter(Boolean);
  if (size.length) facts.push(size.join(' · '));
  if ((l.included || []).length) facts.push(`${fr ? 'Inclus' : 'Included'}${fr ? ' : ' : ': '}${l.included.map((k) => includedLabel(k, lang)).join(', ')}`);
  const pets = { yes: fr ? 'Animaux acceptés' : 'Pets welcome', no: fr ? 'Pas d’animaux' : 'No pets', discuss: fr ? 'Animaux : à discuter' : 'Pets: to discuss' }[l.pets || 'discuss'];
  facts.push(pets);
  facts.push(l.smoking_allowed ? (fr ? 'Fumeur accepté' : 'Smoking allowed') : (fr ? 'Non-fumeur' : 'Non-smoking'));
  if (l.lease_term) facts.push(`${fr ? 'Bail' : 'Lease'}${fr ? ' : ' : ': '}${l.lease_term}`);

  const link = l.slug ? publicListingUrl(l.slug) : '';
  const body = [
    (l.description || '').trim(),
    facts.map((f) => `• ${f}`).join('\n'),
    link ? (fr ? `Photos et demande de location en ligne :\n${link}` : `Photos and online rental application:\n${link}`) : '',
  ].filter(Boolean).join('\n\n');

  return { title, body, link };
}
