const Party = require('../models/Party');
const AppError = require('../utils/AppError');
const Receipt = require('../models/Receipt');
const PaymentRequest = require('../models/PaymentRequest');
const Settlement = require('../models/Settlement');
const { accessFilter, loadParty, partyView, same } = require('../utils/access');

const normalEmail = (email) => String(email ?? '').trim().toLowerCase();

// Copy only the member fields the owner is allowed to set.
// userId and role are kept from the saved member, never taken from the request.
// A member who already linked an account keeps their email.
function cleanMembers(input, existing = []) {
    if (!Array.isArray(input)) throw new AppError('Members must be in a list', 400);

    const cleaned = input.map((m) => {
        const old = existing.find((e) => same(e._id, m && m._id));
        const email = old && old.userId ? old.email : normalEmail(m?.email) || undefined;
        // Members from before emails existed may stay without one; everyone else needs one
        if (!email && !(old && !old.email)) {
            throw new AppError(`Add an email for ${m?.name || 'every member'}`, 400);
        }
        return {
            _id: old ? old._id : undefined,
            // Members who joined keep their account name; the owner can't rename them
            name: old && old.userId ? old.name : m?.name,
            email,
            userId: old ? old.userId : null,
            role: old ? old.role : 'member',
        };
    });

    const emails = cleaned.map((m) => m.email).filter(Boolean);
    if (new Set(emails).size !== emails.length) {
        throw new AppError('Each member needs a different email', 400);
    }
    return cleaned;
}

// If one of the members has my email, that member is me: link it to my account
function linkMe(members, user) {
    for (const m of members) {
        if (m.email === user.email && !m.userId) {
            m.userId = user._id;
            m.name = user.name; // joined members use their account name
        }
    }
    return members;
}

exports.listParties = async (req, res) => {
    const parties = await Party.find(accessFilter(req.user)).sort({ createdAt: -1 });
    res.json(parties.map((p) => partyView(p, req.user)));
};

exports.getParty = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user);
    res.json(partyView(party, req.user));
};

exports.createParty = async (req, res) => {
    const { name, members = [] } = req.body;
    const cleaned = linkMe(cleanMembers(members), req.user);

    // The owner is always in their own party
    if (!cleaned.some((m) => same(m.userId, req.user._id))) {
        cleaned.unshift({ name: req.user.name, email: req.user.email, userId: req.user._id, role: 'member' });
    }

    const party = await Party.create({ name, members: cleaned, owner: req.user._id });
    res.status(201).json(partyView(party, req.user));
};

exports.updateParty = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user, { ownerOnly: true });

    const { name, members } = req.body;
    if (name !== undefined) party.name = name;
    if (members !== undefined) {
        const cleaned = linkMe(cleanMembers(members, party.members), req.user);

        const keptIds = cleaned.filter((m) => m._id).map((m) => String(m._id));
        const usedIds = (await Receipt.distinct('shares.memberId', { party: party._id })).map(String);
        const removedButUsed = usedIds.filter((id) => !keptIds.includes(id));
        if (removedButUsed.length > 0) {
            throw new AppError('You can’t remove a member who is on a receipt. Delete or edit those receipts first.', 409);
        }
        party.members = cleaned;
    }

    await party.save();
    res.json(partyView(party, req.user));
};

exports.deleteParty = async (req, res) => {
    const party = await Party.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!party) throw new AppError('Party not found', 404);
    await Receipt.deleteMany({ party: party._id });
    await PaymentRequest.deleteMany({ party: party._id });
    await Settlement.deleteMany({ party: party._id });
    res.status(204).end();
};

// Owner: make a member a mod, or back to a normal member
exports.setMemberRole = async (req, res) => {
    const { party } = await loadParty(req.params.id, req.user, { ownerOnly: true });
    const member = party.members.id(req.params.memberId);
    if (!member) throw new AppError('Member not found', 404);

    const role = String(req.body?.role ?? '');
    if (!['member', 'mod'].includes(role)) {
        throw new AppError('Role must be member or mod', 400);
    }
    if (role === 'mod' && !member.userId) {
        throw new AppError('Only members who joined with an account can be mods', 400);
    }

    member.role = role;
    await party.save();
    res.json(partyView(party, req.user));
};

// Exported for unit tests
exports.cleanMembers = cleanMembers;
exports.linkMe = linkMe;
