import { DEFAULT_FILTER, filterReceipts } from './receipt-filter';
import { Receipt } from './receipt.service';
import { PaymentRequest } from './payment.service';

const receipt = (_id: string, title: string, date: string, totalCents: number, payerId = 'A', shares = ['A', 'B']) =>
  ({
    _id, title, date: `${date}T00:00:00.000Z`, totalCents, payerId,
    shares: shares.map((memberId) => ({ memberId, amountCents: 1 })),
    createdAt: `${date}T10:00:00.000Z`,
  }) as Receipt;
const pay = (receipt: string, status: string) => ({ receipt, status }) as PaymentRequest;

const receipts = [
  receipt('1', 'Sushi', '2026-12-01', 7200),
  receipt('2', 'Pizza night', '2026-12-10', 3000, 'B', ['B', 'C']),
  receipt('3', 'Groceries', '2026-11-20', 9000),
];
const payments = [pay('1', 'paid'), pay('2', 'unpaid'), pay('3', 'awaiting')];
const titles = (list: Receipt[]) => list.map((r) => r.title);

describe('filterReceipts', () => {
  it('sorts newest first by default', () => {
    expect(titles(filterReceipts(receipts, payments, DEFAULT_FILTER, 'A'))).toEqual(['Pizza night', 'Sushi', 'Groceries']);
  });
  it('sorts oldest first and biggest first', () => {
    expect(titles(filterReceipts(receipts, payments, { ...DEFAULT_FILTER, sort: 'oldest' }, 'A'))[0]).toBe('Groceries');
    expect(titles(filterReceipts(receipts, payments, { ...DEFAULT_FILTER, sort: 'biggest' }, 'A'))[0]).toBe('Groceries');
  });
  it('filters by date range (inclusive)', () => {
    const f = { ...DEFAULT_FILTER, from: '2026-12-01', to: '2026-12-01' };
    expect(titles(filterReceipts(receipts, payments, f, 'A'))).toEqual(['Sushi']);
  });
  it('filters open, settled, mine and search', () => {
    expect(titles(filterReceipts(receipts, payments, { ...DEFAULT_FILTER, show: 'settled' }, 'A'))).toEqual(['Sushi']);
    expect(titles(filterReceipts(receipts, payments, { ...DEFAULT_FILTER, show: 'open' }, 'A'))).toEqual(['Pizza night', 'Groceries']);
    expect(titles(filterReceipts(receipts, payments, { ...DEFAULT_FILTER, show: 'mine' }, 'A'))).toEqual(['Sushi', 'Groceries']);
    expect(titles(filterReceipts(receipts, payments, { ...DEFAULT_FILTER, search: 'PIZ' }, 'A'))).toEqual(['Pizza night']);
  });
});
