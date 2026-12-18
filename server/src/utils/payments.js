const PaymentRequest = require('../models/PaymentRequest');
const AppError = require('./AppError');

// Rebuild the payment requests for a receipt from its shares:
// one request for each person who owes money (never the payer).
async function syncRequests(receipt) {
  await PaymentRequest.deleteMany({ receipt: receipt._id });

  const requests = receipt.shares
    .filter((s) => String(s.memberId) !== String(receipt.payerId) && s.amountCents > 0)
    .map((s) => ({
      party: receipt.party,
      receipt: receipt._id,
      memberId: s.memberId,
      payerId: receipt.payerId,
      amountCents: s.amountCents,
    }));

  if (requests.length > 0) await PaymentRequest.insertMany(requests);
}

// A receipt is locked once anyone has sent or confirmed a payment for it
async function assertUnlocked(receiptId) {
  const locked = await PaymentRequest.exists({
    receipt: receiptId,
    $or: [{ status: { $in: ['awaiting', 'paid'] } }, { paidCents: { $gt: 0 } }],
  });
  if (locked) {
    throw new AppError('This receipt is locked because a payment has been made.', 409);
  }
}

module.exports = { syncRequests, assertUnlocked };