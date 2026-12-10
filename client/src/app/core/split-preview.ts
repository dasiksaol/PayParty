import { formatCents } from './money';

export interface SplitInput {
  items: { amountCents: number; memberIds: string[] }[];
  fees: { amountCents: number }[];
  totalCents: number;
  payerId: string;
  memberOrder: string[]; // every member id, in join order
}

export type SplitPreview =
  | { ok: true; shares: Map<string, number>; itemsCents: number; feesCents: number; differenceCents: number }
  | { ok: false; message: string };

// Same rules as server/src/utils/split.js, so the preview matches what gets saved.
// The server still does the real calculation: this is only for showing the user.
export function previewSplit({ items, fees, totalCents, payerId, memberOrder }: SplitInput): SplitPreview {
  const shares = new Map<string, number>();
  const add = (id: string, cents: number) => shares.set(id, (shares.get(id) ?? 0) + cents);

  // 1. Items: split evenly, leftover cents to the payer (or join order)
  let itemsCents = 0;
  for (const item of items) {
    itemsCents += item.amountCents;
    const n = item.memberIds.length;
    const base = Math.floor(item.amountCents / n);
    const leftover = item.amountCents - base * n;

    item.memberIds.forEach((id) => add(id, base));

    if (leftover > 0) {
      if (item.memberIds.includes(payerId)) {
        add(payerId, leftover);
      } else {
        memberOrder
          .filter((id) => item.memberIds.includes(id))
          .slice(0, leftover)
          .forEach((id) => add(id, 1));
      }
    }
  }

  // 2. Fees: in proportion to each person's item subtotal
  const feesCents = fees.reduce((sum, f) => sum + f.amountCents, 0);
  if (feesCents > 0) {
    let given = 0;
    for (const [id, subtotal] of [...shares]) {
      const part = Math.floor((feesCents * subtotal) / itemsCents);
      add(id, part);
      given += part;
    }
    add(payerId, feesCents - given);
  }

  // 3. Compare with the receipt total (payer absorbs up to 2 cents)
  const differenceCents = totalCents - (itemsCents + feesCents);
  if (Math.abs(differenceCents) > 2) {
    return {
      ok: false,
      message: `Items and fees add up to ${formatCents(itemsCents + feesCents)}, but the receipt total is ${formatCents(totalCents)}.`,
    };
  }
  if (differenceCents !== 0) add(payerId, differenceCents);

  return { ok: true, shares, itemsCents, feesCents, differenceCents };
}