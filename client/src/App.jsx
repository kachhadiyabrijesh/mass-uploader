import React from 'react';
import UploadManager from './components/UploadManager';

function App() {
  return (
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8 flex flex-col items-center">

      {/* Header */}
      <header className="mb-12 text-center animate-fade-in">
        <h1 className="text-5xl font-extrabold pb-2 bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-purple-500 to-pink-500">
          Mass Image Uploader
        </h1>
        <p className="mt-4 text-lg text-gray-400 max-w-2xl mx-auto">
          Process thousands of images locally or in the cloud.
          <span className="text-gray-300 font-medium"> Watermark, Resize, and Convert</span> in seconds.
        </p>
      </header>

      {/* Main Card */}
      <main className="w-full max-w-3xl">
        <div className="glass-panel rounded-2xl p-8 backdrop-blur-xl">
          <UploadManager />
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-16 text-gray-500 text-sm">
        <p>Enterprise Grade Image Processing • Secure & Fast</p>
      </footer>
    </div>
  );
}

export default App;
