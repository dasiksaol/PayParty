const mongoose = require('mongoose');

const cents = (label, min) => ({
  type: Number,
  required: [true, `${label} is required`],
  min: [min, `${label} must be at least ${min} cents`],
  validate: { validator: Number.isInteger, message: `${label} must be a whole number of cents` },
});

const itemSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Item name is required'], trim: true, maxlength: [60, 'Item name must be 60 characters or fewer'] },
  amountCents: cents('Item amount', 1),
  memberIds: [{ type: mongoose.Schema.Types.ObjectId, required: true }],
});

const feeSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Fee name is required'], trim: true, maxlength: [40, 'Fee name must be 40 characters or fewer'] },
  amountCents: cents('Fee amount', 0),
});

const shareSchema = new mongoose.Schema(
  {
    memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
    amountCents: { type: Number, required: true },
  },
  { _id: false }
);

const receiptSchema = new mongoose.Schema(
  {
    party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true, index: true },
    title: { type: String, required: [true, 'Receipt title is required'], trim: true, maxlength: [80, 'Title must be 80 characters or fewer'] },
    date: { type: Date, default: Date.now },
    payerId: { type: mongoose.Schema.Types.ObjectId, required: [true, 'Payer is required'] },
    items: [itemSchema],
    fees: [feeSchema],
    totalCents: cents('Receipt total', 1),
    shares: [shareSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Receipt', receiptSchema);