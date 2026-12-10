const AppError = require('./AppError');

/**
 * Work out how many cents each member owes for one receipt.
 * items:       [{ amountCents, memberIds: [id, ...] }]
 * fees:        [{ amountCents }]
 * totalCents:  the total printed on the receipt
 * payerId:     the member who paid the bill
 * memberOrder: every member id of the party, in the order they joined
 * Returns:     [{ memberId, amountCents }] and the amounts add up to totalCents exactly
 */
function computeShares({ items, fees, totalCents, payerId, memberOrder }) {
  const shares = new Map();
  const add = (id, cents) => shares.set(id, (shares.get(id) || 0) + cents);

  // 1. Items: split evenly, then hand out the leftover cents
  let itemsTotal = 0;
  for (const item of items) {
    itemsTotal += item.amountCents;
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

  // 2. Fees: split in proportion to each person's item subtotal
  const feeTotal = fees.reduce((sum, f) => sum + f.amountCents, 0);
  if (feeTotal > 0) {
    const subtotals = [...shares];
    let given = 0;
    for (const [id, subtotal] of subtotals) {
      const part = Math.floor((feeTotal * subtotal) / itemsTotal);
      add(id, part);
      given += part;
    }
    add(payerId, feeTotal - given); // leftover fee cents go to the payer
  }

  // 3. Compare with the total printed on the receipt
  const difference = totalCents - (itemsTotal + feeTotal);
  if (Math.abs(difference) > 2) {
    const sum = ((itemsTotal + feeTotal) / 100).toFixed(2);
    const total = (totalCents / 100).toFixed(2);
    throw new AppError(`Items and fees add up to $${sum}, but the receipt total is $${total}`, 400);
  }
  if (difference !== 0) add(payerId, difference);

  return [...shares].map(([memberId, amountCents]) => ({ memberId, amountCents }));
}

module.exports = { computeShares };