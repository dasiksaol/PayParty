const PaymentRequest = require('../models/PaymentRequest');
const AppError = require('../utils/AppError');
const { computeBalances } = require('../utils/balances');
const { loadParty, same } = require('../utils/access');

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
  res.json(payment);
};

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

  res.json({ ...balances, recentPayments });
};