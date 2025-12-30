import React from 'react';
import UploadManager from './components/UploadManager';
import './index.css';

function App() {
  return (
    <div className="app-container">
      <div className="card">
        <div className="header">
          <h1>Mass Image Uploader</h1>
          <p>Upload thousands of images via ZIP or folders.</p>
        </div>

        <UploadManager />
      </div>
    </div>
  );
}

export default App;
