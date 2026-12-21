const Party = require("../models/Party");
const Receipt = require("../models/Receipt");
const AppError = require("../utils/AppError");
const { computeShares } = require("../utils/split");
const { syncRequests, assertUnlocked } = require("../utils/payments");
const PaymentRequest = require("../models/PaymentRequest");
const { loadParty, same } = require('../utils/access');
const { logActivity, money } = require('../utils/activity');

// Owner, mods, or whoever added the receipt can change it
function assertCanEdit(access, receipt, user) {
  if (access.isManager || same(receipt.createdBy, user._id)) return;
  throw new AppError("Only the person who added this receipt, a mod or the owner can change it", 403);
}

// Validate the request body and compute everyone's share
function buildReceipt(party, body) {
  const { title, date, payerId, items, fees = [], totalCents } = body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError("A receipt needs at least one item", 400);
  }
  if (!Array.isArray(fees)) {
    throw new AppError("Fees must be a list", 400);
  }

  const memberOrder = party.members.map((m) => String(m._id));
  const isMember = (id) => memberOrder.includes(String(id));

  if (!isMember(payerId)) {
    throw new AppError("The payer must be a member of this party", 400);
  }

  const isCents = (value, min) => Number.isInteger(value) && value >= min;
  if (!isCents(totalCents, 1)) {
    throw new AppError(
      "Receipt total must be a positive amount with at most 2 decimal places",
      400,
    );
  }

  for (const item of items) {
    if (!isCents(item.amountCents, 1)) {
      throw new AppError(
        `"${item.name || "Item"}" needs a positive amount with at most 2 decimal places`,
        400,
      );
    }
    if (!Array.isArray(item.memberIds) || item.memberIds.length === 0) {
      throw new AppError(
        `Choose at least one person for "${item.name || "each item"}"`,
        400,
      );
    }
    if (!item.memberIds.every(isMember)) {
      throw new AppError(
        "Items can only be split between members of this party",
        400,
      );
    }
  }
  for (const fee of fees) {
    if (!isCents(fee.amountCents, 0)) {
      throw new AppError(
        `"${fee.name || "Fee"}" must be an amount with at most 2 decimal places`,
        400,
      );
    }
  }

  const cleanItems = items.map((i) => ({
    name: i.name,
    amountCents: i.amountCents,
    memberIds: [...new Set(i.memberIds.map(String))], // remove duplicates
  }));
  const cleanFees = fees.map((f) => ({
    name: f.name,
    amountCents: f.amountCents,
  }));

  const shares = computeShares({
    items: cleanItems,
    fees: cleanFees,
    totalCents,
    payerId: String(payerId),
    memberOrder,
  });

  const data = {
    title,
    payerId,
    items: cleanItems,
    fees: cleanFees,
    totalCents,
    shares,
  };
  if (date !== undefined) data.date = date; // keep the existing date if none was sent
  return data;
}

exports.listReceipts = async (req, res) => {
  const { party } = await loadParty(req.params.partyId, req.user);
  const receipts = await Receipt.find({ party: party._id }).sort({
    date: -1,
    createdAt: -1,
  });
  res.json(receipts);
};

exports.getReceipt = async (req, res) => {
  const { party } = await loadParty(req.params.partyId, req.user);
  const receipt = await Receipt.findOne({
    _id: req.params.receiptId,
    party: party._id,
  });
  if (!receipt) throw new AppError("Receipt not found", 404);
  res.json(receipt);
};

exports.createReceipt = async (req, res) => {
  const { party } = await loadParty(req.params.partyId, req.user); // any member can add one
  const receipt = await Receipt.create({
    ...buildReceipt(party, req.body),
    party: party._id,
    createdBy: req.user._id,
  });
  await syncRequests(receipt); // one payment request per person who owes
  await logActivity(party, req.user, `added receipt "${receipt.title}" (${money(receipt.totalCents)})`);
  res.status(201).json(receipt);
};

exports.updateReceipt = async (req, res) => {
  const access = await loadParty(req.params.partyId, req.user);
  const { party } = access;
  const receipt = await Receipt.findOne({
    _id: req.params.receiptId,
    party: party._id,
  });
  if (!receipt) throw new AppError("Receipt not found", 404);
  assertCanEdit(access, receipt, req.user);

  await assertUnlocked(receipt._id); // 409 once anyone has paid

  Object.assign(receipt, buildReceipt(party, req.body));
  await receipt.save();
  await syncRequests(receipt); // shares may have changed
  await logActivity(party, req.user, `edited receipt "${receipt.title}" (${money(receipt.totalCents)})`);
  res.json(receipt);
};

exports.deleteReceipt = async (req, res) => {
  const access = await loadParty(req.params.partyId, req.user);
  const { party } = access;
  const receipt = await Receipt.findOne({
    _id: req.params.receiptId,
    party: party._id,
  });
  if (!receipt) throw new AppError("Receipt not found", 404);
  assertCanEdit(access, receipt, req.user);

  await assertUnlocked(receipt._id); // 409 once anyone has paid

  await receipt.deleteOne();
  await PaymentRequest.deleteMany({ receipt: receipt._id });
  await logActivity(party, req.user, `deleted receipt "${receipt.title}" (${money(receipt.totalCents)})`);
  res.status(204).end();
};