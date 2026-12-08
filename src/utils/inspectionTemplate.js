import { shortId } from './backend';

// Default rooms and items for a new inspection, in the landlord's language.
const L = {
  fr: {
    rooms: { entry: 'Entrée', kitchen: 'Cuisine', living: 'Salon', dining: 'Salle à manger', bedroom: 'Chambre', bathroom: 'Salle de bain', other: 'Rangement et extérieur' },
    base: ['Murs', 'Plafond', 'Plancher', 'Portes', 'Fenêtres et stores', 'Éclairage et prises'],
    kitchen: ['Armoires', 'Comptoir', 'Évier et robinet', 'Cuisinière', 'Réfrigérateur', 'Hotte'],
    bathroom: ['Toilette', 'Lavabo et robinet', 'Baignoire ou douche', 'Ventilateur', 'Miroir et pharmacie'],
    bedroom: ['Garde-robe'],
    entry: ['Serrure et clés', 'Détecteur de fumée'],
    other: ['Casier ou rangement', 'Balcon', 'Stationnement'],
  },
  en: {
    rooms: { entry: 'Entrance', kitchen: 'Kitchen', living: 'Living room', dining: 'Dining room', bedroom: 'Bedroom', bathroom: 'Bathroom', other: 'Storage and outside' },
    base: ['Walls', 'Ceiling', 'Floor', 'Doors', 'Windows and blinds', 'Lights and outlets'],
    kitchen: ['Cabinets', 'Counter', 'Sink and faucet', 'Stove', 'Fridge', 'Range hood'],
    bathroom: ['Toilet', 'Sink and faucet', 'Bathtub or shower', 'Fan', 'Mirror and cabinet'],
    bedroom: ['Closet'],
    entry: ['Lock and keys', 'Smoke detector'],
    other: ['Locker or storage', 'Balcony', 'Parking'],
  },
};

const item = (label) => ({ id: shortId(), label, condition: '', notes: '', photos: [] });

export function defaultRooms(lang, bedrooms = 2) {
  const x = L[lang === 'fr' ? 'fr' : 'en'];
  const room = (key, name, extra = [], base = true) => ({ id: shortId(), name, items: [...(base ? x.base : []), ...extra].map(item) });
  const rooms = [
    room('entry', x.rooms.entry, x.entry),
    room('kitchen', x.rooms.kitchen, x.kitchen),
    room('living', x.rooms.living),
  ];
  const n = Math.max(1, Math.min(6, Number(bedrooms) || 1));
  for (let i = 1; i <= n; i += 1) rooms.push(room('bedroom', n > 1 ? `${x.rooms.bedroom} ${i}` : x.rooms.bedroom, x.bedroom));
  rooms.push(room('bathroom', x.rooms.bathroom, x.bathroom));
  rooms.push(room('other', x.rooms.other, x.other, false));
  return rooms;
}

export const newItem = item;
export const newRoom = (name) => ({ id: shortId(), name, items: [] });
