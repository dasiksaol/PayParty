const Activity = require('../models/Activity');

const money = (cents) => `$${(cents / 100).toFixed(2)}`;

// Member name by member id ("someone" if they were removed)
function nameOf(party, memberId) {
  const m = party.members.find((x) => String(x._id) === String(memberId));
  return m ? m.name : 'someone';
}

// Add a line to the party's activity log. A failed log never breaks the real action.
async function logActivity(party, user, text) {
  try {
    await Activity.create({
      party: party._id,
      actor: user?._id,
      actorName: user?.name || 'Someone',
      text: String(text).slice(0, 300),
    });
  } catch (err) {
    console.error('Activity log failed:', err.message);
  }
}

module.exports = { logActivity, nameOf, money };
