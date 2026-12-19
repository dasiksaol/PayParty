const Party = require('../models/Party');

// Members who joined with an account always show the account's name.
// Copy the user's current name into every party they are in.
function syncMemberNames(user) {
  return Party.updateMany(
    { 'members.userId': user._id },
    { $set: { 'members.$[m].name': user.name } },
    { arrayFilters: [{ 'm.userId': user._id }] },
  );
}

module.exports = { syncMemberNames };
