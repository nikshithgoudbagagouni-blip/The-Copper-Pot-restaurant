const express = require('express');
const waiterController = require('../controllers/waiterController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { waiterOrderSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/dashboard', authenticateToken, requireRole(['waiter']), waiterController.getDashboard);
router.get('/tables/:table_id/bill', authenticateToken, requireRole(['waiter']), waiterController.getTableBill);
router.post('/order', authenticateToken, requireRole(['waiter']), validate(waiterOrderSchema), waiterController.placeOrder);
router.post('/request-bill/:table_id', authenticateToken, requireRole(['waiter']), waiterController.requestBill);
router.post('/serve/:order_item_id', authenticateToken, requireRole(['waiter']), waiterController.serveItem);
router.post('/acknowledge/:notification_id', authenticateToken, requireRole(['waiter', 'admin']), waiterController.acknowledgeNotification);

module.exports = router;
