const express = require('express');
const profile = require('../controllers/profileController');
const protect = require('../middleware/protect');

const router = express.Router();
router.use(protect);

router.route('/').get(profile.getProfile).patch(profile.updateProfile);
router.post('/qrs', profile.addQr);
router.route('/qrs/:qrId').patch(profile.renameQr).delete(profile.deleteQr);
router.post('/password', profile.changePassword);
router.get('/people/:userId', profile.getPerson);

module.exports = router;
