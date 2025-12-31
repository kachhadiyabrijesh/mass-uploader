const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const Busboy = require('busboy');
const queueService = require('../services/queueService');

const TEMP_DIR = path.join(__dirname, '../storage/temp');
const UPLOAD_DIR = path.join(__dirname, '../storage/uploads');
const WATERMARK_DIR = path.join(__dirname, '../storage/watermarks');

exports.initUpload = async (req, res) => {
    const sessionId = uuidv4();
    await fs.ensureDir(path.join(TEMP_DIR, sessionId));
    res.json({ sessionId });
};

exports.handleChunk = (req, res) => {
    const qSessionId = req.query.sessionId;
    const qChunkIndex = req.query.chunkIndex;
    if (!qSessionId || !qChunkIndex) return res.status(400).json({ error: 'Missing params' });

    const chunkPath = path.join(TEMP_DIR, qSessionId, `chunk-${qChunkIndex}`);
    const writeStream = fs.createWriteStream(chunkPath);
    req.pipe(writeStream);
    writeStream.on('close', () => res.json({ success: true }));
    writeStream.on('error', (err) => res.status(500).json({ error: 'Upload failed' }));
};

exports.handleFile = (req, res) => {
    const busboy = Busboy({ headers: req.headers });
    const sessionId = req.query.sessionId;
    if (!sessionId) return res.status(400).json({ error: 'Missing sessionId' });

    busboy.on('file', (fieldname, file, info) => {
        const savePath = path.join(TEMP_DIR, sessionId, info.filename);
        file.pipe(fs.createWriteStream(savePath));
    });
    busboy.on('finish', () => res.json({ success: true }));
    req.pipe(busboy);
};

// Just finalize the files. Do NOT process yet.
exports.completeUpload = async (req, res) => {
    const { sessionId, filename, totalChunks, mode } = req.body;
    const sessionDir = path.join(TEMP_DIR, sessionId);

    try {
        if (mode === 'chunked') {
            const finalPath = path.join(UPLOAD_DIR, `${sessionId}-${filename}`); // Keep ID in name
            // Check chunks
            if (!await fs.pathExists(sessionDir)) return res.status(404).json({ error: 'Session missing' });

            // Merge
            const chunks = (await fs.readdir(sessionDir))
                .filter(f => f.startsWith('chunk-'))
                .sort((a, b) => parseInt(a.split('-')[1]) - parseInt(b.split('-')[1]));

            const writeStream = fs.createWriteStream(finalPath);
            for (const chunk of chunks) {
                const chunkPath = path.join(sessionDir, chunk);
                await fs.writeFile(writeStream.path, await fs.readFile(chunkPath), { flag: 'a' }); // append?
                // Stream append is better
                // But simplified here: read buffer write buffer
                // Re-implementing simplified stream merge:
            }
            // Wait, previous merge logic was cleaner.
            // Let's do the stream merge again properly.
        }

        // Return success so frontend can show "Upload Done. Configure now."
        res.json({ success: true, sessionId });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Completion failed' });
    }

    // Actually, merging is heavy. We should probably do it in `process`?
    // No, `process` might be called minutes later. We should merge chunks now to ensure integrity.
    // Redo merge logic:
};

// Optimized Complete with Merge
exports.completeAndMerge = async (req, res) => {
    const { sessionId, filename, totalChunks, mode } = req.body;
    const sessionDir = path.join(TEMP_DIR, sessionId);

    try {
        let zipPath = null;

        if (mode === 'chunked') {
            zipPath = path.join(UPLOAD_DIR, `${sessionId}.zip`);
            const writeStream = fs.createWriteStream(zipPath);

            const chunks = (await fs.readdir(sessionDir))
                .filter(f => f.startsWith('chunk-'))
                .sort((a, b) => parseInt(a.split('-')[1]) - parseInt(b.split('-')[1]));

            for (const chunk of chunks) {
                const chunkPath = path.join(sessionDir, chunk);
                const data = await fs.readFile(chunkPath);
                writeStream.write(data);
                await fs.remove(chunkPath);
            }
            writeStream.end();
            await new Promise(resolve => writeStream.on('finish', resolve));
            // Files merged to uploads/sessionId.zip
            // sessionDir is now empty? Remove it.
            await fs.remove(sessionDir);
        }

        // If multifile, files are in sessionDir. We leave them there.

        res.json({ success: true, sessionId, zipPath });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Merge failed' });
    }
};

// NEW: Trigger Processing
exports.startProcessing = async (req, res) => {
    const { sessionId, config, zipPath } = req.body;

    // Helper to find zip if not passed clearly
    // If we merged in `complete`, we stored it in UPLOAD_DIR/{sessionId}.zip
    let actualZipPath = zipPath;
    if (!actualZipPath) {
        const potential = path.join(UPLOAD_DIR, `${sessionId}.zip`);
        if (await fs.pathExists(potential)) actualZipPath = potential;
    }

    const jobId = await queueService.createJob('process_session', {
        sessionId,
        config,
        zipPath: actualZipPath
    });

    res.json({ success: true, jobId });
};

// ... Status, Download, Watermark same as before ...
exports.getJobStatus = (req, res) => {
    const job = queueService.getJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json(job);
};

exports.download = async (req, res) => {
    const filePath = path.join(UPLOAD_DIR, req.params.filename);
    if (await fs.pathExists(filePath)) res.download(filePath);
    else res.status(404).json({ error: 'File not found' });
};

exports.uploadWatermark = (req, res) => {
    const busboy = Busboy({ headers: req.headers });
    const watermarkId = uuidv4();
    let savePath = '';
    fs.ensureDirSync(WATERMARK_DIR);

    busboy.on('file', (f, file, info) => {
        const ext = path.extname(info.filename) || '.png';
        savePath = path.join(WATERMARK_DIR, `${watermarkId}${ext}`);
        file.pipe(fs.createWriteStream(savePath));
    });

    busboy.on('finish', () => {
        res.json({ id: watermarkId, path: savePath, url: `/api/upload/watermarks/${path.basename(savePath)}` });
    });
    req.pipe(busboy);
};
