import React, { useState, useCallback, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { api } from '../services/api';
import clsx from 'clsx';

const CHUNK_SIZE = 10 * 1024 * 1024; // 10MB

export default function UploadManager() {
    const [status, setStatus] = useState('idle'); // idle, uploading, processing, completed, error
    const [progress, setProgress] = useState(0);
    const [message, setMessage] = useState('');
    const [jobId, setJobId] = useState(null);
    const [batchInfo, setBatchInfo] = useState({ current: 0, total: 0 });

    const onDrop = useCallback(async (acceptedFiles) => {
        if (acceptedFiles.length === 0) return;

        setStatus('uploading');
        setProgress(0);
        setMessage('Initializing upload...');

        try {
            const { sessionId } = await api.init();

            const isSingleZip = acceptedFiles.length === 1 && acceptedFiles[0].name.endsWith('.zip');

            if (isSingleZip) {
                await uploadChunked(sessionId, acceptedFiles[0]);
            } else {
                await uploadMultifile(sessionId, acceptedFiles);
            }

        } catch (err) {
            console.error(err);
            setStatus('error');
            setMessage('Upload failed: ' + err.message);
        }
    }, []);

    const uploadChunked = async (sessionId, file) => {
        setMessage(`Uploading ${file.name} (Chunked)...`);
        const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

        for (let i = 0; i < totalChunks; i++) {
            const start = i * CHUNK_SIZE;
            const end = Math.min(start + CHUNK_SIZE, file.size);
            const chunk = file.slice(start, end);

            await api.uploadChunk(sessionId, chunk, i);

            const pct = Math.round(((i + 1) / totalChunks) * 100);
            setProgress(pct);
            setBatchInfo({ current: i + 1, total: totalChunks });
        }

        finishUpload(sessionId, file.name, totalChunks, 'chunked');
    };

    const uploadMultifile = async (sessionId, files) => {
        setMessage(`Uploading ${files.length} files...`);

        let fileIndex = 0;
        let activeReqs = 0;
        const MAX_CONCURRENT = 5;
        const total = files.length;

        return new Promise((resolve, reject) => {
            const next = () => {
                if (fileIndex >= total) {
                    if (activeReqs === 0) {
                        finishUpload(sessionId, 'batch_upload', 0, 'multifile').then(resolve).catch(reject);
                    }
                    return;
                }

                while (activeReqs < MAX_CONCURRENT && fileIndex < total) {
                    const file = files[fileIndex++];
                    activeReqs++;

                    api.uploadFile(sessionId, file)
                        .then(() => {
                            activeReqs--;
                            setProgress(Math.round((fileIndex / total) * 100));
                            setBatchInfo({ current: fileIndex, total });
                            next();
                        })
                        .catch(err => {
                            console.error('File failed', file.name, err);
                            activeReqs--;
                            next();
                        });
                }
            };

            next();
        });
    };

    const finishUpload = async (sessionId, filename, totalChunks, mode) => {
        setMessage('Finalizing...');
        const { jobId } = await api.complete({ sessionId, filename, totalChunks, mode });
        setJobId(jobId);
        setStatus('processing');
        pollJob(jobId);
    };

    const pollJob = (id) => {
        const interval = setInterval(async () => {
            try {
                const res = await api.getJobStatus(id);
                if (res.data.status === 'completed') {
                    setStatus('completed');
                    setMessage('Processing Complete!');
                    clearInterval(interval);
                } else if (res.data.status === 'failed') {
                    setStatus('error');
                    setMessage('Processing Failed');
                    clearInterval(interval);
                }
            } catch (e) { }
        }, 1000);
    };

    const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop });

    return (
        <div className="w-full">
            <div
                {...getRootProps()}
                className={clsx(
                    "dropzone",
                    isDragActive && "active"
                )}
            >
                <input {...getInputProps()} />
                {isDragActive ? (
                    <p style={{ color: 'var(--primary)', fontWeight: 'bold', fontSize: '1.25rem' }}>Drop the files here...</p>
                ) : (
                    <div>
                        <p style={{ fontSize: '1.125rem', color: '#374151' }}>Drag & drop files here, or click to select files</p>
                        <p style={{ fontSize: '0.875rem', color: '#6b7280', marginTop: '0.5rem' }}>Supports ZIP archives (Recommended) or thousands of individual files.</p>
                    </div>
                )}
            </div>

            {status !== 'idle' && (
                <div className="status-panel">
                    <h3 style={{ fontWeight: 'bold', marginBottom: '0.5rem', textTransform: 'capitalize' }}>{status}...</h3>
                    <p style={{ color: '#4b5563', marginBottom: '1rem' }}>{message}</p>

                    <div className="progress-track">
                        <div
                            className="progress-fill"
                            style={{ width: `${progress}%` }}
                        ></div>
                    </div>
                    <div className="stats">
                        <span>{progress}%</span>
                        <span>{batchInfo.current} / {batchInfo.total} items</span>
                    </div>
                </div>
            )}
        </div>
    );
}
