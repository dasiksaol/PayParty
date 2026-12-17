const express = require('express');
const party = require('../controllers/partyController');
const payment = require('../controllers/paymentController');
const invite = require('../controllers/inviteController');
const receiptRoutes = require('./receiptRoutes');
const paymentRoutes = require('./paymentRoutes');
const protect = require('../middleware/protect');

const router = express.Router();

router.use(protect);

router.route('/').get(party.listParties).post(party.createParty);
router.route('/:id').get(party.getParty).patch(party.updateParty).delete(party.deleteParty);
router.patch('/:id/members/:memberId/role', party.setMemberRole);

router.post('/:id/invite-link', invite.createLink);
router.delete('/:id/invite-link', invite.deleteLink);
router.get('/:id/join-requests', invite.listRequests);
router.post('/:id/join-requests/:requestId/approve', invite.approveRequest);
router.delete('/:id/join-requests/:requestId', invite.declineRequest);

router.use('/:partyId/receipts', receiptRoutes);
router.use('/:partyId/payments', paymentRoutes);
router.get('/:partyId/balances', payment.getBalances);

module.exports = router;
