const express = require('express');
const cors = require('cors');
const fs = require('fs-extra');
const path = require('path');
const uploadRoutes = require('./routes/uploadRoutes');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/upload', uploadRoutes);
// Static for watermarks (so frontend can show previews)
app.use('/api/upload/watermarks', express.static(path.join(__dirname, 'storage/watermarks')));

// Friendly Landing Page
app.get('/', (req, res) => {
    res.send(`
        <h1>Mass Upload API is Running 🚀</h1>
        <p>This is the backend server.</p>
        <p>👉 Please visit the Frontend App here: <a href="http://localhost:5173">http://localhost:5173</a></p>
    `);
});

// Storage Init
const UPLOAD_DIR = path.join(__dirname, 'storage', 'uploads');
const TEMP_DIR = path.join(__dirname, 'storage', 'temp');

fs.ensureDirSync(UPLOAD_DIR);
fs.ensureDirSync(TEMP_DIR);

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Storage initialized at: ${UPLOAD_DIR}`);
});
