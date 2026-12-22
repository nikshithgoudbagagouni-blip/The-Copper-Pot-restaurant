const express = require('express');
const staffController = require('../controllers/staffController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  staffCreateSchema,
  staffUpdateSchema,
  resetPinSchema,
  waiterTablePairSchema
} = require('../validators/schemas');

const router = express.Router();

router.get('/staff', authenticateToken, requireRole(['admin']), staffController.listStaff);
router.post('/staff', authenticateToken, requireRole(['admin']), validate(staffCreateSchema), staffController.createStaff);
router.put('/staff/:id', authenticateToken, requireRole(['admin']), validate(staffUpdateSchema), staffController.updateStaff);
router.post('/staff/:id/reset-pin', authenticateToken, requireRole(['admin']), validate(resetPinSchema), staffController.resetPin);
router.delete('/staff/:id', authenticateToken, requireRole(['admin']), staffController.deleteStaff);

router.get('/waiter-tables', authenticateToken, requireRole(['admin']), staffController.listWaiterTables);
router.post('/waiter-tables/assign', authenticateToken, requireRole(['admin']), validate(waiterTablePairSchema), staffController.assignWaiter);
router.post('/waiter-tables/unassign', authenticateToken, requireRole(['admin']), validate(waiterTablePairSchema), staffController.unassignWaiter);
router.post('/waiter-tables/clear', authenticateToken, requireRole(['admin']), staffController.clearWaiter);

module.exports = router;
