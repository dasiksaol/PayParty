const { planSettle } = require('../src/utils/settle');

// A = Cole, B = Sean, C = Maya
const req = (id, receipt, memberId, payerId, status = 'unpaid') => ({ id, receipt, memberId, payerId, status });
const requests = [
  req(1, 'r1', 'B', 'A'), // Sean owes Cole
  req(2, 'r2', 'B', 'A', 'awaiting'), // Sean owes Cole, says he sent it
  req(3, 'r3', 'B', 'A', 'paid'), // already paid
  req(4, 'r4', 'A', 'B'), // Cole owes Sean (netted in balances)
  req(5, 'r1', 'C', 'A'), // Maya owes Cole: not part of Sean/Cole
];
const ids = (plan) => plan.map((p) => [p.request.id, p.status]);

test('the person owed settles everything both ways as paid', () => {
  const plan = planSettle({ requests, from: 'B', to: 'A', actor: { me: 'A' } });
  expect(ids(plan)).toEqual([[1, 'paid'], [2, 'paid'], [4, 'paid']]);
});

test('the person who owes marks their debts as sent and the other way as paid', () => {
  const plan = planSettle({ requests, from: 'B', to: 'A', actor: { me: 'B' } });
  expect(ids(plan)).toEqual([[1, 'awaiting'], [4, 'paid']]);
});

test('picking receipts only touches those receipts, one way', () => {
  const plan = planSettle({ requests, from: 'B', to: 'A', receiptIds: ['r2'], actor: { me: 'A' } });
  expect(ids(plan)).toEqual([[2, 'paid']]);
});

test('a mod can settle for others', () => {
  const plan = planSettle({ requests, from: 'C', to: 'A', actor: { me: 'B', isManager: true } });
  expect(ids(plan)).toEqual([[5, 'paid']]);
});

test('someone else gets 403', () => {
  expect(() => planSettle({ requests, from: 'B', to: 'A', actor: { me: 'C' } })).toThrow(/Only the two people/);
});

// ----- Custom amounts -----
const { planAmount } = require('../src/utils/settle');
const r2 = (id, memberId, payerId, amountCents, createdAt, extra = {}) =>
  ({ _id: String(id), id, memberId, payerId, amountCents, createdAt, status: 'unpaid', paidCents: 0, ...extra });
const steps = (plan) => plan.map((p) => [p.request.id, p.status || `+${p.addCents}`]);

describe('planAmount', () => {
  const owes = [
    r2(1, 'B', 'A', 1500, '2026-12-01'),
    r2(2, 'B', 'A', 2400, '2026-12-05'),
    r2(3, 'B', 'A', 900, '2026-12-09'),
  ];

  test('pays the oldest receipts first and partly covers the next one', () => {
    expect(steps(planAmount({ requests: owes, from: 'B', to: 'A', amountCents: 2000 }))).toEqual([
      [1, 'paid'],
      [2, '+500'],
    ]);
  });

  test('counts what was already partly paid', () => {
    const list = [{ ...owes[0], paidCents: 1000 }, owes[1]];
    expect(steps(planAmount({ requests: list, from: 'B', to: 'A', amountCents: 600 }))).toEqual([
      [1, 'paid'],
      [2, '+100'],
    ]);
  });

  test('refuses more than what is owed', () => {
    expect(() => planAmount({ requests: owes, from: 'B', to: 'A', amountCents: 4801 })).toThrow(/more than/);
    expect(() => planAmount({ requests: owes, from: 'B', to: 'A', amountCents: 0 })).toThrow(/at least/);
  });

  test('paying exactly the netted balance settles both ways', () => {
    const list = [...owes, r2(4, 'A', 'B', 800, '2026-12-02')];
    // B owes A 4800, A owes B 800 -> net 4000
    expect(steps(planAmount({ requests: list, from: 'B', to: 'A', amountCents: 4000 }))).toEqual([
      [1, 'paid'],
      [2, 'paid'],
      [3, 'paid'],
      [4, 'paid'],
    ]);
  });
});
