const express = require('express');
const party = require('../controllers/partyController');
const protect = require('../middleware/protect');

const router = express.Router();

router.use(protect);

router.route('/').get(party.listParties).post(party.createParty);
router.route('/:id').get(party.getParty).patch(party.updateParty).delete(party.deleteParty);


module.exports = router;
