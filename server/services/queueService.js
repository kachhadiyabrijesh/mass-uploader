const fs = require('fs-extra');
const path = require('path');
const AdmZip = require('adm-zip');
const { v4: uuidv4 } = require('uuid');
const imageProcessor = require('./imageProcessor');

class QueueService {
    constructor() {
        this.jobs = {};
        this.UPLOAD_DIR = path.join(__dirname, '../storage/uploads');
        this.TEMP_DIR = path.join(__dirname, '../storage/temp');
    }

    async createJob(type, payload) {
        const jobId = uuidv4();
        this.jobs[jobId] = {
            id: jobId,
            type,
            status: 'pending',
            progress: 0,
            payload,
            result: null,
            error: null,
            createdAt: new Date()
        };
        this.processJob(jobId);
        return jobId;
    }

    async processJob(jobId) {
        const job = this.jobs[jobId];
        job.status = 'processing';

        try {
            if (job.type === 'process_session') {
                await this.handleProcessSession(job);
            }
            job.status = 'completed';
            job.progress = 100;
        } catch (err) {
            console.error(`Job ${jobId} failed:`, err);
            job.status = 'failed';
            job.error = err.message;
        }
    }

    async handleProcessSession(job) {
        const { sessionId, zipPath, config } = job.payload;
        // zipPath exists if it was a chunked ZIP upload.
        // If multifile, files are in TEMP_DIR/sessionId.

        const workDir = path.join(this.TEMP_DIR, sessionId);

        // 1. Prepare Workspace
        if (zipPath) {
            // Extract ZIP
            const zip = new AdmZip(zipPath);
            zip.extractAllTo(workDir, true);
            // Delete original zip to save space? Keep it for now.
        }

        // 2. Process Files Recursively
        if (config) {
            await this.processDirectory(workDir, config);
        }

        // 3. Create Final ZIP
        const downloadName = `processed-${Date.now()}.zip`;
        const downloadPath = path.join(this.UPLOAD_DIR, downloadName);

        const outputZip = new AdmZip();
        outputZip.addLocalFolder(workDir);
        outputZip.writeZip(downloadPath);

        // 4. Cleanup Temp
        try {
            await fs.remove(workDir);
            if (zipPath) await fs.remove(zipPath);
        } catch (e) { console.error("Cleanup failed", e); }

        job.result = { downloadUrl: `/api/upload/download/${downloadName}` };
    }

    async processDirectory(dirPath, config) {
        let items;
        try { items = await fs.readdir(dirPath, { withFileTypes: true }); }
        catch (e) { return; }

        for (const item of items) {
            const itemPath = path.join(dirPath, item.name);
            if (item.isDirectory()) {
                await this.processDirectory(itemPath, config);
            } else if (item.isFile() && /\.(jpg|jpeg|png|webp)$/i.test(item.name)) {
                const tempPath = itemPath + '.tmp';
                try {
                    await imageProcessor.process(itemPath, tempPath, config);
                    await fs.move(tempPath, itemPath, { overwrite: true });
                } catch (err) {
                    console.error(`Failed to process ${item.name}`, err);
                    if (await fs.pathExists(tempPath)) await fs.remove(tempPath);
                }
            }
        }
    }

    getJob(jobId) {
        return this.jobs[jobId];
    }
}

module.exports = new QueueService();
