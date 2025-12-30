import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/upload';

export const api = {
    init: async () => {
        const res = await axios.post(`${API_BASE}/init`, {});
        return res.data;
    },

    uploadChunk: async (sessionId, chunk, chunkIndex) => {
        // Stream the chunk - axios is not best for streaming from browser file slice, but basic POST works
        /* 
           Browser File.slice() returns a Blob.
           We can send this Blob as binary body using req.pipe in backend?
           My implementation in uploadController.js handleChunk uses req.pipe(writeStream).
           This means it expects the BODY to be the file content, or uses Busboy?
           My implementation uses Busboy!
           So I must send multipart/form-data.
        */
        const formData = new FormData();
        // formData.append('sessionId', sessionId); // backend uses query param now
        // formData.append('chunkIndex', chunkIndex);
        formData.append('file', chunk, 'blob'); // Name 'file' is important for busboy

        return axios.post(`${API_BASE}/chunk`, chunk, {
            params: { sessionId, chunkIndex },
            headers: {
                'Content-Type': 'application/octet-stream'
                /* Wait, if I use req.pipe(writeStream) in backend, I expect raw stream?
                   The `uploadController.js` handleChunk used `req.pipe` ONLY IF it was raw stream?
                   BUT I used `Busboy({ headers: req.headers })`.
                   So backend EXPECTS multipart.
                   My `handleChunk` code:
                     const chunkPath = ...
                     const writeStream = fs.createWriteStream(chunkPath);
                     req.pipe(writeStream);
                     
                   Wait! `req.pipe(writeStream)` pipes the ENTIRE request body (which is multipart data including boundaries) into the file.
                   This is WRONG if I use Busboy lines above it.
                   The Busboy code was: `busboy.on('file', ...file.pipe(writeStream)...)`.
                   BUT Then I removed correct Busboy usage and did `req.pipe(writeStream)` directly in one version?
                   Let's re-read the Latest `uploadController.js` I wrote in Step 87.
                   
                   Step 87 Code:
                   exports.handleChunk = (req, res) => {
                       const busboy = Busboy({ headers: req.headers }); // initialized but unused?
                       ...
                       const writeStream = fs.createWriteStream(chunkPath);
                       req.pipe(writeStream); // PIPING RAW REQUEST TO FILE!
                   }
                   
                   CRITICAL BUG: If I pipe `req` to file, I am writing the HTTP Body.
                   If client sends Multipart, the file will contain boundaries. Corrupting it.
                   If client sends generic binary (octet-stream), it works.
                   
                   Decision: I will use octet-stream for chunks. It's faster and simpler.
                   So `handleChunk` backend is correct for `application/octet-stream`.
                   BUT `Busboy` usage in it is trash/unused.
                   
                   I will fix `uploadController.js` to remove Busboy from `handleChunk` to avoid confusion or errors,
                   OR I will use Busboy properly.
                   Given "req.pipe(writeStream)", I am committed to Octet-Stream.
                   
                   So Client `uploadChunk` must send RAW BLOB, not FormData.
                */
            }
        });
    },

    uploadFile: async (sessionId, file) => {
        // For individual files, we use Busboy in `handleFile`.
        // So we MUST use FormData.
        const formData = new FormData();
        formData.append('file', file);

        return axios.post(`${API_BASE}/file`, formData, {
            params: { sessionId }
        });
    },

    complete: async (data) => {
        const res = await axios.post(`${API_BASE}/complete`, data);
        return res.data;
    },

    getJobStatus: async (jobId) => {
        return axios.get(`${API_BASE}/job/${jobId}`);
    }
};
