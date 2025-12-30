const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const Busboy = require('busboy');
const queueService = require('../services/queueService');

const TEMP_DIR = path.join(__dirname, '../storage/temp');
const UPLOAD_DIR = path.join(__dirname, '../storage/uploads');

// Initialize upload - returns a sessionId
exports.initUpload = async (req, res) => {
    const { filename, totalChunks, totalSize } = req.body;
    const sessionId = uuidv4();

    // Create a temp directory for this session
    await fs.ensureDir(path.join(TEMP_DIR, sessionId));

    res.json({ sessionId });
};

// Handle chunk upload (for single large file/ZIP)
exports.handleChunk = (req, res) => {
    // We expect raw binary stream (application/octet-stream)
    const qSessionId = req.query.sessionId;
    const qChunkIndex = req.query.chunkIndex;

    if (!qSessionId || !qChunkIndex) {
        return res.status(400).json({ error: 'Missing session ID or chunk index' });
    }

    const chunkPath = path.join(TEMP_DIR, qSessionId, `chunk-${qChunkIndex}`);
    const writeStream = fs.createWriteStream(chunkPath);

    req.pipe(writeStream);

    writeStream.on('close', async () => {
        res.json({ success: true });
    });

    writeStream.on('error', (err) => {
        console.error('Chunk Write Error:', err);
        res.status(500).json({ error: 'Upload failed' });
    });
};

// Handle individual file upload (Multi-file mode)
exports.handleFile = (req, res) => {
    const busboy = Busboy({ headers: req.headers });
    const sessionId = req.query.sessionId; // Query param is safer

    if (!sessionId) {
        return res.status(400).json({ error: 'Missing sessionId' });
    }

    busboy.on('file', (fieldname, file, info) => {
        const { filename } = info;
        const savePath = path.join(TEMP_DIR, sessionId, filename);
        const writeStream = fs.createWriteStream(savePath);

        file.pipe(writeStream);
    });

    busboy.on('finish', () => {
        res.json({ success: true });
    });

    busboy.on('error', (err) => {
        console.error('File Upload Error:', err);
        res.status(500).json({ error: 'Upload failed' });
    });

    req.pipe(busboy);
};

exports.completeUpload = async (req, res) => {
    const { sessionId, filename, totalChunks, mode } = req.body;
    // mode: 'chunked' (default) or 'multifile'

    const sessionDir = path.join(TEMP_DIR, sessionId);

    try {
        let finalPath;
        let jobType;

        if (mode === 'multifile') {
            // Treat sessionDir as the source to be ZIPPED
            jobType = 'create_zip';
            finalPath = sessionDir;
        } else {
            // Chunked mode: Merge chunks into one file (likely a ZIP)
            finalPath = path.join(UPLOAD_DIR, `${Date.now()}-${filename || 'upload.zip'}`);
            jobType = 'process_zip';

            // Check if all chunks exist
            for (let i = 0; i < totalChunks; i++) {
                if (!await fs.pathExists(path.join(sessionDir, `chunk-${i}`))) {
                    return res.status(400).json({ error: `Missing chunk ${i}` });
                }
            }

            // Merge chunks
            const writeStream = fs.createWriteStream(finalPath);
            for (let i = 0; i < totalChunks; i++) {
                const chunkData = await fs.readFile(path.join(sessionDir, `chunk-${i}`));
                writeStream.write(chunkData);
            }
            writeStream.end();

            await new Promise((resolve) => writeStream.on('finish', resolve));
            await fs.remove(sessionDir);
        }

        // Add to Job Queue
        const jobId = queueService.addJob({ filePath: finalPath, type: jobType, outputName: filename || 'archive.zip' });

        res.json({ success: true, jobId });

    } catch (err) {
        console.error('Assembly Error:', err);
        res.status(500).json({ error: 'Assembly failed' });
    }
};

exports.getJobStatus = (req, res) => {
    const status = queueService.getJob(req.params.jobId);
    if (!status) return res.status(404).json({ error: 'Job not found' });
    res.json(status);
};
