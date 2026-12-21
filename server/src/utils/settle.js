// "Settle up": pay off what one member owes another in one go.
// Pure function (no database) so it is easy to test.
//
// requests:   every payment request of the party
// from, to:   member ids. "from" owes "to" (as shown in Balances)
// receiptIds: optional. Only settle these receipts (from -> to only).
//             Without it, everything open between the two is settled, both ways,
//             because Balances nets the two directions into one amount.
// actor:      { isManager, me } where me is the caller's member id (or null)
//
// Returns [{ request, status }]: the new status for each request that changes.
const OPEN = ['unpaid', 'awaiting'];

function planSettle({ requests, from, to, receiptIds, actor }) {
  const id = (v) => String(v);
  const picked = receiptIds ? new Set(receiptIds.map(id)) : null;

  const forward = requests.filter(
    (r) =>
      OPEN.includes(r.status) &&
      id(r.memberId) === id(from) &&
      id(r.payerId) === id(to) &&
      (!picked || picked.has(id(r.receipt))),
  );
  const reverse = picked
    ? []
    : requests.filter(
        (r) => OPEN.includes(r.status) && id(r.memberId) === id(to) && id(r.payerId) === id(from),
      );

  const me = actor.me ? id(actor.me) : null;
  const plan = [];

  if (actor.isManager || me === id(to)) {
    // The person who is owed (or a mod/owner) confirms: everything becomes paid
    for (const r of [...forward, ...reverse]) plan.push({ request: r, status: 'paid' });
  } else if (me === id(from)) {
    // The person who owes says they sent it: their debts wait for confirmation.
    // What the other person owed them is covered by the net payment, so it is paid.
    for (const r of forward) if (r.status === 'unpaid') plan.push({ request: r, status: 'awaiting' });
    for (const r of reverse) plan.push({ request: r, status: 'paid' });
  } else {
    const err = new Error('Only the two people involved, a mod or the owner can settle this');
    err.statusCode = 403;
    throw err;
  }
  return plan;
}


// ---------------------------------------------------------------------------
// Custom amount: apply amountCents to what "from" owes "to", oldest receipt first.
// Returns [{ request, status: 'paid' }] for requests that become fully paid and
// [{ request, addCents }] for the one that is only partly covered.
// If the amount is exactly the netted balance (and "to" also owes "from"),
// everything between the two is settled both ways, same as "Mark all paid".
const left = (r) => r.amountCents - (r.paidCents || 0);

function owedBetween(requests, from, to) {
  const id = (v) => String(v);
  return requests
    .filter((r) => OPEN.includes(r.status) && id(r.memberId) === id(from) && id(r.payerId) === id(to))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || id(a._id).localeCompare(id(b._id)));
}

function planAmount({ requests, from, to, amountCents }) {
  const forward = owedBetween(requests, from, to);
  const reverse = owedBetween(requests, to, from);
  const forwardLeft = forward.reduce((s, r) => s + left(r), 0);
  const reverseLeft = reverse.reduce((s, r) => s + left(r), 0);

  if (!Number.isInteger(amountCents) || amountCents < 1) {
    throw Object.assign(new Error('Enter an amount of at least $0.01'), { statusCode: 400 });
  }
  if (reverseLeft > 0 && amountCents === forwardLeft - reverseLeft) {
    return [...forward, ...reverse].map((request) => ({ request, status: 'paid' }));
  }
  if (amountCents > forwardLeft) {
    const max = (forwardLeft / 100).toFixed(2);
    throw Object.assign(new Error(`That's more than what is owed ($${max})`), { statusCode: 400 });
  }

  const plan = [];
  let rest = amountCents;
  for (const request of forward) {
    if (rest === 0) break;
    const need = left(request);
    if (rest >= need) {
      plan.push({ request, status: 'paid' });
      rest -= need;
    } else {
      plan.push({ request, addCents: rest });
      rest = 0;
    }
  }
  return plan;
}

// Apply a plan from planSettle / planAmount to the database documents
async function applyPlan(plan) {
  for (const step of plan) {
    const r = step.request;
    if (step.status) {
      r.status = step.status;
      r.history.push({ status: step.status });
    } else {
      r.paidCents = (r.paidCents || 0) + step.addCents;
    }
    await r.save();
  }
}

// "Call it even": a and b owe each other the exact same amount, so no money moves.
// Either of them (or a mod/owner) can close every open request between them as paid.
function planEven({ requests, a, b, actor }) {
  const me = actor.me ? String(actor.me) : null;
  if (!actor.isManager && me !== String(a) && me !== String(b)) {
    throw Object.assign(new Error('Only the two people involved, a mod or the owner can do that'), { statusCode: 403 });
  }
  const forward = owedBetween(requests, a, b);
  const reverse = owedBetween(requests, b, a);
  const forwardLeft = forward.reduce((s, r) => s + left(r), 0);
  const reverseLeft = reverse.reduce((s, r) => s + left(r), 0);
  if (forwardLeft === 0 || forwardLeft !== reverseLeft) {
    throw Object.assign(new Error("You two aren't exactly even right now"), { statusCode: 400 });
  }
  return [...forward, ...reverse].map((request) => ({ request, status: 'paid' }));
}

module.exports = { planSettle, planAmount, planEven, owedBetween, applyPlan };
