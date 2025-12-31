import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/upload';

export const api = {
    API_BASE,

    async initUpload(filename, totalChunks, totalSize) {
        const response = await axios.post(`${API_BASE}/init`, {
            filename, totalChunks, totalSize
        });
        return response.data;
    },

    async uploadChunk(sessionId, chunk, chunkIndex) {
        return axios.post(`${API_BASE}/chunk`, chunk, {
            params: { sessionId, chunkIndex },
            headers: { 'Content-Type': 'application/octet-stream' }
        });
    },

    async uploadFile(sessionId, file) {
        const formData = new FormData();
        formData.append('file', file);
        return axios.post(`${API_BASE}/file`, formData, {
            params: { sessionId },
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },

    async complete(sessionId, filename, totalChunks, mode) {
        const response = await axios.post(`${API_BASE}/complete`, {
            sessionId, filename, totalChunks, mode
        });
        return response.data; // returns { success, sessionId, zipPath? }
    },

    // New Process Trigger
    async process(sessionId, config, zipPath) {
        const response = await axios.post(`${API_BASE}/process`, {
            sessionId, config, zipPath
        });
        return response.data; // returns { success, jobId }
    },

    async getJobStatus(jobId) {
        const response = await axios.get(`${API_BASE}/job/${jobId}`);
        return response.data;
    },

    async uploadWatermark(file) {
        const formData = new FormData();
        formData.append('file', file);
        const response = await axios.post(`${API_BASE}/watermark`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    }
};
