const express = require('express');
const receipt = require('../controllers/receiptController');

const router = express.Router({ mergeParams: true });

router.route('/').get(receipt.listReceipts).post(receipt.createReceipt);
router
  .route('/:receiptId')
  .get(receipt.getReceipt)
  .patch(receipt.updateReceipt)
  .delete(receipt.deleteReceipt);

module.exports = router;