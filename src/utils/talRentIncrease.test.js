import { computeTalIncrease, talRateFor } from './talRentIncrease';

test('base rate only', () => {
  const r = computeTalIncrease({ rent: 1000, rate: 0.031 });
  expect(r.lines.base).toBeCloseTo(31);
  expect(r.newRent).toBeCloseTo(1031);
});

test('same example as the website calculator', () => {
  const r = computeTalIncrease({
    rent: 1250, buildingAnnualRent: 60000,
    taxesLast: 4450, taxesThis: 4740,
    insuranceLast: 3200, insuranceThis: 3650,
    majorWork: 12000, newServices: 0, rate: 0.031,
  });
  // share = 15000 / 60000 = 25%
  expect(r.share).toBeCloseTo(0.25);
  expect(r.lines.base).toBeCloseTo(38.75);
  expect(r.lines.taxes).toBeCloseTo(((290) - 4450 * 0.031) * 0.25 / 12);
  expect(r.lines.insurance).toBeCloseTo(((450) - 3200 * 0.031) * 0.25 / 12);
  expect(r.lines.majorWork).toBeCloseTo(12000 * 0.05 * 0.25 / 12);
});

test('a blank "this year" amount means no change in that cost', () => {
  const r = computeTalIncrease({ rent: 1000, taxesLast: 5000, taxesThis: '', rate: 0.031 });
  expect(r.lines.taxes).toBeCloseTo((0 - 5000 * 0.031) / 12);
});

test('unit share is capped at 100%', () => {
  const r = computeTalIncrease({ rent: 1000, buildingAnnualRent: 6000, rate: 0.031 });
  expect(r.share).toBe(1);
});

test('rate falls back to the latest known year', () => {
  expect(talRateFor(2026)).toEqual({ year: 2026, rate: 0.031, isEstimate: false });
  expect(talRateFor(2027).isEstimate).toBe(true);
  expect(talRateFor(2027).rate).toBe(0.031);
});
