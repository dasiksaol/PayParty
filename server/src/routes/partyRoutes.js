const express = require('express');
const party = require('../controllers/partyController');
const payment = require('../controllers/paymentController');
const invite = require('../controllers/inviteController');
const receiptRoutes = require('./receiptRoutes');
const paymentRoutes = require('./paymentRoutes');
const protect = require('../middleware/protect');
const Party = require('../models/Party');
const AppError = require('../utils/AppError');

// Archived parties are read-only: block anything that changes receipts or payments
async function blockIfArchived(req, res, next) {
  if (req.method === 'GET') return next();
  const found = await Party.findById(req.params.partyId).select('archivedAt');
  if (found?.archivedAt) throw new AppError('This party is archived. Restore it to make changes.', 409);
  next();
}

const router = express.Router();

router.use(protect);

router.route('/').get(party.listParties).post(party.createParty);
router.route('/:id').get(party.getParty).patch(party.updateParty).delete(party.deleteParty);
router.patch('/:id/members/:memberId/role', party.setMemberRole);
router.post('/:id/archive', party.archiveParty);
router.delete('/:id/archive', party.restoreParty);
router.get('/:id/activity', party.listActivity);

router.post('/:id/invite-link', invite.createLink);
router.delete('/:id/invite-link', invite.deleteLink);
router.get('/:id/join-requests', invite.listRequests);
router.post('/:id/join-requests/:requestId/approve', invite.approveRequest);
router.delete('/:id/join-requests/:requestId', invite.declineRequest);

router.use('/:partyId/receipts', blockIfArchived, receiptRoutes);
router.use('/:partyId/payments', blockIfArchived, paymentRoutes);
router.get('/:partyId/balances', payment.getBalances);

module.exports = router;
