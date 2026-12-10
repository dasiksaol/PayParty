const { computeShares } = require('../src/utils/split');

// Short member ids are fine here: computeShares only compares strings
const order = ['cole', 'sean', 'sam'];
const sum = (shares) => shares.reduce((total, s) => total + s.amountCents, 0);
const shareOf = (shares, id) => shares.find((s) => s.memberId === id)?.amountCents ?? 0;

describe('computeShares', () => {
  test('splits an item evenly and gives leftover cents to the payer', () => {
    const shares = computeShares({
      items: [{ amountCents: 1000, memberIds: ['cole', 'sean', 'sam'] }],
      fees: [],
      totalCents: 1000,
      payerId: 'cole',
      memberOrder: order,
    });
    expect(shareOf(shares, 'cole')).toBe(334);
    expect(shareOf(shares, 'sean')).toBe(333);
    expect(shareOf(shares, 'sam')).toBe(333);
  });

  test('if the payer is not on the item, leftover cents go in join order', () => {
    const shares = computeShares({
      items: [{ amountCents: 1001, memberIds: ['sean', 'sam'] }],
      fees: [],
      totalCents: 1001,
      payerId: 'cole',
      memberOrder: order,
    });
    expect(shareOf(shares, 'sean')).toBe(501); // sean joined before sam
    expect(shareOf(shares, 'sam')).toBe(500);
  });

  test('splits fees in proportion to what each person ordered', () => {
    const shares = computeShares({
      items: [
        { amountCents: 3000, memberIds: ['cole', 'sean', 'sam'] },
        { amountCents: 1550, memberIds: ['cole', 'sean'] },
      ],
      fees: [{ amountCents: 300 }],
      totalCents: 4850,
      payerId: 'cole',
      memberOrder: order,
    });
    expect(shares).toEqual([
      { memberId: 'cole', amountCents: 1893 },
      { memberId: 'sean', amountCents: 1892 },
      { memberId: 'sam', amountCents: 1065 },
    ]);
  });

  test('the payer absorbs a difference of up to 2 cents', () => {
    const shares = computeShares({
      items: [{ amountCents: 1000, memberIds: ['cole', 'sean'] }],
      fees: [],
      totalCents: 1002,
      payerId: 'cole',
      memberOrder: order,
    });
    expect(shareOf(shares, 'cole')).toBe(502);
    expect(sum(shares)).toBe(1002);
  });

  test('rejects a receipt that is more than 2 cents off with a 400', () => {
    expect(() =>
      computeShares({
        items: [{ amountCents: 1000, memberIds: ['cole'] }],
        fees: [],
        totalCents: 1003,
        payerId: 'cole',
        memberOrder: order,
      })
    ).toThrow(expect.objectContaining({ statusCode: 400 }));
  });

  test('shares always add up to the total (100 random receipts)', () => {
    for (let run = 0; run < 100; run++) {
      const items = Array.from({ length: 1 + (run % 4) }, (_, i) => ({
        amountCents: 1 + ((run * 37 + i * 101) % 5000),
        memberIds: order.filter((_, j) => (run + i + j) % 2 === 0 || j === 0),
      }));
      const fees = [{ amountCents: (run * 13) % 700 }];
      const exact = items.reduce((t, i) => t + i.amountCents, 0) + fees[0].amountCents;
      const totalCents = exact + ((run % 5) - 2); // -2 .. +2 cents off

      const shares = computeShares({ items, fees, totalCents, payerId: 'sean', memberOrder: order });
      expect(sum(shares)).toBe(totalCents);
    }
  });
});