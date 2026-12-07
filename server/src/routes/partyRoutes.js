const express = require('express');
const party = require('../controllers/partyController');

const router = express.Router();

router.route('/').get(party.listParties).post(party.createParty);
router.route('/:id').get(party.getParty).patch(party.updateParty).delete(party.deleteParty);

module.exports = router;
