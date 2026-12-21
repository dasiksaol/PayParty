const crypto = require('crypto');
const Party = require('../models/Party');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { loadParty, partyView, same } = require('../utils/access');
const { logActivity } = require('../utils/activity');

const LINK_DAYS = 7;

// ---------- Email invites (the owner added my email as a member) ----------

// Parties that invited my email, where I haven't accepted yet
exports.listInvites = async (req, res) => {
    const parties = await Party.find({
        members: { $elemMatch: { email: req.user.email, userId: null } },
    }).populate('owner', 'name');

    const invites = parties.map((party) => {
        const me = party.members.find((m) => m.email === req.user.email && !m.userId);
        return {
            partyId: party._id,
            partyName: party.name,
            memberName: me.name,
            ownerName: party.owner ? party.owner.name : 'Someone',
        };
    });
    res.json(invites);
};

// Accept: link my account to the member with my email
exports.acceptInvite = async (req, res) => {
    const party = await Party.findOne({
        _id: req.params.partyId,
        members: { $elemMatch: { email: req.user.email, userId: null } },
    });
    if (!party) throw new AppError('Invite not found', 404);

    const me = party.members.find((m) => m.email === req.user.email && !m.userId);
    me.userId = req.user._id;
    me.name = req.user.name; // joined members use their account name
    party.joinRequests = party.joinRequests.filter((r) => !same(r.user, req.user._id));

    await party.save();
    await logActivity(party, req.user, 'joined the party');
    res.json({ partyId: party._id, partyName: party.name });
};

// Decline: remove my email's member, unless they're already on a receipt
exports.declineInvite = async (req, res) => {
    const Receipt = require('../models/Receipt');
    const party = await Party.findOne({
        _id: req.params.partyId,
        members: { $elemMatch: { email: req.user.email, userId: null } },
    });
    if (!party) throw new AppError('Invite not found', 404);

    const me = party.members.find((m) => m.email === req.user.email && !m.userId);
    const used = await Receipt.exists({ party: party._id, 'shares.memberId': me._id });
    if (used) {
        throw new AppError('You are already on a receipt in this party, so the invite can’t be declined. Ask the owner.', 409);
    }
    party.members.pull(me._id);
    await party.save();
    res.status(204).end();
};

// ---------- Invite link with approval ----------

// Owner or mod: make (or replace) the party's invite link
exports.createLink = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user, { managerOnly: true });
    party.inviteCode = crypto.randomBytes(12).toString('base64url'); // 16 random characters
    party.inviteExpiresAt = new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000);
    await party.save();
    res.json({ inviteCode: party.inviteCode, inviteExpiresAt: party.inviteExpiresAt });
};

// Owner or mod: turn the link off
exports.deleteLink = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user, { managerOnly: true });
    party.inviteCode = undefined;
    party.inviteExpiresAt = undefined;
    await party.save();
    res.status(204).end();
};

// Find the party for a link code, only if it hasn't expired
async function findByCode(code) {
    const party = await Party.findOne({
        inviteCode: String(code),
        inviteExpiresAt: { $gt: new Date() },
    });
    if (!party) throw new AppError('This invite link is invalid or has expired', 404);
    return party;
}

function statusFor(party, user) {
    if (same(party.owner, user._id) || party.members.some((m) => same(m.userId, user._id))) return 'member';
    if (party.joinRequests.some((r) => same(r.user, user._id))) return 'requested';
    return 'none';
}

// Anyone logged in: which party is this link for, and am I in it already?
exports.previewLink = async (req, res) => {
    const party = await findByCode(req.params.code);
    const owner = await User.findById(party.owner);
    res.json({
        partyId: party._id,
        partyName: party.name,
        ownerName: owner ? owner.name : 'Someone',
        status: statusFor(party, req.user),
    });
};

// Anyone logged in: ask to join
exports.requestToJoin = async (req, res) => {
    const party = await findByCode(req.params.code);
    const status = statusFor(party, req.user);
    if (status === 'member') throw new AppError("You're already in this party", 409);
    if (status === 'requested') {
        throw new AppError('You already asked to join. Wait for the owner to approve.', 409);
    }

    party.joinRequests.push({ user: req.user._id });
    await party.save();
    res.status(201).json({ partyName: party.name });
};

// Owner or mod: who asked to join?
exports.listRequests = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user, { managerOnly: true });
    await party.populate('joinRequests.user', 'name email');
    res.json(party.joinRequests.filter((r) => r.user)); // skip deleted accounts
};

// Owner or mod: approve -> the person becomes a member
exports.approveRequest = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user, { managerOnly: true });
    const request = party.joinRequests.id(req.params.requestId);
    if (!request) throw new AppError('Join request not found', 404);

    const user = await User.findById(request.user);
    party.joinRequests.pull(request._id);
    if (!user) {
        await party.save();
        throw new AppError('That account no longer exists', 404);
    }

    // Already invited by email? Link that member instead of adding a copy
    const invited = party.members.find((m) => m.email === user.email && !m.userId);
    if (invited) {
        invited.userId = user._id;
        invited.name = user.name;
    } else if (!party.members.some((m) => same(m.userId, user._id))) {
        party.members.push({ name: user.name, email: user.email, userId: user._id });
    }

    await party.save();
    await logActivity(party, req.user, `let ${user.name} join`);
    res.json(partyView(party, req.user));
};

// Owner or mod: decline
exports.declineRequest = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user, { managerOnly: true });
    const request = party.joinRequests.id(req.params.requestId);
    if (!request) throw new AppError('Join request not found', 404);

    party.joinRequests.pull(request._id);
    await party.save();
    res.status(204).end();
};
