import { buildListingKit, kitDate, kitMoney } from './listingKit';

const listing = {
  slug: 'abc123', rent: 125000, rooms: '4 1/2', bedrooms: 2, bathrooms: 1, available_date: '2026-07-01',
  included: ['heating', 'hot_water'], pets: 'no', smoking_allowed: false, description: 'Lumineux.',
};

test('French ad: title, Quebec formats and link', () => {
  const kit = buildListingKit(listing, 'fr', 'Saint-Constant');
  expect(kit.title).toBe('4½ à louer — Saint-Constant — 1 250 $/mois'.replace(/ (?=250)/, ' '));
  expect(kit.body).toContain('Disponible : 1er juillet 2026');
  expect(kit.body).toContain('Inclus : chauffage, eau chaude');
  expect(kit.body).toContain('Non-fumeur');
  expect(kit.body).toContain('/l/abc123');
});

test('English ad', () => {
  const kit = buildListingKit(listing, 'en', 'Saint-Constant');
  expect(kit.title).toBe('4½ for rent — Saint-Constant — $1,250/month');
  expect(kit.body).toContain('Available: July 1, 2026');
  expect(kit.body).toContain('No pets');
});

test('titles stay within Kijiji’s 64 characters', () => {
  const kit = buildListingKit(listing, 'fr', 'Saint-Jean-sur-Richelieu, secteur Iberville, près du pont');
  expect(kit.title.length).toBeLessThanOrEqual(64);
});

test('helpers', () => {
  expect(kitDate('2026-03-15', 'fr')).toBe('15 mars 2026');
  expect(kitMoney(99900, 'en')).toBe('$999');
});
