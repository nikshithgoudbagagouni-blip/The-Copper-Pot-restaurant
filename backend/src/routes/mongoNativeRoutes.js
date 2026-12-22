const express = require('express');
const mongoNativeController = require('../controllers/mongoNativeController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  nativeMongoEventCreateSchema,
  nativeMongoEventUpdateSchema,
  nativeMongoBulkUpdateSchema
} = require('../validators/schemas');

const router = express.Router();

router.use(authenticateToken, requireRole(['admin']));

router.get('/status', mongoNativeController.getStatus);
router.get('/events', mongoNativeController.listEvents);
router.get('/events/:id', mongoNativeController.getEvent);
router.post('/events', validate(nativeMongoEventCreateSchema), mongoNativeController.createEvent);
router.patch('/events/:id', validate(nativeMongoEventUpdateSchema), mongoNativeController.updateEvent);
router.patch('/events', validate(nativeMongoBulkUpdateSchema), mongoNativeController.bulkUpdateEvents);
router.delete('/events/:id', mongoNativeController.deleteEvent);
router.delete('/events', mongoNativeController.bulkDeleteEvents);

module.exports = router;
