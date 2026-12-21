const express = require('express');
const auth = require('../controllers/authController');
const protect = require('../middleware/protect');

const router = express.Router();

router.post('/register', auth.register);
router.post('/login', auth.login);
router.get('/config', auth.config);
router.post('/google', auth.google);
router.post('/forgot-password', auth.forgotPassword);
router.post('/reset-password', auth.resetPassword);
router.get('/me', protect, auth.me);

module.exports = router;
