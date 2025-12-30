const express = require('express');
const router = express.Router();
const uploadController = require('../controllers/uploadController');

// Initialize a new upload session
router.post('/init', uploadController.initUpload);

// Upload a specific chunk (for partial uploads)
router.post('/chunk', uploadController.handleChunk);

// Upload a single file (for multi-file mode)
router.post('/file', uploadController.handleFile);

// Complete the session (assemble chunks or trigger processing)
router.post('/complete', uploadController.completeUpload);

// Check job status
router.get('/job/:jobId', uploadController.getJobStatus);

module.exports = router;
