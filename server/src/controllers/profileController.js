const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Party = require('../models/Party');
const AppError = require('../utils/AppError');
const { cleanLinks, checkQr, cleanQrLabel, MAX_QRS } = require('../utils/payInfo');
const { syncMemberNames } = require('../utils/names');
const { accessFilter, same } = require('../utils/access');

const WITH_QRS = '+payQrs +payQr';

// Older accounts had one QR in payQr: show it as the first of payQrs
function qrsOf(user) {
  const list = (user.payQrs || []).map((q) => ({ id: q._id, label: q.label, image: q.image }));
  if (list.length === 0 && user.payQr) list.push({ id: 'legacy', label: 'QR code', image: user.payQr });
  return list;
}

function moveLegacyQr(user) {
  if (user.payQr && (user.payQrs || []).length === 0) {
    user.payQrs = [{ label: 'QR code', image: user.payQr }];
  }
  user.payQr = undefined;
}

// What anyone who shares a party with me can see
function publicView(user) {
  return {
    id: user._id,
    name: user.name,
    payNote: user.payNote || '',
    payLinks: user.payLinks || [],
    payQrs: qrsOf(user),
  };
}

// What I see about myself
function profileView(user) {
  return { ...publicView(user), email: user.email, hasPassword: !!user.passwordHash };
}

const loadMe = (req) => User.findById(req.user._id).select(`${WITH_QRS} +passwordHash`);

// GET /api/v1/profile
exports.getProfile = async (req, res) => {
  res.json(profileView(await loadMe(req)));
};

// PATCH /api/v1/profile  { name?, payNote?, payLinks? }
exports.updateProfile = async (req, res) => {
  const user = await loadMe(req);
  const body = req.body ?? {};
  const oldName = user.name;

  if (body.name !== undefined) user.name = String(body.name).trim();
  if (body.payNote !== undefined) user.payNote = String(body.payNote).trim().slice(0, 200);
  const links = cleanLinks(body.payLinks);
  if (links) user.payLinks = links;

  await user.save(); // the model checks the name (required, max 40)
  if (user.name !== oldName) await syncMemberNames(user);
  res.json(profileView(user));
};

// POST /api/v1/profile/qrs  { label, image }
exports.addQr = async (req, res) => {
  const user = await loadMe(req);
  moveLegacyQr(user);
  if (user.payQrs.length >= MAX_QRS) throw new AppError(`You can add up to ${MAX_QRS} QR codes`, 400);
  user.payQrs.push({ label: cleanQrLabel(req.body?.label), image: checkQr(req.body?.image) });
  await user.save();
  res.status(201).json(profileView(user));
};

// PATCH /api/v1/profile/qrs/:qrId  { label }
exports.renameQr = async (req, res) => {
  const user = await loadMe(req);
  moveLegacyQr(user);
  const qr = user.payQrs.id(req.params.qrId) || (req.params.qrId === 'legacy' ? user.payQrs[0] : null);
  if (!qr) throw new AppError('QR code not found', 404);
  qr.label = cleanQrLabel(req.body?.label);
  await user.save();
  res.json(profileView(user));
};

// DELETE /api/v1/profile/qrs/:qrId
exports.deleteQr = async (req, res) => {
  const user = await loadMe(req);
  moveLegacyQr(user);
  const qr = user.payQrs.id(req.params.qrId) || (req.params.qrId === 'legacy' ? user.payQrs[0] : null);
  if (!qr) throw new AppError('QR code not found', 404);
  user.payQrs.pull(qr._id);
  await user.save();
  res.json(profileView(user));
};

// POST /api/v1/profile/password  { currentPassword, newPassword }
// Changes my password and signs out my other devices (old tokens stop working)
exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    throw new AppError('New password must be at least 8 characters', 400);
  }
  const user = await User.findById(req.user._id).select('+passwordHash');
  // Google-only accounts have no password yet: they can set one without a current password
  if (user.passwordHash) {
    const ok = await bcrypt.compare(String(currentPassword ?? ''), user.passwordHash);
    if (!ok) throw new AppError('Your current password is not right', 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.passwordChangedAt = new Date(Date.now() - 1000); // the new token below stays valid
  await user.save();

  const { signToken, publicUser } = require('./authController');
  res.json({ token: signToken(user), user: publicUser(user) });
};

// GET /api/v1/profile/people/:userId
// A friend's profile: only if we are in at least one party together
exports.getPerson = async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.isValidObjectId(userId)) throw new AppError('Person not found', 404);
  if (!same(userId, req.user._id)) {
    const together = await Party.exists({ $and: [accessFilter(req.user), { 'members.userId': userId }] });
    if (!together) throw new AppError('Person not found', 404);
  }
  const user = await User.findById(userId).select(WITH_QRS);
  if (!user) throw new AppError('Person not found', 404);
  res.json(publicView(user));
};
