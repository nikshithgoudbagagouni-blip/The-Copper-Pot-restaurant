const express = require('express');
const kitchenController = require('../controllers/kitchenController');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/orders', authenticateToken, requireRole(['kitchen', 'admin']), kitchenController.getOrders);
router.post('/prepare/:order_item_id', authenticateToken, requireRole(['kitchen', 'admin']), kitchenController.prepareItem);
router.post('/complete/:order_item_id', authenticateToken, requireRole(['kitchen', 'admin']), kitchenController.completeItem);

module.exports = router;
