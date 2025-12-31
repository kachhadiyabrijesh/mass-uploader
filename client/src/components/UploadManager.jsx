import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { api } from '../services/api';
import clsx from 'clsx';
import { ProcessingPanel } from './ProcessingPanel';

// Icons (Inline SVG for simplicity)
const CloudUploadIcon = () => (
    <svg className="w-16 h-16 text-blue-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
    </svg>
);

const CheckCircleIcon = () => (
    <svg className="w-16 h-16 text-green-400 mb-4 animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

const CHUNK_SIZE = 10 * 1024 * 1024;

export default function UploadManager() {
    const [status, setStatus] = useState('idle');
    const [progress, setProgress] = useState(0);
    const [message, setMessage] = useState('');
    const [downloadUrl, setDownloadUrl] = useState(null);
    const [batchInfo, setBatchInfo] = useState({ current: 0, total: 0 });
    const [sessionData, setSessionData] = useState(null);
    const [config, setConfig] = useState(null);
    const [startTime, setStartTime] = useState(null);
    const [endTime, setEndTime] = useState(null);

    const onDrop = useCallback(async (acceptedFiles) => {
        if (acceptedFiles.length === 0) return;

        setStatus('uploading');
        setProgress(0);
        setDownloadUrl(null);
        setSessionData(null);
        setStartTime(Date.now());
        setEndTime(null);
        setMessage('Uploading files to secure staging...');

        try {
            const { sessionId } = await api.initUpload('batch', 1, 0);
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
        setMessage(`Uploading ${file.name} (High-Speed Chunked)...`);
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
        setMessage('Verifying chunks...');
        const res = await api.complete(sessionId, file.name, totalChunks, 'chunked');
        enterConfigPhase(sessionId, 'chunked', res.zipPath);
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
                        api.complete(sessionId, 'batch', 0, 'multifile')
                            .then(res => resolve(enterConfigPhase(sessionId, 'multifile', null)))
                            .catch(reject);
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
                        .catch(err => { activeReqs--; next(); });
                }
            };
            next();
        });
    };

    const enterConfigPhase = (sessionId, mode, zipPath) => {
        setStatus('uploaded_config');
        setMessage('Upload Complete');
        setSessionData({ sessionId, mode, zipPath });
        setProgress(100);
    };

    const handleStartProcessing = async () => {
        if (!sessionData) return;
        setStatus('processing');
        setProgress(0);
        setMessage('Creating your masterpiece...');
        try {
            const { jobId } = await api.process(sessionData.sessionId, config, sessionData.zipPath);
            pollJob(jobId);
        } catch (err) {
            setStatus('error');
            setMessage(err.message);
        }
    };

    const pollJob = (id) => {
        const interval = setInterval(async () => {
            try {
                const res = await api.getJobStatus(id);
                if (res.status === 'completed') {
                    setStatus('completed');
                    setMessage('Processing Complete!');
                    setEndTime(Date.now());
                    if (res.result?.downloadUrl) setDownloadUrl(res.result.downloadUrl);
                    clearInterval(interval);
                    setProgress(100);
                } else if (res.status === 'failed') {
                    setStatus('error');
                    setMessage('Failed: ' + res.error);
                    clearInterval(interval);
                } else if (res.status === 'processing') {
                    setProgress(prev => Math.min(prev + 1, 95));
                }
            } catch (e) { }
        }, 1000);
    };

    const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop });
    const getDuration = () => startTime && endTime ? ((endTime - startTime) / 1000).toFixed(1) + 's' : '';

    return (
        <div className="w-full">
            {/* Upload Area */}
            {status === 'idle' && (
                <div
                    {...getRootProps()}
                    className={clsx(
                        "border-3 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-300 group",
                        isDragActive ? "border-blue-400 bg-blue-500/10 dropzone-active" : "border-gray-600 hover:border-gray-500 hover:bg-white/5"
                    )}
                >
                    <input {...getInputProps()} />
                    <div className="flex flex-col items-center">
                        <CloudUploadIcon />
                        <p className="text-2xl font-bold text-gray-200 group-hover:text-white transition-colors">
                            {isDragActive ? "Drop it like it's hot!" : "Drag & Drop Files"}
                        </p>
                        <p className="text-gray-400 mt-2">
                            Support for <span className="text-blue-400 font-medium">ZIP Archives</span> or Multiple Files
                        </p>
                    </div>
                </div>
            )}

            {/* Config Phase */}
            {status === 'uploaded_config' && (
                <div className="animate-fade-in">
                    <div className="flex items-center justify-center gap-3 p-4 mb-8 bg-green-500/10 border border-green-500/20 rounded-xl">
                        <svg className="w-6 h-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                        <span className="text-green-300 font-semibold">Upload Successful. Now customize your output.</span>
                    </div>

                    <ProcessingPanel onChange={setConfig} />

                    <div className="mt-8 text-center">
                        <button
                            onClick={handleStartProcessing}
                            className="px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-lg font-bold rounded-xl shadow-lg shadow-blue-500/20 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                        >
                            🚀 Start Processing
                        </button>
                    </div>
                </div>
            )}

            {/* Status & Progress */}
            {['uploading', 'processing', 'completed', 'error'].includes(status) && (
                <div className="mt-8 animate-fade-in">
                    <div className="flex justify-between items-center mb-3">
                        <div>
                            <h3 className="text-xl font-bold text-gray-100 capitalize">{status === 'completed' ? 'Success!' : status + '...'}</h3>
                            <p className="text-gray-400 text-sm">{message}</p>
                        </div>
                        {status === 'completed' && (
                            <div className="text-right">
                                <p className="text-xs text-gray-500 uppercase tracking-wider">Total Time</p>
                                <p className="text-xl font-mono text-green-400">{getDuration()}</p>
                            </div>
                        )}
                    </div>

                    <div className="h-4 bg-gray-700/50 rounded-full overflow-hidden backdrop-blur-sm border border-white/5">
                        <div
                            className={clsx(
                                "h-full transition-all duration-300 ease-out",
                                status === 'error' ? "bg-red-500" :
                                    status === 'completed' ? "bg-green-500" :
                                        "bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 relative overflow-hidden"
                            )}
                            style={{ width: `${progress}%` }}
                        >
                            {/* Shimmer effect */}
                            {status !== 'completed' && status !== 'error' && (
                                <div className="absolute inset-0 bg-white/20 animate-[shimmer_2s_infinite] skew-x-12 translate-x-[-100%]"></div>
                            )}
                        </div>
                    </div>

                    <div className="flex justify-between mt-2 text-xs text-gray-500 font-mono">
                        <span>{progress}%</span>
                        <span>{batchInfo.current > 0 ? `${batchInfo.current}/${batchInfo.total} chunks` : ''}</span>
                    </div>

                    {status === 'completed' && downloadUrl && (
                        <div className="mt-8 text-center animate-fade-in">
                            <CheckCircleIcon />
                            <a
                                href={`${api.API_BASE.replace('/api/upload', '')}${downloadUrl}`}
                                className="inline-flex items-center gap-3 px-8 py-4 bg-green-500 hover:bg-green-400 text-white rounded-xl font-bold shadow-lg shadow-green-500/20 transition-all transform hover:scale-[1.02]"
                                target="_blank"
                                rel="noreferrer"
                            >
                                <span>Download ZIP</span>
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                            </a>
                            <div className="mt-6">
                                <button
                                    onClick={() => { setStatus('idle'); setProgress(0); setMessage(''); setDownloadUrl(null); }}
                                    className="text-gray-400 hover:text-white underline transition-colors"
                                >
                                    Start New Session
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
