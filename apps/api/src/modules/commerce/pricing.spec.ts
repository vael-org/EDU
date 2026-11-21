import { priceIn, splitRevenue } from './pricing';

describe('pricing', () => {
  it('splits 30% to the platform', () => {
    expect(splitRevenue(1999, 3000)).toEqual({ platformFee: 599, instructorShare: 1400 });
    expect(splitRevenue(45000, 3000)).toEqual({ platformFee: 13500, instructorShare: 31500 });
  });
  it('never loses a cent to rounding', () => {
    for (const amount of [1, 7, 333, 1999, 99999]) {
      const s = splitRevenue(amount, 2750);
      expect(s.platformFee + s.instructorShare).toBe(amount);
    }
  });
  it('prices a course in euro cents', () => {
    expect(priceIn({ priceEur: 4900 })).toBe(4900);
  });
});
