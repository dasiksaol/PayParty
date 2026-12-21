const mongoose = require('mongoose');

// One line in a party's activity log, e.g. "Sean added receipt "Groceries" ($45.00)".
// MongoDB deletes entries by itself after 6 months (TTL index), so the log never
// grows forever on the free Atlas plan. Each entry is only a few hundred bytes.
const SIX_MONTHS = 60 * 60 * 24 * 182;

const activitySchema = new mongoose.Schema(
  {
    party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, default: 'Someone' }, // name at the time, so old lines still read well
    text: { type: String, required: true, maxlength: 300 }, // what they did, e.g. 'added receipt "Pizza"'
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activitySchema.index({ party: 1, createdAt: -1 }); // newest first, per party
activitySchema.index({ createdAt: 1 }, { expireAfterSeconds: SIX_MONTHS }); // auto-delete

module.exports = mongoose.model('Activity', activitySchema);
module.exports.SIX_MONTHS = SIX_MONTHS;
