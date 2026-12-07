// Rent increase calculation, Tribunal administratif du logement (TAL) method,
// the same formula as the free calculator on praedium.pro/tools.
//
// Update every January when the TAL publishes the new base rate (and update
// assets/tools.js on the website at the same time).
export const TAL_BASE_RATES = {
  2026: 0.031,
};
// Share of the cost of major repairs or improvements recoverable per year.
export const TAL_MAJOR_WORK_RATE = 0.05;

// The rate for the year the new rent starts. Until the TAL publishes that
// year's rate, the latest known one is used and `isEstimate` is true.
export function talRateFor(year) {
  if (TAL_BASE_RATES[year] !== undefined) return { year, rate: TAL_BASE_RATES[year], isEstimate: false };
  const known = Object.keys(TAL_BASE_RATES).map(Number).sort((a, b) => a - b);
  const latest = known.filter((y) => y <= year).pop() || known[known.length - 1];
  return { year: latest, rate: TAL_BASE_RATES[latest], isEstimate: true };
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// All amounts in dollars. Taxes = municipal + school taxes of the whole
// building (the TAL lists them separately, but the formula is the same for
// each, so adding them gives the same result).
// buildingAnnualRent: yearly rent of every unit in the building, used to
// work out this unit's share of building costs.
export function computeTalIncrease({
  rent,
  buildingAnnualRent,
  taxesLast,
  taxesThis,
  insuranceLast,
  insuranceThis,
  majorWork,
  newServices,
  rate,
}) {
  const monthly = num(rent);
  const annual = monthly * 12;
  const total = num(buildingAnnualRent);
  const share = total > 0 ? Math.min(1, annual / total) : 1;
  const adjust = (oldValue, newValue) => {
    const o = num(oldValue);
    const n = newValue === '' || newValue === null || newValue === undefined ? o : num(newValue);
    if (o <= 0) return 0;
    return ((n - o) - o * rate) * share / 12;
  };
  const lines = {
    base: monthly * rate,
    taxes: adjust(taxesLast, taxesThis),
    insurance: adjust(insuranceLast, insuranceThis),
    majorWork: num(majorWork) * TAL_MAJOR_WORK_RATE * share / 12,
    services: num(newServices) * share / 12,
  };
  const increase = Object.values(lines).reduce((a, b) => a + b, 0);
  return {
    share,
    lines,
    increase,
    newRent: monthly + increase,
    percent: monthly > 0 ? increase / monthly : 0,
  };
}
