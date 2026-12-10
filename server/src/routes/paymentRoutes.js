const express = require('express');
const payment = require('../controllers/paymentController');

const router = express.Router({ mergeParams: true });

router.get('/', payment.listPayments);
router.patch('/:paymentId', payment.updatePaymentStatus);

module.exports = router;