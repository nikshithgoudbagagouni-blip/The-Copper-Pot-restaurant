const express = require('express');
const menuController = require('../controllers/menuController');
const { authenticateToken, optionalAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { categorySchema, menuCreateSchema, menuUpdateSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/categories', menuController.listCategories);
router.post('/categories', authenticateToken, requireRole(['admin']), validate(categorySchema), menuController.createCategory);
router.put('/categories/:id', authenticateToken, requireRole(['admin']), validate(categorySchema), menuController.updateCategory);
router.delete('/categories/:id', authenticateToken, requireRole(['admin']), menuController.deleteCategory);

router.get('/menu', optionalAuth, menuController.listMenu);
router.post('/menu', authenticateToken, requireRole(['admin']), validate(menuCreateSchema), menuController.createMenu);
router.put('/menu/:id', authenticateToken, requireRole(['admin']), validate(menuUpdateSchema), menuController.updateMenu);
router.patch('/menu/:id', authenticateToken, requireRole(['admin']), validate(menuUpdateSchema), menuController.patchMenu);
router.delete('/menu/:id', authenticateToken, requireRole(['admin']), menuController.deleteMenu);

module.exports = router;
