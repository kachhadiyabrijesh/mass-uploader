const fs = require('fs-extra');
const path = require('path');
const AdmZip = require('adm-zip');

const jobs = {};

exports.addJob = (data) => {
    const jobId = Math.random().toString(36).substring(7);
    jobs[jobId] = { id: jobId, status: 'pending', progress: 0, result: null, ...data };

    // Trigger processing
    processJob(jobId);

    return jobId;
};

exports.getJob = (jobId) => {
    return jobs[jobId];
};

async function processJob(jobId) {
    const job = jobs[jobId];
    job.status = 'processing';

    try {
        if (job.type === 'process_zip') {
            await processZip(job);
        } else if (job.type === 'create_zip') {
            await createZip(job);
        }
    } catch (err) {
        console.error(`Job ${jobId} failed:`, err);
        job.status = 'failed';
        job.error = err.message;
    }
}

async function createZip(job) {
    // job.filePath is the directory of files
    const zip = new AdmZip();
    zip.addLocalFolder(job.filePath);

    const outputPath = path.join(__dirname, '../storage/uploads', `archive-${job.id}.zip`);
    fs.ensureDirSync(path.dirname(outputPath));

    zip.writeZip(outputPath);

    // Cleanup source directory?
    // await fs.remove(job.filePath); 

    job.status = 'completed';
    job.result = { path: outputPath };
}

async function processZip(job) {
    const zip = new AdmZip(job.filePath);
    const zipEntries = zip.getEntries();
    const total = zipEntries.length;

    // Simulate processing
    let count = 0;

    const extractionPath = job.filePath + '_extracted';
    fs.ensureDirSync(extractionPath);

    // We can extract all at once, but for "progress" we'll iterate
    // Note: AdmZip synchronous is blocking, but for this demo it's fine.
    // Ideally use 'yauzl' or 'unzipper' for streams.

    zip.extractAllTo(extractionPath, true);

    // Verify count/simulate progress
    // Since extractAllTo is sync, we just jump to 100%
    job.progress = 100;
    job.status = 'completed';
    job.result = { totalFiles: total, path: extractionPath };
}
