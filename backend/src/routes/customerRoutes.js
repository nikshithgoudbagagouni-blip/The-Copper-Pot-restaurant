const express = require('express');
const customerController = require('../controllers/customerController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/security');
const { validate } = require('../middleware/validate');
const { customerOrderSchema, customerTableActionSchema } = require('../validators/schemas');

const router = express.Router();

const customerActionLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many requests from this table. Please wait a moment.'
});

router.get('/profile', authenticateToken, requireRole(['customer']), customerController.getProfile);
router.get('/table/:qr_code_key', customerController.getTableByQr);
router.get('/table/:qr_code_key/menu', customerController.getTableMenu);
router.get('/bill/:id', customerController.getBillById);
router.post('/order', customerActionLimiter, validate(customerOrderSchema), customerController.placeOrder);
router.post('/call-waiter', customerActionLimiter, validate(customerTableActionSchema), customerController.callWaiter);
router.post('/request-bill', customerActionLimiter, validate(customerTableActionSchema), customerController.requestBill);

module.exports = router;
