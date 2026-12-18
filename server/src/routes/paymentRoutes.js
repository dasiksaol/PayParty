const express = require('express');
const payment = require('../controllers/paymentController');

const router = express.Router({ mergeParams: true });

router.get('/', payment.listPayments);
router.post('/settle', payment.settle);
router.post('/settlements/:settlementId/confirm', payment.confirmSettlement);
router.post('/settlements/:settlementId/reject', payment.rejectSettlement);
router.delete('/settlements/:settlementId', payment.cancelSettlement);
router.patch('/:paymentId', payment.updatePaymentStatus);

module.exports = router;