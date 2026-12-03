import { VEHICLE_SPECS } from './catalog';
import { computeFare, promoDiscount, surgeMultiplier } from './fare';
import { MARKETS } from './markets';

const NG = MARKETS.NG;
const base = { market: NG, commissionBps: 1000, surge: 1 };

describe('computeFare', () => {
  it('prices a 10 km, 25 minute motorbike ride from the tariff, rounded up to the market step', () => {
    const f = computeFare({ ...base, tariff: VEHICLE_SPECS.MOTORCYCLE.tariff, distanceM: 10_000, durationS: 25 * 60 });
    // 200 + 70 x 10 + 5 x 25 = 1025, rounded up to the nearest 10 (NG)
    expect(f.fare).toBe(1030);
    expect(f.commission).toBe(103);
    expect(f.driverEarning + f.commission).toBe(f.fare);
  });

  it('never charges less than the minimum fare', () => {
    const f = computeFare({ ...base, tariff: VEHICLE_SPECS.CAR.tariff, distanceM: 300, durationS: 120 });
    expect(f.fare).toBe(VEHICLE_SPECS.CAR.tariff.minFare);
  });

  it('applies surge to the whole fare and reports how much it added', () => {
    const calm = computeFare({ ...base, tariff: VEHICLE_SPECS.CAR.tariff, distanceM: 8000, durationS: 1200 });
    const busy = computeFare({ ...base, tariff: VEHICLE_SPECS.CAR.tariff, distanceM: 8000, durationS: 1200, surge: 1.5 });
    expect(busy.fare).toBeGreaterThanOrEqual(Math.round(calm.fare * 1.5) - 10);
    expect(busy.surgeAmount).toBe(busy.fare - calm.fare);
    expect(calm.surgeAmount).toBe(0);
  });

  it('prices a long-haul trucking job sensibly (600 km, 10 hours)', () => {
    const f = computeFare({ ...base, tariff: VEHICLE_SPECS.LONG_HAUL.tariff, distanceM: 600_000, durationS: 10 * 3600 });
    expect(f.fare).toBe(50_000 + 1100 * 600 + 40 * 600); // base + per km + per minute
  });

  it('keeps driver earning plus commission equal to the fare at any size', () => {
    for (const km of [0.4, 3, 17.3, 250]) {
      const f = computeFare({ ...base, tariff: VEHICLE_SPECS.KEKE.tariff, distanceM: km * 1000, durationS: km * 150 });
      expect(f.driverEarning + f.commission).toBe(f.fare);
      expect(f.fare % NG.fareRounding).toBe(0);
    }
  });
});

describe('surgeMultiplier', () => {
  it.each([
    [0, 5, 1], [5, 5, 1], [3, 5, 1], // enough drivers
    [10, 5, 1.2], [20, 5, 1.5], [100, 5, 2], // grows with scarcity, capped
    [4, 0, 1], // nobody to attract: no surge
  ])('demand %i, supply %i -> %f', (d, s, expected) => {
    expect(surgeMultiplier(d, s, 2)).toBe(expected);
  });
});

describe('promoDiscount', () => {
  it('takes a percentage up to its cap, but never more than ORBIT’s own commission', () => {
    expect(promoDiscount({ type: 'PERCENT', value: 20, maxDiscount: 500 }, 2000, 200)).toBe(200);
    expect(promoDiscount({ type: 'PERCENT', value: 10, maxDiscount: null }, 1000, 100)).toBe(100);
    expect(promoDiscount({ type: 'PERCENT', value: 5, maxDiscount: null }, 1000, 100)).toBe(50);
  });
  it('handles flat discounts and never goes negative or above the fare', () => {
    expect(promoDiscount({ type: 'FLAT', value: 300, maxDiscount: null }, 1000, 500)).toBe(300);
    expect(promoDiscount({ type: 'FLAT', value: 300, maxDiscount: 100 }, 1000, 500)).toBe(100);
    expect(promoDiscount({ type: 'FLAT', value: 900, maxDiscount: null }, 400, 1000)).toBe(400);
  });
});

describe('fuel, driver minimum and loading', () => {
  const car = VEHICLE_SPECS.CAR;
  const run = (v: typeof car, price: number, km: number, kg: number | null = null) =>
    computeFare({ ...base, tariff: v.tariff, vehicle: v, fuel: { price, refPrice: 900 }, distanceM: km * 1000, durationS: km * 150, weightKg: kg });

  it('prices the distance with the live petrol price', () => {
    const at900 = run(car, 900, 20);
    const at1200 = run(car, 1200, 20);
    expect(at900.fuelAdjust).toBe(0);
    expect(at1200.fuelAdjust).toBe(Math.round((300 / car.kmPerL) * 20)); // 300 more per litre over 11 km/litre
    expect(at1200.fare).toBeGreaterThan(at900.fare);
    expect(run(car, 600, 20).fare).toBeLessThan(at900.fare);
  });

  it('never leaves the driver below their minimum, even on a short hop', () => {
    const f = run(car, 900, 1);
    expect(f.driverFloorApplied).toBe(true);
    expect(f.driverEarning).toBeGreaterThanOrEqual(2000);
    expect(run(VEHICLE_SPECS.MOTORCYCLE, 900, 1).driverEarning).toBeGreaterThanOrEqual(1000);
  });

  it('charges loading labour on heavy hauls by weight, and none on light vehicles', () => {
    const light = run(VEHICLE_SPECS.MOTORCYCLE, 900, 5, 10);
    expect(light.handling).toBe(0);
    const van = VEHICLE_SPECS.VAN;
    const small = run(van, 900, 10, 200).handling;
    const big = run(van, 900, 10, 1000).handling;
    expect(small).toBe(van.loading.base + Math.round((van.loading.perTonne * 200) / 1000));
    expect(big).toBeGreaterThan(small);
  });

  it('gives the same fare as before at the reference price', () => {
    const plain = computeFare({ ...base, tariff: car.tariff, distanceM: 20_000, durationS: 3000 });
    expect(run(car, 900, 20).fare).toBeGreaterThanOrEqual(plain.fare);
    expect(run(car, 900, 20).distanceFare).toBe(plain.distanceFare);
  });
});
