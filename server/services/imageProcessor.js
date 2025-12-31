const sharp = require('sharp');
const path = require('path');
const fs = require('fs').promises;

class ImageProcessor {
    /**
     * Process an image with resize, output format, and watermark
     */
    async process(inputPath, outputPath, options = {}) {
        let pipeline = sharp(inputPath);

        // 1. Resize
        if (options.resize && (options.resize.width || options.resize.height)) {
            pipeline = pipeline.resize({
                width: options.resize.width ? parseInt(options.resize.width) : null,
                height: options.resize.height ? parseInt(options.resize.height) : null,
                fit: 'inside',
                withoutEnlargement: true
            });
        }

        // 2. Watermark
        if (options.watermark && options.watermark.path) {
            try {
                const metadata = await sharp(inputPath).metadata();

                // Scale watermark to 20% of image width
                // Ensure metadata.width is available (it should be for valid images)
                const targetWmWidth = Math.round((metadata.width || 1000) * 0.2);

                const resizedWm = await sharp(options.watermark.path)
                    .resize({ width: targetWmWidth })
                    .toBuffer();

                // Create global opacity composite if possible?
                // For now, standard overlay
                pipeline = pipeline.composite([{
                    input: resizedWm,
                    gravity: options.watermark.position || 'southeast',
                    blend: 'over'
                    // To support opacity properly without easy sharp native global-alpha, 
                    // we accept standard overlay for now.
                }]);

            } catch (err) {
                console.error("Watermark error:", err);
            }
        }

        // 3. Format / Output
        const formatType = options.format?.type || 'original';
        const quality = options.format?.quality || 90;

        // If 'original', we deduce from inputPath extension or just don't format-convert explicitly
        // However, 'toFile' needs to know what to write if we changed the buffer.
        // Sharp defaults to input format if not specified, UNLESS we change extension in outputPath.

        // Let's determine the output format
        let targetFormat = formatType;
        if (targetFormat === 'original') {
            // We don't call .jpeg() or .png(). Sharp preserves input format by default if possible.
            // But we want to apply quality?
            // If we don't specify format, we can't easily set quality for *any* format generically 
            // without knowing it.
            // Let's check input metadata OR just trust Sharp defaults.
            // Sharp automatically matches output extension in toFile(outputPath).
            // Since temp files might have .tmp, we should ensure outputPath has correct extension?
            // In queueService, we use itemPath + '.tmp'. 
            // If itemPath is 'image.jpg', temp is 'image.jpg.tmp'.
            // Sharp infers from file name usually. 'image.jpg.tmp' might confuse it.

            // Safer: Explicitly use metadata format if 'original'
            const meta = await sharp(inputPath).metadata();
            targetFormat = meta.format;
        }

        if (targetFormat === 'jpeg' || targetFormat === 'jpg') {
            pipeline = pipeline.jpeg({ quality, mozjpeg: true });
        } else if (targetFormat === 'png') {
            pipeline = pipeline.png({ quality, compressionLevel: 9 });
        } else if (targetFormat === 'webp') {
            pipeline = pipeline.webp({ quality });
        }

        // If we are writing to a .tmp file, Sharp might not infer format correctly if we didn't use .jpeg() etc.
        // So we relied on the above block to set the stream format.

        await pipeline.toFile(outputPath);
        return outputPath;
    }
}

module.exports = new ImageProcessor();
