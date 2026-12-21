// End-to-end check of the whole app against a RUNNING server.
// Usage (with `npm run dev` running in another terminal):
//   node scripts/smoke.js
// It makes 3 throwaway accounts in whatever database the server uses (use the dev one!).
const BASE = process.env.API || 'http://localhost:3000/api/v1';
const tag = Date.now().toString(36);
let failures = 0;

async function call(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function check(label, ok, extra) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) {
    failures++;
    if (extra !== undefined) console.log('      got:', JSON.stringify(extra));
  }
}

async function register(name) {
  const email = `${name.toLowerCase()}-${tag}@smoke.test`;
  const r = await call('POST', '/auth/register', null, { name, email, password: 'password123' });
  if (r.status !== 201) throw new Error(`register ${name} failed: ${JSON.stringify(r.body)}`);
  return { token: r.body.token, email, name };
}

(async () => {
  const owner = await register('Owner');
  const sean = await register('Sean');
  const mia = await register('Mia');
  const stranger = await register('Stranger');

  // Owner makes a party and invites Sean by email
  let r = await call('POST', '/parties', owner.token, {
    name: `Smoke ${tag}`,
    members: [{ name: 'Sean', email: sean.email, userId: '64b000000000000000000000', role: 'mod' }],
  });
  check('owner creates party', r.status === 201, r.body);
  const party = r.body;
  check('owner was added as a member automatically', party.members.length === 2 && party.myRole === 'owner', party.members);
  const seanMember = party.members.find((m) => m.email === sean.email);
  check('sneaky userId/role ignored', seanMember.userId === null && seanMember.role === 'member', seanMember);

  r = await call('POST', '/parties', owner.token, { name: 'Bad', members: [{ name: 'No email' }] });
  check('member without email is rejected (400)', r.status === 400, r.body);

  // Sean sees and accepts the invite
  r = await call('GET', '/invites', sean.token);
  check('Sean sees the invite', r.body.some((i) => i.partyId === party._id), r.body);
  r = await call('GET', `/parties/${party._id}`, sean.token);
  check('Sean cannot see the party before accepting (404)', r.status === 404, r.status);
  r = await call('POST', `/invites/${party._id}/accept`, sean.token);
  check('Sean accepts', r.status === 200, r.body);
  r = await call('GET', `/parties/${party._id}`, sean.token);
  check('Sean can see the party now as member', r.status === 200 && r.body.myRole === 'member', r.body);
  check('members do not see the invite code', r.body.inviteCode === undefined);
  r = await call('PATCH', `/parties/${party._id}`, sean.token, { name: 'hack' });
  check('Sean cannot edit the party (403)', r.status === 403, r.status);

  // Invite link + approval for Mia
  r = await call('POST', `/parties/${party._id}/invite-link`, sean.token);
  check('member cannot make an invite link (403)', r.status === 403, r.status);
  r = await call('POST', `/parties/${party._id}/invite-link`, owner.token);
  check('owner makes an invite link', r.status === 200 && r.body.inviteCode.length === 16, r.body);
  const code = r.body.inviteCode;
  r = await call('GET', `/invites/code/${code}`, mia.token);
  check('Mia previews the link', r.status === 200 && r.body.status === 'none', r.body);
  r = await call('POST', `/invites/code/${code}/request`, mia.token);
  check('Mia asks to join', r.status === 201, r.body);
  r = await call('POST', `/invites/code/${code}/request`, mia.token);
  check('asking twice gives 409', r.status === 409, r.status);
  r = await call('GET', `/parties/${party._id}/join-requests`, owner.token);
  check('owner sees Mia’s request', r.status === 200 && r.body[0]?.user?.email === mia.email, r.body);
  const requestId = r.body[0]?._id;

  // Promote Sean to mod; Sean approves Mia
  r = await call('PATCH', `/parties/${party._id}/members/${seanMember._id}/role`, owner.token, { role: 'mod' });
  check('owner makes Sean a mod', r.status === 200, r.body);
  r = await call('POST', `/parties/${party._id}/join-requests/${requestId}/approve`, sean.token);
  check('mod Sean approves Mia', r.status === 200 && r.body.members.length === 3, r.body);
  r = await call('GET', '/parties', mia.token);
  check('Mia now sees the party', r.body.some((p) => p._id === party._id), r.body);

  // Turn the link off
  await call('DELETE', `/parties/${party._id}/invite-link`, owner.token);
  r = await call('GET', `/invites/code/${code}`, stranger.token);
  check('old link stops working (404)', r.status === 404, r.status);
  r = await call('GET', `/parties/${party._id}`, stranger.token);
  check('stranger cannot see the party (404)', r.status === 404, r.status);

  // Mia adds a receipt she paid; Sean and the owner owe her
  r = await call('GET', `/parties/${party._id}`, owner.token);
  const members = r.body.members;
  const idOf = (email) => members.find((m) => m.email === email)._id;
  const ownerId = members.find((m) => m.name === 'Owner')._id;
  r = await call('POST', `/parties/${party._id}/receipts`, mia.token, {
    title: 'Pizza',
    payerId: idOf(mia.email),
    totalCents: 3000,
    items: [{ name: 'Pizza', amountCents: 3000, memberIds: [ownerId, idOf(sean.email), idOf(mia.email)] }],
    fees: [],
  });
  check('a member can add a receipt', r.status === 201, r.body);
  const receipt = r.body;

  r = await call('GET', `/parties/${party._id}/payments`, sean.token);
  const seanPay = r.body.find((p) => p.memberId === idOf(sean.email));
  const ownerPay = r.body.find((p) => p.memberId === ownerId);
  check('payment requests were made', !!seanPay && !!ownerPay, r.body);

  r = await call('PATCH', `/parties/${party._id}/payments/${ownerPay._id}`, sean.token, { status: 'awaiting' });
  check('mod can change any payment', r.status === 200, r.body);
  r = await call('PATCH', `/parties/${party._id}/payments/${ownerPay._id}`, owner.token, { status: 'unpaid' });
  check('owner takes it back', r.status === 200, r.body);

  // Demote Sean, then he can only mark his own as sent
  await call('PATCH', `/parties/${party._id}/members/${seanMember._id}/role`, owner.token, { role: 'member' });
  r = await call('PATCH', `/parties/${party._id}/payments/${ownerPay._id}`, sean.token, { status: 'awaiting' });
  check('plain member cannot change someone else’s payment (403)', r.status === 403, r.status);
  r = await call('PATCH', `/parties/${party._id}/payments/${seanPay._id}`, sean.token, { status: 'paid' });
  check('member cannot mark own payment Paid (403)', r.status === 403, r.status);
  r = await call('PATCH', `/parties/${party._id}/payments/${seanPay._id}`, sean.token, { status: 'awaiting' });
  check('member marks own payment as sent', r.status === 200, r.body);
  r = await call('PATCH', `/parties/${party._id}/payments/${seanPay._id}`, mia.token, { status: 'paid' });
  check('the person owed (Mia) confirms it', r.status === 200 && r.body.status === 'paid', r.body);

  r = await call('PATCH', `/parties/${party._id}/receipts/${receipt._id}`, mia.token, { ...receipt, title: 'x' });
  check('receipt is locked after payment (409)', r.status === 409, r.status);

  r = await call('GET', `/parties/${party._id}/balances`, sean.token);
  check('balances: owner still owes Mia $10', r.status === 200 && r.body.debts.length === 1 && r.body.debts[0].amountCents === 1000, r.body);

  // ----- Settle up and custom amounts: Sean owes Mia $10 on a new receipt -----
  r = await call('POST', `/parties/${party._id}/receipts`, mia.token, {
    title: 'Movie',
    payerId: idOf(mia.email),
    totalCents: 2000,
    items: [{ name: 'Tickets', amountCents: 2000, memberIds: [idOf(sean.email), idOf(mia.email)] }],
    fees: [],
  });
  check('second receipt added', r.status === 201, r.body);
  const settleUrl = `/parties/${party._id}/payments/settle`;
  const seanToMia = { from: idOf(sean.email), to: idOf(mia.email) };
  const seanOwesMia = async () => {
    const b = await call('GET', `/parties/${party._id}/balances`, mia.token);
    return { debt: b.body.debts.find((d) => d.from === seanToMia.from && d.to === seanToMia.to)?.amountCents ?? 0, body: b.body };
  };

  r = await call('POST', settleUrl, sean.token, { ...seanToMia, amountCents: 1001 });
  check('paying more than owed is refused (400)', r.status === 400, r.body);
  r = await call('POST', settleUrl, sean.token, { ...seanToMia, amountCents: 400 });
  check('Sean says he sent $4 (pending)', r.status === 200 && r.body.updated === 0, r.body);
  let bal = await seanOwesMia();
  const pending = bal.body.settlements.find((x) => x.status === 'pending');
  check('balance unchanged until Mia confirms', bal.debt === 1000 && !!pending, bal.body);
  r = await call('POST', `/parties/${party._id}/payments/settlements/${pending._id}/confirm`, sean.token);
  check('Sean cannot confirm his own payment (403)', r.status === 403, r.status);
  r = await call('POST', `/parties/${party._id}/payments/settlements/${pending._id}/confirm`, mia.token);
  check('Mia confirms the $4', r.status === 200, r.body);
  bal = await seanOwesMia();
  check('Sean now owes Mia $6', bal.debt === 600, bal.body);

  r = await call('POST', settleUrl, sean.token, { ...seanToMia, amountCents: 100 });
  const again = (await seanOwesMia()).body.settlements.find((x) => x.status === 'pending');
  r = await call('DELETE', `/parties/${party._id}/payments/settlements/${again._id}`, sean.token);
  check('Sean can take back a pending payment', r.status === 200, r.body);

  r = await call('POST', settleUrl, sean.token, seanToMia);
  check('Sean: I paid it all (marks sent)', r.status === 200 && r.body.updated === 1, r.body);
  r = await call('POST', settleUrl, mia.token, seanToMia);
  check('Mia: mark all paid', r.status === 200, r.body);
  bal = await seanOwesMia();
  check('Sean is settled with Mia', bal.debt === 0, bal.body);

  // ----- Profile: account names and how-to-pay info -----
  r = await call('PATCH', '/profile', mia.token, { name: 'Mia Renamed', payNote: 'ABA 000 111 222', payLinks: [{ label: 'PayPal', url: 'https://paypal.me/mia' }] });
  check('Mia updates her profile', r.status === 200 && r.body.name === 'Mia Renamed', r.body);
  r = await call('PATCH', '/profile', mia.token, { payLinks: [{ label: 'Bad', url: 'javascript:alert(1)' }] });
  check('bad payment link refused (400)', r.status === 400, r.body);
  r = await call('POST', '/profile/qrs', mia.token, { label: 'ABA', image: 'data:image/png;base64,iVBORw0KGgo=' });
  check('Mia adds a QR code', r.status === 201 && r.body.payQrs.length === 1, r.body);
  r = await call('POST', '/profile/qrs', mia.token, { label: 'Wing', image: 'data:image/png;base64,iVBORw0KGgo=' });
  check('Mia adds a second QR code', r.status === 201 && r.body.payQrs.length === 2, r.status);
  r = await call('DELETE', `/profile/qrs/${r.body.payQrs[1].id}`, mia.token);
  check('Mia removes one', r.status === 200 && r.body.payQrs.length === 1, r.body);
  r = await call('GET', `/parties/${party._id}`, owner.token);
  const miaMember = r.body.members.find((m) => m.email === mia.email);
  check('party shows Mia’s new account name', miaMember?.name === 'Mia Renamed', r.body.members);
  r = await call('GET', `/profile/people/${miaMember.userId}`, sean.token);
  check('Sean sees Mia’s profile', r.status === 200 && r.body.payNote === 'ABA 000 111 222' && r.body.payQrs.length === 1 && r.body.email === undefined, r.body);
  r = await call('GET', `/profile/people/${miaMember.userId}`, stranger.token);
  check('strangers cannot see Mia’s profile (404)', r.status === 404, r.status);
  r = await call('POST', '/profile/password', stranger.token, { currentPassword: 'wrong-pass', newPassword: 'another-pass-1' });
  check('wrong current password refused (400)', r.status === 400, r.body);
  r = await call('GET', `/parties/${party._id}`, owner.token);
  const typed = r.body.members.map((m) => ({ _id: m._id, name: 'Typed name', email: m.email }));
  r = await call('PATCH', `/parties/${party._id}`, owner.token, { name: party.name, members: typed });
  check('owner cannot rename joined members', r.status === 200 && r.body.members.filter((m) => m.userId).every((m) => m.name !== 'Typed name'), r.body);
  r = await call('PATCH', `/parties/${party._id}`, owner.token, { itemDefault: 'none' });
  check('owner sets new items to start with no one', r.status === 200 && r.body.itemDefault === 'none', r.body);
  r = await call('PATCH', `/parties/${party._id}`, owner.token, { itemDefault: 'some' });
  check('bad item default refused (400)', r.status === 400, r.body);

  // ----- Activity log + archive -----
  r = await call('GET', `/parties/${party._id}/activity`, sean.token);
  check('activity log shows the Pizza receipt', r.status === 200 && r.body.items.some((x) => x.text.includes('"Pizza"')), r.body);
  r = await call('POST', `/parties/${party._id}/archive`, sean.token);
  check('only the owner can archive (403)', r.status === 403, r.status);
  r = await call('POST', `/parties/${party._id}/archive`, owner.token);
  check('owner archives the party', r.status === 200 && !!r.body.archivedAt, r.body);
  r = await call('POST', `/parties/${party._id}/receipts`, mia.token, {
    title: 'Late snack', payerId: idOf(mia.email), totalCents: 100,
    items: [{ name: 'Snack', amountCents: 100, memberIds: [idOf(mia.email)] }], fees: [],
  });
  check('archived party is read-only (409)', r.status === 409, r.status);
  r = await call('GET', `/parties/${party._id}/receipts`, sean.token);
  check('archived party can still be read', r.status === 200, r.status);
  r = await call('DELETE', `/parties/${party._id}/archive`, owner.token);
  check('owner restores the party', r.status === 200 && !r.body.archivedAt, r.body);

  // Clean up
  r = await call('DELETE', `/parties/${party._id}`, owner.token);
  check('owner deletes the test party', r.status === 204, r.status);

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((err) => {
  console.error('Smoke test crashed:', err.message);
  process.exit(1);
});
