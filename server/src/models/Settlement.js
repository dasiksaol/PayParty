const mongoose = require('mongoose');

// A custom-amount payment toward a balance, e.g. "Sean paid Cole $20 of $48".
// pending:   the person who owes says they sent it, waiting for the person owed
// confirmed: applied to the oldest receipts first (see utils/settle.js)
// rejected:  the person owed says it never arrived
const STATUSES = ['pending', 'confirmed', 'rejected'];

const settlementSchema = new mongoose.Schema(
  {
    party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true, index: true },
    from: { type: mongoose.Schema.Types.ObjectId, required: true }, // member who paid
    to: { type: mongoose.Schema.Types.ObjectId, required: true }, // member who got the money
    amountCents: {
      type: Number,
      required: true,
      min: [1, 'Amount must be at least 1 cent'],
      validate: { validator: Number.isInteger, message: 'Amount must be a whole number of cents' },
    },
    status: { type: String, enum: STATUSES, default: 'pending' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    confirmedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settlement', settlementSchema);
module.exports.STATUSES = STATUSES;
