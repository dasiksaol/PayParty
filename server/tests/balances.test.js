const { computeBalances } = require('../src/utils/balances');

const order = ['cole', 'sean', 'sam'];
const req = (memberId, payerId, amountCents, status = 'unpaid') => ({ memberId, payerId, amountCents, status });

describe('computeBalances', () => {
  test('adds up what each person still owes', () => {
    const result = computeBalances([req('sean', 'cole', 3104), req('sean', 'cole', 719)], order);
    expect(result.debts).toEqual([{ from: 'sean', to: 'cole', amountCents: 3823 }]);
    expect(result.outstandingCents).toBe(3823);
    expect(result.paidCents).toBe(0);
  });

  test('paid requests no longer count as owed', () => {
    const result = computeBalances([req('sean', 'cole', 3104), req('sean', 'cole', 719, 'paid')], order);
    expect(result.debts).toEqual([{ from: 'sean', to: 'cole', amountCents: 3104 }]);
    expect(result.paidCents).toBe(719);
  });

  test('awaiting requests still count as owed (not confirmed yet)', () => {
    const result = computeBalances([req('sean', 'cole', 500, 'awaiting')], order);
    expect(result.debts).toEqual([{ from: 'sean', to: 'cole', amountCents: 500 }]);
  });

  test('debts between the same two people are netted', () => {
    const result = computeBalances([req('sean', 'cole', 1000), req('cole', 'sean', 400)], order);
    expect(result.debts).toEqual([{ from: 'sean', to: 'cole', amountCents: 600 }]);
  });

  test('member totals match the debts', () => {
    const result = computeBalances([req('sean', 'cole', 1000), req('sam', 'sean', 250)], order);
    const sean = result.members.find((m) => m.memberId === 'sean');
    expect(sean).toEqual({ memberId: 'sean', owesCents: 1000, owedCents: 250, netCents: -750 });
  });

  test('everyone settled up gives no debts', () => {
    const result = computeBalances([req('sean', 'cole', 1000, 'paid')], order);
    expect(result.debts).toEqual([]);
    expect(result.members.every((m) => m.netCents === 0)).toBe(true);
  });
});
test('partly paid requests only count what is left', () => {
  const { computeBalances } = require('../src/utils/balances');
  const result = computeBalances(
    [{ memberId: 'B', payerId: 'A', amountCents: 2400, paidCents: 500, status: 'unpaid' }],
    ['A', 'B'],
  );
  expect(result.debts).toEqual([{ from: 'B', to: 'A', amountCents: 1900 }]);
  expect(result.paidCents).toBe(500);
  expect(result.outstandingCents).toBe(1900);
});

test('people who owe each other the same amount show up as "even", not as a debt', () => {
  const result = computeBalances([req('sean', 'cole', 1500), req('cole', 'sean', 1000), req('cole', 'sean', 500)], order);
  expect(result.debts).toEqual([]);
  expect(result.evens).toEqual([{ a: 'cole', b: 'sean', amountCents: 1500 }]);
});
