/**
 * Work out who still owes whom in a party.
 * requests:    payment requests [{ memberId, payerId, amountCents, status, ... }]
 * memberOrder: every member id of the party, in join order
 * Only "unpaid" and "awaiting" count as still owed ("awaiting" isn't confirmed yet).
 */
function computeBalances(requests, memberOrder) {
  const owed = new Map(); // "from>to" -> cents still owed
  const key = (from, to) => `${from}>${to}`;
  let paidCents = 0;
  let outstandingCents = 0;

  for (const r of requests) {
    if (r.status === 'paid') {
      paidCents += r.amountCents;
      continue;
    }
    outstandingCents += r.amountCents;
    const k = key(String(r.memberId), String(r.payerId));
    owed.set(k, (owed.get(k) || 0) + r.amountCents);
  }

  // Net each pair once: if A owes B $10 and B owes A $4, show "A owes B $6"
  const debts = [];
  for (let i = 0; i < memberOrder.length; i++) {
    for (let j = i + 1; j < memberOrder.length; j++) {
      const a = memberOrder[i];
      const b = memberOrder[j];
      const net = (owed.get(key(a, b)) || 0) - (owed.get(key(b, a)) || 0);
      if (net > 0) debts.push({ from: a, to: b, amountCents: net });
      if (net < 0) debts.push({ from: b, to: a, amountCents: -net });
    }
  }
  debts.sort((x, y) => y.amountCents - x.amountCents); // biggest first

  // Totals per member (after netting)
  const members = memberOrder.map((id) => {
    const owesCents = debts.filter((d) => d.from === id).reduce((s, d) => s + d.amountCents, 0);
    const owedCents = debts.filter((d) => d.to === id).reduce((s, d) => s + d.amountCents, 0);
    return { memberId: id, owesCents, owedCents, netCents: owedCents - owesCents };
  });

  return { debts, members, paidCents, outstandingCents };
}

module.exports = { computeBalances };