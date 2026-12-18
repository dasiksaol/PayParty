import { Receipt } from './receipt.service';
import { PaymentRequest } from './payment.service';

export type ReceiptShow = 'all' | 'open' | 'settled' | 'mine';
export type ReceiptSort = 'newest' | 'oldest' | 'biggest';

export interface ReceiptFilter {
  search: string; // part of the title
  show: ReceiptShow;
  from: string; // 'yyyy-mm-dd' or ''
  to: string; // 'yyyy-mm-dd' or ''
  sort: ReceiptSort;
}

export const DEFAULT_FILTER: ReceiptFilter = { search: '', show: 'all', from: '', to: '', sort: 'newest' };

// A receipt is "open" while someone still has an unpaid or awaiting payment on it
export function isOpen(receipt: Receipt, payments: PaymentRequest[]): boolean {
  return payments.some((p) => p.receipt === receipt._id && p.status !== 'paid');
}

// Pure function: filter + sort receipts for the party page
export function filterReceipts(
  receipts: Receipt[],
  payments: PaymentRequest[],
  filter: ReceiptFilter,
  myMemberId: string,
): Receipt[] {
  const search = filter.search.trim().toLowerCase();
  const day = (r: Receipt) => r.date.slice(0, 10); // dates are stored as UTC midnight

  const list = receipts.filter((r) => {
    if (search && !r.title.toLowerCase().includes(search)) return false;
    if (filter.from && day(r) < filter.from) return false;
    if (filter.to && day(r) > filter.to) return false;
    switch (filter.show) {
      case 'open':
        return isOpen(r, payments);
      case 'settled':
        return !isOpen(r, payments);
      case 'mine':
        return r.payerId === myMemberId || r.shares.some((s) => s.memberId === myMemberId);
      default:
        return true;
    }
  });

  const byDate = (a: Receipt, b: Receipt) =>
    a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
  if (filter.sort === 'oldest') return list.sort(byDate);
  if (filter.sort === 'biggest') return list.sort((a, b) => b.totalCents - a.totalCents || byDate(b, a));
  return list.sort((a, b) => byDate(b, a)); // newest first
}
