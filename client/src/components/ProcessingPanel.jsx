import React, { useState, useEffect } from 'react';
import { api } from '../services/api';

export function ProcessingPanel({ onChange }) {
    const [config, setConfig] = useState({
        resize: { width: '', height: '' },
        format: { type: 'original', quality: 90 },
        watermark: { path: null, opacity: 0.5, position: 'southeast' }
    });
    const [recentWatermarks, setRecentWatermarks] = useState([]);
    const [uploadingWm, setUploadingWm] = useState(false);

    useEffect(() => {
        const saved = localStorage.getItem('recentWatermarks');
        if (saved) setRecentWatermarks(JSON.parse(saved));
    }, []);

    const updateConfig = (newPartial) => {
        const newConfig = { ...config, ...newPartial };
        setConfig(newConfig);
        onChange(newConfig);
    };

    const handleWmUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setUploadingWm(true);
        try {
            const { path: serverPath, url } = await api.uploadWatermark(file);
            updateConfig({ watermark: { ...config.watermark, path: serverPath } });

            const newItem = { url, path: serverPath, id: Date.now() };
            const newHistory = [newItem, ...recentWatermarks].slice(0, 5);
            setRecentWatermarks(newHistory);
            localStorage.setItem('recentWatermarks', JSON.stringify(newHistory));
        } catch (err) {
            console.error(err);
        } finally {
            setUploadingWm(false);
        }
    };

    const selectWatermark = (wm) => {
        updateConfig({ watermark: { ...config.watermark, path: wm.path } });
    };

    return (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-sm animate-fade-in text-left">
            <h3 className="text-xl font-bold mb-6 text-gray-200 border-b border-gray-700 pb-2">Configuration</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Left Col: Watermark */}
                <div>
                    <h4 className="flex items-center gap-2 font-medium text-blue-400 mb-4 uppercase tracking-wider text-xs">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        Watermark / Logo
                    </h4>

                    {/* Recent Gallery */}
                    {recentWatermarks.length > 0 && (
                        <div className="mb-6">
                            <label className="block text-xs text-gray-500 mb-2">Recent Used:</label>
                            <div className="flex gap-3">
                                {recentWatermarks.map(wm => (
                                    <button
                                        key={wm.id}
                                        onClick={() => selectWatermark(wm)}
                                        className={`relative group rounded-lg overflow-hidden border-2 transition-all ${config.watermark.path === wm.path ? 'border-blue-500 shadow-lg shadow-blue-500/30' : 'border-transparent hover:border-gray-500'}`}
                                    >
                                        <img
                                            src={`${api.API_BASE.replace('/api/upload', '')}${wm.url.replace('/api/upload', '')}`} // Fix URL
                                            alt="wm"
                                            className="w-14 h-14 object-contain bg-gray-800"
                                        />
                                        {config.watermark.path === wm.path && (
                                            <div className="absolute inset-0 bg-blue-500/20 flex items-center justify-center">
                                                <div className="w-2 h-2 bg-white rounded-full"></div>
                                            </div>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Upload */}
                    <div className="mb-6">
                        <label className="block text-sm text-gray-400 mb-2">Upload New Logo</label>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleWmUpload}
                            disabled={uploadingWm}
                            className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-500 cursor-pointer glass-input rounded-lg p-2"
                        />
                    </div>

                    {/* Controls */}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-gray-500 uppercase mb-2">Position</label>
                            <select
                                value={config.watermark.position}
                                onChange={(e) => updateConfig({ watermark: { ...config.watermark, position: e.target.value } })}
                                className="glass-input w-full rounded-lg px-3 py-2 text-sm"
                            >
                                <option className="bg-gray-800" value="southeast">↘️ Bottom Right</option>
                                <option className="bg-gray-800" value="southwest">↙️ Bottom Left</option>
                                <option className="bg-gray-800" value="northeast">↗️ Top Right</option>
                                <option className="bg-gray-800" value="northwest">↖️ Top Left</option>
                                <option className="bg-gray-800" value="center">🎯 Center</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-gray-500 uppercase mb-2">Opacity: {Math.round(config.watermark.opacity * 100)}%</label>
                            <input
                                type="range"
                                min="0.1"
                                max="1"
                                step="0.1"
                                value={config.watermark.opacity}
                                onChange={(e) => updateConfig({ watermark: { ...config.watermark, opacity: parseFloat(e.target.value) } })}
                                className="w-full mt-2 accent-blue-500"
                            />
                        </div>
                    </div>
                </div>

                {/* Right Col: Output */}
                <div>
                    <h4 className="flex items-center gap-2 font-medium text-purple-400 mb-4 uppercase tracking-wider text-xs">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" /></svg>
                        Output Settings
                    </h4>

                    <div className="mb-6">
                        <label className="block text-xs font-medium text-gray-500 uppercase mb-2">Format</label>
                        <select
                            value={config.format.type}
                            onChange={(e) => updateConfig({ format: { ...config.format, type: e.target.value } })}
                            className="glass-input w-full rounded-lg px-3 py-2 text-sm"
                        >
                            <option className="bg-gray-800" value="original">✨ Keep Original (Default)</option>
                            <option className="bg-gray-800" value="jpeg">📸 Convert to JPEG</option>
                            <option className="bg-gray-800" value="png">🖼️ Convert to PNG</option>
                            <option className="bg-gray-800" value="webp">🌐 Convert to WEBP</option>
                        </select>
                    </div>

                    <div className="mb-6">
                        <label className="block text-xs font-medium text-gray-500 uppercase mb-2">Resize (Max Dimensions)</label>
                        <div className="flex gap-3">
                            <input
                                type="number"
                                placeholder="Width (px)"
                                value={config.resize.width}
                                onChange={(e) => updateConfig({ resize: { ...config.resize, width: e.target.value } })}
                                className="glass-input w-1/2 rounded-lg px-3 py-2 text-sm placeholder-gray-600"
                            />
                            <input
                                type="number"
                                placeholder="Height (px)"
                                value={config.resize.height}
                                onChange={(e) => updateConfig({ resize: { ...config.resize, height: e.target.value } })}
                                className="glass-input w-1/2 rounded-lg px-3 py-2 text-sm placeholder-gray-600"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-gray-500 uppercase mb-2">Quality: {config.format.quality}%</label>
                        <input
                            type="range"
                            min="10"
                            max="100"
                            value={config.format.quality}
                            onChange={(e) => updateConfig({ format: { ...config.format, quality: parseInt(e.target.value) } })}
                            className="w-full mt-2 accent-purple-500"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
