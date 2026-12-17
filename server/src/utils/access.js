const Party = require('../models/Party');
const AppError = require('./AppError');

const same = (a, b) => a != null && b != null && String(a) === String(b);

// Parties I can see: ones I own, or ones where I'm a linked member
function accessFilter(user) {
    return { $or: [{ owner: user._id }, { 'members.userId': user._id }] };
}

// The member that is linked to my account (or null)
function myMember(party, user) {
    return party.members.find((m) => same(m.userId, user._id)) || null;
}

// 'owner', 'mod', 'member', or null if I'm not in the party
function roleOf(party, user) {
    if (same(party.owner, user._id)) return 'owner';
    const me = myMember(party, user);
    if (!me) return null;
    return me.role === 'mod' ? 'mod' : 'member';
}

// Load one party I can see.
//   ownerOnly:   only the owner may continue (others get 403)
//   managerOnly: the owner or a mod may continue
async function loadParty(partyId, user, { ownerOnly = false, managerOnly = false } = {}) {
    const party = await Party.findOne({ _id: partyId, ...accessFilter(user) });
    if (!party) throw new AppError('Party not found', 404);

    const role = roleOf(party, user);
    const isOwner = role === 'owner';
    const isManager = isOwner || role === 'mod';

    if (ownerOnly && !isOwner) {
        throw new AppError('Only the party owner can do that', 403);
    }
    if (managerOnly && !isManager) {
        throw new AppError('Only the party owner or a mod can do that', 403);
    }
    return { party, role, isOwner, isManager, me: myMember(party, user) };
}

// What a user gets to see of a party: adds myRole, hides the invite link from plain members
function partyView(party, user) {
    const view = typeof party.toObject === 'function' ? party.toObject() : { ...party };
    const role = roleOf(party, user);
    view.myRole = role;

    const requests = view.joinRequests || [];
    delete view.joinRequests;
    if (role === 'owner' || role === 'mod') {
        view.joinRequestCount = requests.length;
    } else {
        delete view.inviteCode;
        delete view.inviteExpiresAt;
    }
    return view;
}

module.exports = { accessFilter, loadParty, roleOf, myMember, partyView, same };
