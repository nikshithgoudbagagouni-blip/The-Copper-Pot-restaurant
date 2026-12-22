const express = require('express');
const mongoController = require('../controllers/mongoController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  mongoFeedbackCreateSchema,
  mongoFeedbackUpdateSchema,
  mongoActivityLogCreateSchema,
  mongoNotificationCreateSchema,
  mongoNotificationUpdateSchema,
  mongoAuditEventCreateSchema
} = require('../validators/schemas');

const router = express.Router();

router.use(authenticateToken);

router.get('/status', requireRole(['admin']), mongoController.getStatus);

// Customer Feedback (Module 8-10)
router.get('/feedback', requireRole(['customer', 'waiter', 'admin']), mongoController.listFeedback);
router.get('/feedback/:id', requireRole(['customer', 'waiter', 'admin']), mongoController.getFeedback);
router.post('/feedback', requireRole(['customer', 'waiter', 'admin']), validate(mongoFeedbackCreateSchema), mongoController.createFeedback);
router.patch('/feedback/:id', requireRole(['admin']), validate(mongoFeedbackUpdateSchema), mongoController.updateFeedback);
router.delete('/feedback/:id', requireRole(['admin']), mongoController.deleteFeedback);

// Activity Logs
router.get('/activity-logs', requireRole(['admin']), mongoController.listActivityLogs);
router.post('/activity-logs', requireRole(['admin']), validate(mongoActivityLogCreateSchema), mongoController.createActivityLog);
router.delete('/activity-logs/:id', requireRole(['admin']), mongoController.deleteActivityLog);

// Restaurant Notifications
router.get('/notifications', requireRole(['admin', 'waiter', 'kitchen']), mongoController.listNotifications);
router.post('/notifications', requireRole(['admin']), validate(mongoNotificationCreateSchema), mongoController.createNotification);
router.patch('/notifications/:id', requireRole(['admin', 'waiter', 'kitchen']), validate(mongoNotificationUpdateSchema), mongoController.updateNotification);
router.delete('/notifications/:id', requireRole(['admin']), mongoController.deleteNotification);

// Audit Events
router.get('/audit-events', requireRole(['admin']), mongoController.listAuditEvents);
router.get('/audit-events/:id', requireRole(['admin']), mongoController.getAuditEvent);
router.post('/audit-events', requireRole(['admin']), validate(mongoAuditEventCreateSchema), mongoController.createAuditEvent);
router.delete('/audit-events/:id', requireRole(['admin']), mongoController.deleteAuditEvent);

module.exports = router;
