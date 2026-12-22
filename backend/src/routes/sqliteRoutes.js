const express = require('express');
const sqliteController = require('../controllers/sqliteController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { sqliteKitchenNoteSchema, sqliteOrderCreateSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticateToken);

router.get('/status', requireRole(['admin']), sqliteController.getStatus);

router.get('/notes', requireRole(['admin', 'kitchen']), sqliteController.listNotes);
router.get('/notes/:id', requireRole(['admin', 'kitchen']), sqliteController.getNote);
router.post('/notes', requireRole(['admin', 'kitchen']), validate(sqliteKitchenNoteSchema), sqliteController.createNote);
router.put('/notes/:id', requireRole(['admin', 'kitchen']), sqliteController.updateNote);
router.delete('/notes/:id', requireRole(['admin']), sqliteController.deleteNote);

router.get('/orders', requireRole(['admin']), sqliteController.listOrders);
router.get('/orders/:id', requireRole(['admin']), sqliteController.getOrder);
router.post('/orders', requireRole(['admin']), validate(sqliteOrderCreateSchema), sqliteController.createOrder);
router.patch('/orders/:id/status', requireRole(['admin']), sqliteController.updateOrderStatus);
router.delete('/orders/:id', requireRole(['admin']), sqliteController.deleteOrder);

module.exports = router;
