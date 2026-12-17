const express = require('express');
const invite = require('../controllers/inviteController');
const protect = require('../middleware/protect');

const router = express.Router();

router.use(protect);

// Email invites
router.get('/', invite.listInvites);
router.post('/:partyId/accept', invite.acceptInvite);
router.post('/:partyId/decline', invite.declineInvite);

// Invite links
router.get('/code/:code', invite.previewLink);
router.post('/code/:code/request', invite.requestToJoin);

module.exports = router;
