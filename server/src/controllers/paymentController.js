const PaymentRequest = require('../models/PaymentRequest');
const AppError = require('../utils/AppError');
const { computeBalances } = require('../utils/balances');
const { loadParty, same } = require('../utils/access');
const Settlement = require('../models/Settlement');
const { planSettle, planAmount, planEven, applyPlan } = require('../utils/settle');
const Receipt = require('../models/Receipt');
const { logActivity, nameOf, money } = require('../utils/activity');

const STATUS_WORDS = { paid: 'paid', awaiting: 'sent', unpaid: 'unpaid' };

// Which status changes are allowed
const NEXT = {
  unpaid: ['awaiting', 'paid'], // they say they sent it, or you got cash in hand
  awaiting: ['paid', 'unpaid'], // confirm it arrived, or reject it
  paid: ['unpaid'], // undo a mistake
};

exports.listPayments = async (req, res) => {
  const { party } = await loadParty(req.params.partyId, req.user);
  const filter = { party: party._id };
  if (req.query.receipt) filter.receipt = String(req.query.receipt);

  const payments = await PaymentRequest.find(filter).sort({ createdAt: 1 });
  res.json(payments);
};

exports.updatePaymentStatus = async (req, res) => {
  const { party, isManager, me } = await loadParty(req.params.partyId, req.user);
  const payment = await PaymentRequest.findOne({ _id: req.params.paymentId, party: party._id });
  if (!payment) throw new AppError('Payment request not found', 404);

  const status = String(req.body?.status ?? '');
  if (!PaymentRequest.STATUSES.includes(status)) {
    throw new AppError('Status must be unpaid, awaiting or paid', 400);
  }
  if (!NEXT[payment.status].includes(status)) {
    throw new AppError(`A payment can't go from ${payment.status} to ${status}`, 400);
  }

  // Who may change it:
  //  - the owner or a mod, and the person who is owed (the payer): any allowed change
  //  - the person who owes: only "I sent it" (unpaid -> awaiting) or take it back (awaiting -> unpaid)
  const isPayer = me && same(payment.payerId, me._id);
  const isDebtor = me && same(payment.memberId, me._id);
  const debtorMove =
    (payment.status === 'unpaid' && status === 'awaiting') ||
    (payment.status === 'awaiting' && status === 'unpaid');
  if (!(isManager || isPayer || (isDebtor && debtorMove))) {
    throw new AppError('Only the person who is owed, a mod or the owner can do that', 403);
  }

  payment.status = status;
  payment.history.push({ status });
  await payment.save();
  const receipt = await Receipt.findById(payment.receipt).select('title');
  await logActivity(
    party,
    req.user,
    `marked ${nameOf(party, payment.memberId)}'s ${money(payment.amountCents)} for "${receipt?.title ?? 'a receipt'}" as ${STATUS_WORDS[status]}`,
  );
  res.json(payment);
};

// POST /parties/:partyId/payments/settle  { from, to, receiptIds? | amountCents? }
// Pay toward what "from" owes "to" in one go:
//  - nothing extra: everything between the two (both ways, like Balances shows it)
//  - receiptIds:    only those receipts
//  - amountCents:   a custom amount, applied to the oldest receipts first
exports.settle = async (req, res) => {
  const { party, isManager, me } = await loadParty(req.params.partyId, req.user);
  const from = String(req.body?.from ?? '');
  const to = String(req.body?.to ?? '');
  const isMember = (memberId) => party.members.some((m) => same(m._id, memberId));
  if (!isMember(from) || !isMember(to) || from === to) {
    throw new AppError('Pick two different members of this party', 400);
  }

  const requests = await PaymentRequest.find({ party: party._id });
  const meId = me ? String(me._id) : null;
  const confirms = isManager || meId === to; // the person owed (or a mod/owner)

  // ----- Call it even (same amount both ways, no money moves) -----
  if (req.body?.even === true) {
    const plan = run(() => planEven({ requests, a: from, b: to, actor: { isManager, me: meId } }));
    await applyPlan(plan);
    await logActivity(party, req.user, `called it even between ${nameOf(party, from)} and ${nameOf(party, to)}`);
    return sendState(res, party, plan.length);
  }

  // ----- Custom amount -----
  if (req.body?.amountCents !== undefined) {
    if (!confirms && meId !== from) {
      throw new AppError('Only the two people involved, a mod or the owner can do that', 403);
    }
    const amountCents = Number(req.body.amountCents);
    const plan = run(() => planAmount({ requests, from, to, amountCents }));

    const settlement = new Settlement({ party: party._id, from, to, amountCents, createdBy: req.user._id });
    if (confirms) {
      await applyPlan(plan);
      settlement.status = 'confirmed';
      settlement.confirmedAt = new Date();
    }
    await settlement.save(); // pending until the person owed confirms it
    await logActivity(
      party,
      req.user,
      confirms
        ? `recorded ${nameOf(party, from)} paying ${nameOf(party, to)} ${money(amountCents)}`
        : `said ${nameOf(party, from)} sent ${nameOf(party, to)} ${money(amountCents)}`,
    );
    return sendState(res, party, confirms ? plan.length : 0);
  }

  // ----- Everything, or picked receipts -----
  let receiptIds;
  if (req.body?.receiptIds !== undefined) {
    if (!Array.isArray(req.body.receiptIds) || req.body.receiptIds.length === 0) {
      throw new AppError('Pick at least one receipt', 400);
    }
    receiptIds = req.body.receiptIds.map(String);
  }
  const plan = run(() => planSettle({ requests, from, to, receiptIds, actor: { isManager, me: meId } }));
  if (plan.length === 0) throw new AppError('Nothing left to settle', 400);
  await applyPlan(plan);
  const what = receiptIds ? `${receiptIds.length} picked receipt${receiptIds.length === 1 ? '' : 's'}` : 'everything';
  await logActivity(
    party,
    req.user,
    confirms
      ? `settled ${what} ${nameOf(party, from)} owed ${nameOf(party, to)}`
      : `said ${nameOf(party, from)} sent ${nameOf(party, to)} ${what} owed`,
  );
  sendState(res, party, plan.length);
};

// POST /parties/:partyId/payments/settlements/:settlementId/confirm  (person owed, mod, owner)
// POST /parties/:partyId/payments/settlements/:settlementId/reject   (same people)
// DELETE /parties/:partyId/payments/settlements/:settlementId        (whoever sent it, while pending)
async function loadPending(req) {
  const ctx = await loadParty(req.params.partyId, req.user);
  const settlement = await Settlement.findOne({ _id: req.params.settlementId, party: ctx.party._id });
  if (!settlement) throw new AppError('Payment not found', 404);
  if (settlement.status !== 'pending') throw new AppError('This payment was already handled', 409);
  const meId = ctx.me ? String(ctx.me._id) : null;
  return { ...ctx, settlement, confirms: ctx.isManager || meId === String(settlement.to), meId };
}

exports.confirmSettlement = async (req, res) => {
  const { party, settlement, confirms } = await loadPending(req);
  if (!confirms) throw new AppError('Only the person who got the money, a mod or the owner can confirm', 403);

  const requests = await PaymentRequest.find({ party: party._id });
  const plan = run(() =>
    planAmount({ requests, from: settlement.from, to: settlement.to, amountCents: settlement.amountCents }),
  );
  await applyPlan(plan);
  settlement.status = 'confirmed';
  settlement.confirmedAt = new Date();
  await settlement.save();
  await logActivity(party, req.user, `confirmed ${money(settlement.amountCents)} from ${nameOf(party, settlement.from)} to ${nameOf(party, settlement.to)}`);
  sendState(res, party, plan.length);
};

exports.rejectSettlement = async (req, res) => {
  const { party, settlement, confirms } = await loadPending(req);
  if (!confirms) throw new AppError('Only the person who got the money, a mod or the owner can reject', 403);
  settlement.status = 'rejected';
  await settlement.save();
  await logActivity(party, req.user, `rejected ${money(settlement.amountCents)} from ${nameOf(party, settlement.from)} (never arrived)`);
  sendState(res, party, 0);
};

exports.cancelSettlement = async (req, res) => {
  const { party, settlement, isManager, meId } = await loadPending(req);
  const mine = same(settlement.createdBy, req.user._id) || meId === String(settlement.from);
  if (!(mine || isManager)) throw new AppError('Only the person who sent it can take it back', 403);
  await settlement.deleteOne();
  await logActivity(party, req.user, `took back ${money(settlement.amountCents)} sent to ${nameOf(party, settlement.to)}`);
  sendState(res, party, 0);
};

// Turn a planning error into the right HTTP error
function run(fn) {
  try {
    return fn();
  } catch (err) {
    throw new AppError(err.message, err.statusCode || 400);
  }
}

// After any settle action, send back the fresh payments so the page can redraw
async function sendState(res, party, updated) {
  const payments = await PaymentRequest.find({ party: party._id }).sort({ createdAt: 1 });
  res.json({ updated, payments });
}

exports.getBalances = async (req, res) => {
  const { party } = await loadParty(req.params.partyId, req.user);
  const requests = await PaymentRequest.find({ party: party._id });
  const memberOrder = party.members.map((m) => String(m._id));

  const balances = computeBalances(requests, memberOrder);

  // The 10 most recent confirmed payments, newest first
  const recentPayments = requests
    .filter((r) => r.status === 'paid')
    .map((r) => ({
      _id: r._id,
      receipt: r.receipt,
      memberId: r.memberId,
      payerId: r.payerId,
      amountCents: r.amountCents,
      paidAt: r.history.filter((h) => h.status === 'paid').pop().at, // when it was last marked paid
    }))
    .sort((a, b) => b.paidAt - a.paidAt)
    .slice(0, 10);

  // Custom-amount payments: everything still pending, plus the 10 most recent confirmed
  const settlements = await Settlement.find({ party: party._id, status: { $in: ['pending', 'confirmed'] } })
    .sort({ createdAt: -1 })
    .limit(50);
  const pending = settlements.filter((x) => x.status === 'pending');
  const confirmed = settlements.filter((x) => x.status === 'confirmed').slice(0, 10);

  res.json({ ...balances, recentPayments, settlements: [...pending, ...confirmed] });
};