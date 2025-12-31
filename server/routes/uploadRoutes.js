const express = require('express');
const router = express.Router();
const uploadController = require('../controllers/uploadController');

router.post('/init', uploadController.initUpload);
router.post('/chunk', uploadController.handleChunk);
router.post('/file', uploadController.handleFile);
router.post('/complete', uploadController.completeAndMerge); // Updates name
router.post('/process', uploadController.startProcessing); // New
router.get('/job/:jobId', uploadController.getJobStatus);
router.post('/watermark', uploadController.uploadWatermark);
router.get('/download/:filename', uploadController.download);

module.exports = router;
