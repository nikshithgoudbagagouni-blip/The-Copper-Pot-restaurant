const express = require('express');
const streamController = require('../controllers/streamController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { uploadMemoryCsv } = require('../middleware/upload');

const router = express.Router();

router.use(authenticateToken, requireRole(['admin']));

router.get('/orders/export', streamController.exportOrdersCsvStream);
router.post('/orders/import', uploadMemoryCsv.single('file'), streamController.importOrdersCsvStream);
router.post('/orders/transform', streamController.transformOrdersStreamDemo);

module.exports = router;
