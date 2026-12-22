const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { closeBillSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticateToken, requireRole(['admin']));

router.get('/network-info', adminController.getNetworkInfo);
router.get('/dashboard', adminController.getDashboard);
router.get('/notifications', adminController.getNotifications);
router.post('/notifications/acknowledge/:id', adminController.acknowledgeNotification);
router.get('/orders', adminController.getOrders);
router.get('/bills', adminController.getBills);
router.get('/bills/:id', adminController.getBillById);
router.post('/bills/:id/close', validate(closeBillSchema), adminController.closeBill);
router.get('/revenue-analytics', adminController.getRevenueAnalytics);
router.get('/revenue-analytics/export', adminController.exportRevenueAnalytics);

module.exports = router;
