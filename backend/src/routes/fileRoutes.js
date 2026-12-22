const express = require('express');
const fileController = require('../controllers/fileController');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { uploadMenuImage, uploadDocument } = require('../middleware/upload');

const router = express.Router();

router.use(authenticateToken, requireRole(['admin']));

router.get('/', fileController.listFiles);
router.post('/menu-image', uploadMenuImage.single('image'), fileController.uploadMenuImage);
router.post('/documents', uploadDocument.single('document'), fileController.uploadDocument);
router.post('/documents/create', fileController.createTextDocument);
router.put('/documents/:filename', fileController.updateDocument);
router.post('/buffer-inspect', fileController.inspectBuffer);
router.get('/:category/:filename', fileController.readFile);
router.delete('/:category/:filename', fileController.deleteFile);

module.exports = router;
