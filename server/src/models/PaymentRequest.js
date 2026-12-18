const mongoose = require('mongoose');

const STATUSES = ['unpaid', 'awaiting', 'paid'];

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const paymentRequestSchema = new mongoose.Schema(
  {
    party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true, index: true },
    receipt: { type: mongoose.Schema.Types.ObjectId, ref: 'Receipt', required: true },
    memberId: { type: mongoose.Schema.Types.ObjectId, required: true }, // the person who owes
    payerId: { type: mongoose.Schema.Types.ObjectId, required: true }, // the person who is owed
    amountCents: {
      type: Number,
      required: true,
      min: [1, 'Amount must be at least 1 cent'],
      validate: { validator: Number.isInteger, message: 'Amount must be a whole number of cents' },
    },
    // Part of amountCents already paid by a custom-amount payment (see Settlement)
    paidCents: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Paid amount must be a whole number of cents' },
    },
    status: { type: String, enum: STATUSES, default: 'unpaid' },
    history: { type: [historySchema], default: () => [{ status: 'unpaid' }] },
  },
  { timestamps: true }
);

// One request per person per receipt
paymentRequestSchema.index({ receipt: 1, memberId: 1 }, { unique: true });

module.exports = mongoose.model('PaymentRequest', paymentRequestSchema);
module.exports.STATUSES = STATUSES;