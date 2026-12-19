const mongoose = require('mongoose');
const Party = require('../src/models/Party');
const { roleOf, partyView } = require('../src/utils/access');
const { cleanMembers, linkMe } = require('../src/controllers/partyController');

const id = () => new mongoose.Types.ObjectId();

describe('party roles and views', () => {
  const owner = { _id: id(), email: 'owner@test.com' };
  const mod = { _id: id(), email: 'mod@test.com' };
  const friend = { _id: id(), email: 'friend@test.com' };
  const stranger = { _id: id(), email: 'x@test.com' };

  const party = new Party({
    name: 'Trip',
    owner: owner._id,
    members: [
      { name: 'Owner', email: owner.email, userId: owner._id },
      { name: 'Mod', email: mod.email, userId: mod._id, role: 'mod' },
      { name: 'Friend', email: friend.email, userId: friend._id },
      { name: 'Invited', email: 'invited@test.com' },
    ],
    inviteCode: 'abc',
    joinRequests: [{ user: stranger._id }],
  });

  test('roleOf knows owner, mod, member and outsider', () => {
    expect(roleOf(party, owner)).toBe('owner');
    expect(roleOf(party, mod)).toBe('mod');
    expect(roleOf(party, friend)).toBe('member');
    expect(roleOf(party, stranger)).toBeNull();
  });

  test('managers see the invite link and request count, members do not', () => {
    const forOwner = partyView(party, owner);
    expect(forOwner.myRole).toBe('owner');
    expect(forOwner.inviteCode).toBe('abc');
    expect(forOwner.joinRequestCount).toBe(1);
    expect(forOwner.joinRequests).toBeUndefined();

    const forFriend = partyView(party, friend);
    expect(forFriend.myRole).toBe('member');
    expect(forFriend.inviteCode).toBeUndefined();
    expect(forFriend.joinRequestCount).toBeUndefined();
  });
});

describe('cleanMembers', () => {
  const existing = new Party({
    name: 'x',
    owner: id(),
    members: [
      { name: 'Sean', email: 'sean@test.com', userId: id(), role: 'mod' },
      { name: 'Old', },
    ],
  }).members;

  test('ignores userId and role sent by the browser', () => {
    const [m] = cleanMembers([{ name: 'Mia', email: 'MIA@test.com ', userId: String(id()), role: 'mod' }]);
    expect(m.userId).toBeNull();
    expect(m.role).toBe('member');
    expect(m.email).toBe('mia@test.com');
  });

  test('keeps link, role and email of a member who already joined', () => {
    const sean = existing[0];
    const [m] = cleanMembers([{ _id: String(sean._id), name: 'Sean B', email: 'other@test.com' }], existing);
    expect(String(m.userId)).toBe(String(sean.userId));
    expect(m.role).toBe('mod');
    expect(m.email).toBe('sean@test.com');
    expect(m.name).toBe('Sean'); // joined members keep their account name
  });

  test('new members need an email, old members without one may stay', () => {
    expect(() => cleanMembers([{ name: 'No email' }])).toThrow(/email/);
    const old = existing[1];
    expect(() => cleanMembers([{ _id: String(old._id), name: 'Old' }], existing)).not.toThrow();
  });

  test('rejects the same email twice', () => {
    expect(() =>
      cleanMembers([{ name: 'A', email: 'a@test.com' }, { name: 'B', email: 'A@test.com' }])
    ).toThrow(/different email/);
  });

  test('linkMe links the member with my email', () => {
    const me = { _id: id(), email: 'me@test.com' };
    const members = linkMe(cleanMembers([{ name: 'Me', email: 'me@test.com' }]), me);
    expect(String(members[0].userId)).toBe(String(me._id));
  });
});
