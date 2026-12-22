const express = require('express');
const floorController = require('../controllers/floorController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { floorCreateSchema, floorUpdateSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/', authenticateToken, requireRole(['admin', 'waiter', 'kitchen']), floorController.listFloors);
router.post('/', authenticateToken, requireRole(['admin']), validate(floorCreateSchema), floorController.createFloor);
router.put('/:id', authenticateToken, requireRole(['admin']), validate(floorUpdateSchema), floorController.updateFloor);
router.delete('/:id', authenticateToken, requireRole(['admin']), floorController.deleteFloor);

module.exports = router;
