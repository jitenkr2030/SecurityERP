'use strict';

// =================================================================
// File Storage Plugin — Upload, Process & Manage Files
// =================================================================

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

var FileStoragePlugin = {
  name: 'filestorage',
  version: '1.0.0',

  // --- Ensure directory exists ---
  ensureDir: function(dirPath) {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    return dirPath;
  },

  // --- Generate unique filename ---
  generateFilename: function(originalName, prefix) {
    var ext = originalName.split('.').pop().toLowerCase();
    var name = (prefix || 'file') + '_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    return name + '.' + ext;
  },

  // --- Validate file type ---
  validateFileType: function(mimeType, allowedTypes) {
    allowedTypes = allowedTypes || [];
    return allowedTypes.indexOf(mimeType) !== -1;
  },

  // --- Validate file size ---
  validateFileSize: function(sizeBytes, maxSizeMB) {
    maxSizeMB = maxSizeMB || 10;
    return sizeBytes <= maxSizeMB * 1024 * 1024;
  },

  // --- Move uploaded file ---
  moveFile: function(file, destination, callback) {
    this.ensureDir(path.dirname(destination));
    file.move(destination, callback);
  },

  // --- Delete file ---
  deleteFile: function(filePath) {
    return new Promise(function(resolve, reject) {
      if (!fs.existsSync(filePath)) {
        resolve(false);
        return;
      }
      fs.unlink(filePath, function(err) {
        if (err) reject(err);
        else resolve(true);
      });
    });
  },

  // --- Optimize image ---
  optimizeImage: function(inputPath, outputPath, options) {
    options = options || {};
    var maxWidth = options.maxWidth || 1200;
    var maxHeight = options.maxHeight || 1200;
    var quality = options.quality || 85;

    return sharp(inputPath)
      .resize(maxWidth, maxHeight, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: quality })
      .toFile(outputPath);
  },

  // --- Create thumbnail ---
  createThumbnail: function(inputPath, outputPath, options) {
    options = options || {};
    var size = options.size || 300;
    var quality = options.quality || 75;

    return sharp(inputPath)
      .resize(size, size, { fit: 'cover' })
      .webp({ quality: quality })
      .toFile(outputPath);
  },

  // --- Process image upload ---
  processImageUpload: function(file, category, options) {
    var self = this;
    var uploadPath = CONF('upload-path') || 'public/uploads/';
    var targetDir = uploadPath + (category || 'temp') + '/';
    self.ensureDir(targetDir);

    var filename = self.generateFilename(file.filename || file.originalName, 'img');
    var thumbFilename = filename.replace(/(\.\w+)$/, '_thumb$1');
    var webpFilename = filename.replace(/\.\w+$/, '.webp');
    var thumbWebpFilename = 'thumb_' + webpFilename;

    var buffer = fs.readFileSync(file.path || file.filename);
    var mainPath = targetDir + webpFilename;
    var thumbPath = targetDir + thumbWebpFilename;

    return sharp(buffer)
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: (options && options.quality) || 85 })
      .toFile(mainPath)
      .then(function() {
        return sharp(buffer)
          .resize(300, 300, { fit: 'cover' })
          .webp({ quality: 75 })
          .toFile(thumbPath);
      })
      .then(function() {
        return {
          filename: webpFilename,
          thumbnail: thumbWebpFilename,
          originalName: file.filename || file.originalName,
          type: 'image/webp',
          size: fs.statSync(mainPath).size,
          path: mainPath,
          url: 'uploads/' + (category || 'temp') + '/' + webpFilename,
          thumbnailUrl: 'uploads/' + (category || 'temp') + '/' + thumbWebpFilename
        };
      });
  },

  // --- Get file info ---
  getFileInfo: function(filePath) {
    try {
      var stats = fs.statSync(filePath);
      var ext = path.extname(filePath).toLowerCase();
      return {
        name: path.basename(filePath),
        extension: ext,
        size: stats.size,
        sizeFormatted: this.formatFileSize(stats.size),
        created: stats.birthtime,
        modified: stats.mtime,
        isImage: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'].indexOf(ext) !== -1,
        isPDF: ext === '.pdf'
      };
    } catch (e) {
      return null;
    }
  },

  // --- Format file size ---
  formatFileSize: function(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    var sizes = ['B', 'KB', 'MB', 'GB'];
    var i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + sizes[i];
  },

  // --- List files in directory ---
  listFiles: function(dirPath, extensions) {
    try {
      var files = fs.readdirSync(dirPath);
      if (extensions && extensions.length > 0) {
        files = files.filter(function(f) {
          var ext = path.extname(f).toLowerCase();
          return extensions.indexOf(ext) !== -1;
        });
      }
      return files;
    } catch (e) {
      return [];
    }
  },

  // --- Get upload directory size ---
  getDirectorySize: function(dirPath) {
    var totalSize = 0;
    try {
      var files = fs.readdirSync(dirPath);
      files.forEach(function(file) {
        var filePath = path.join(dirPath, file);
        var stat = fs.statSync(filePath);
        if (stat.isFile()) totalSize += stat.size;
      });
    } catch (e) {
      // Directory may not exist
    }
    return totalSize;
  },

  // --- Clean temp files ---
  cleanTempFiles: function(maxAgeHours) {
    maxAgeHours = maxAgeHours || 24;
    var tempDir = (CONF('upload-path') || 'public/uploads/') + 'temp/';
    if (!fs.existsSync(tempDir)) return 0;

    var now = Date.now();
    var maxAge = maxAgeHours * 60 * 60 * 1000;
    var cleaned = 0;

    var files = fs.readdirSync(tempDir);
    files.forEach(function(file) {
      var filePath = path.join(tempDir, file);
      var stat = fs.statSync(filePath);
      if (stat.isFile() && (now - stat.mtime.getTime()) > maxAge) {
        fs.unlinkSync(filePath);
        cleaned++;
      }
    });

    return cleaned;
  }
};

FILE_STORAGE = FileStoragePlugin;

F.logger.info('FileStorage plugin loaded');
module.exports = FileStoragePlugin;
