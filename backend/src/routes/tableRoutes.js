const express = require('express');
const tableController = require('../controllers/tableController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  tableCreateSchema,
  tableUpdateSchema,
  tableCategoriesSchema
} = require('../validators/schemas');

const router = express.Router();

router.get('/tables', authenticateToken, requireRole(['admin', 'waiter', 'kitchen']), tableController.listTables);
router.post('/tables', authenticateToken, requireRole(['admin']), validate(tableCreateSchema), tableController.createTable);
router.put('/tables/:id', authenticateToken, requireRole(['admin']), validate(tableUpdateSchema), tableController.updateTable);
router.delete('/tables/:id', authenticateToken, requireRole(['admin']), tableController.deleteTable);

router.get('/table-categories', authenticateToken, requireRole(['admin']), tableController.listAllTableCategories);
router.get('/tables/:id/categories', authenticateToken, requireRole(['admin']), tableController.getTableCategories);
router.put('/tables/:id/categories', authenticateToken, requireRole(['admin']), validate(tableCategoriesSchema), tableController.updateTableCategories);

module.exports = router;
