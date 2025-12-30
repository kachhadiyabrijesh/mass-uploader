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

// Handle chunk upload
exports.handleChunk = (req, res) => {
    const busboy = Busboy({ headers: req.headers });
    let sessionId, chunkIndex;

    busboy.on('field', (fieldname, val) => {
        if (fieldname === 'sessionId') sessionId = val;
        if (fieldname === 'chunkIndex') chunkIndex = val;
    });

    busboy.on('file', (fieldname, file, info) => {
        // We assume fields come before files in the formData
        // In a production app, we should handle this more robustly or use query params for metadata

        // Wait for fields to be populated if needed? 
        // Busboy order isn't guaranteed to be fields first unless the client sends them first.
        // For this demo, we'll write to a temp file and rename/validate later or rely on client sending fields first.

        // Actually, let's look at the headers or query params for robust metadata if possible, 
        // or just stream to a temp file and move it using the sessionId from the request.

        if (!sessionId || chunkIndex === undefined) {
            // Fallback: get from unique-ish filename or similar? 
            // Best practice: Pass metadata in URL for reliability with Busboy
        }

        // To keep it simple: We will REQUIRE sessionId and chunkIndex in query params for the file upload request.
    });

    // Re-implementation with Query Params for stability
    // Client should POST to /chunk?sessionId=...&chunkIndex=...
    const qSessionId = req.query.sessionId;
    const qChunkIndex = req.query.chunkIndex;
    const qTotalChunks = req.query.totalChunks;
    const qFilename = req.query.filename;

    if (!qSessionId || !qChunkIndex) {
        return res.status(400).json({ error: 'Missing session ID or chunk index' });
    }

    const chunkPath = path.join(TEMP_DIR, qSessionId, `chunk-${qChunkIndex}`);
    const writeStream = fs.createWriteStream(chunkPath);

    req.pipe(writeStream);

    writeStream.on('close', async () => {
        // Check if all chunks are done?
        // Ideally, the client tells us when it's done, or we check here.
        // For this demo, detailed assembly logic is in 'complete' or we check existence.

        // Let's verify if this was the last chunk?
        // Actually, better pattern: Client calls /complete when done sending all chunks.
        res.json({ success: true });
    });

    writeStream.on('error', (err) => {
        console.error('Chunk Write Error:', err);
        res.status(500).json({ error: 'Upload failed' });
    });
};

/* 
   We need a /complete endpoint to trigger assembly.
   The plan mentioned /init and /chunk. I'll add /complete to routes and here.
*/
exports.completeUpload = async (req, res) => {
    const { sessionId, filename, totalChunks } = req.body;

    const sessionDir = path.join(TEMP_DIR, sessionId);
    const finalPath = path.join(UPLOAD_DIR, `${Date.now()}-${filename}`);

    try {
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

        // Wait for finish
        await new Promise((resolve) => writeStream.on('finish', resolve));

        // Cleanup temp
        await fs.remove(sessionDir);

        // Add to Job Queue for processing (unzipping, etc.)
        const jobId = queueService.addJob({ filePath: finalPath, type: 'process_zip' });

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
