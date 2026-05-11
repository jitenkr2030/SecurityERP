'use strict';

// =================================================================
// Uploads API — File Upload & Management
// =================================================================

const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

exports.install = function() {
  F.route('/api/uploads', api_upload, ['authorize', 'post']);
  F.route('/api/uploads/image', api_upload_image, ['authorize', 'post']);
  F.route('/api/uploads/{filename}', api_serve, ['authorize']);
  F.route('/api/uploads/{filename}', api_delete, ['authorize', 'delete']);
};

function api_upload() {
  var self = this;

  self.files(function(files) {
    if (!files || files.length === 0) {
      return ERROR_RESPONSE(self.res, 'No file provided', 400);
    }

    var file = files[0];
    var maxSize = parseInt(CONF('default-maximum-file-size') || 10) * 1024 * 1024;

    if (file.length > maxSize) {
      return ERROR_RESPONSE(self.res, 'File size exceeds maximum limit of ' + (maxSize / 1024 / 1024) + 'MB', 400);
    }

    var allowedTypes = CONSTANTS.ALLOWED_IMAGE_TYPES.concat(CONSTANTS.ALLOWED_DOCUMENT_TYPES);
    if (allowedTypes.indexOf(file.type) === -1) {
      return ERROR_RESPONSE(self.res, 'File type not allowed. Allowed: JPEG, PNG, GIF, WebP, PDF, DOC, DOCX', 400);
    }

    var ext = file.filename.split('.').pop().toLowerCase();
    var category = self.body.category || 'temp';
    var uploadDir = CONF('upload-path') + category + '/';

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    var filename = category + '_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8) + '.' + ext;

    file.move(uploadDir + filename, function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'File upload failed: ' + err.message, 500);

      var fileData = {
        filename: filename,
        originalName: file.filename,
        type: file.type,
        size: file.length,
        category: category,
        url: 'uploads/' + category + '/' + filename,
        uploadedBy: self.req.user.id,
        uploadedAt: new Date().toISOString()
      };

      SUCCESS_RESPONSE(self.res, fileData, 'File uploaded successfully', 201);
    });
  });
}

function api_upload_image() {
  var self = this;

  self.files(function(files) {
    if (!files || files.length === 0) {
      return ERROR_RESPONSE(self.res, 'No image provided', 400);
    }

    var file = files[0];

    if (CONSTANTS.ALLOWED_IMAGE_TYPES.indexOf(file.type) === -1) {
      return ERROR_RESPONSE(self.res, 'Only image files are allowed (JPEG, PNG, GIF, WebP)', 400);
    }

    var category = self.body.category || 'temp';
    var uploadDir = CONF('upload-path') + category + '/';

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    var filename = 'img_' + Date.now() + '.webp';
    var thumbFilename = 'thumb_' + Date.now() + '.webp';

    // Process and optimize image
    var buffer = fs.readFileSync(file.path || file.filename);

    sharp(buffer)
      .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toFile(uploadDir + filename)
      .then(function() {
        return sharp(buffer)
          .resize(300, 300, { fit: 'cover' })
          .webp({ quality: 75 })
          .toFile(uploadDir + thumbFilename);
      })
      .then(function() {
        var fileData = {
          filename: filename,
          thumbnail: thumbFilename,
          originalName: file.filename,
          type: 'image/webp',
          category: category,
          url: 'uploads/' + category + '/' + filename,
          thumbnailUrl: 'uploads/' + category + '/' + thumbFilename,
          uploadedBy: self.req.user.id,
          uploadedAt: new Date().toISOString()
        };

        SUCCESS_RESPONSE(self.res, fileData, 'Image uploaded and optimized', 201);
      })
      .catch(function(err) {
        // Fallback: save original file
        file.move(uploadDir + filename, function(moveErr) {
          if (moveErr) return ERROR_RESPONSE(self.res, 'Image upload failed', 500);
          SUCCESS_RESPONSE(self.res, {
            filename: filename,
            originalName: file.filename,
            type: file.type,
            url: 'uploads/' + category + '/' + filename
          }, 'Image uploaded', 201);
        });
      });
  });
}

function api_serve(filename) {
  var self = this;
  var categories = ['guards', 'incidents', 'visitors', 'temp'];
  var filePath = null;

  for (var i = 0; i < categories.length; i++) {
    var testPath = CONF('upload-path') + categories[i] + '/' + filename;
    if (fs.existsSync(testPath)) {
      filePath = testPath;
      break;
    }
  }

  if (!filePath) {
    return ERROR_RESPONSE(self.res, 'File not found', 404);
  }

  self.res.sendFile(filePath);
}

function api_delete(filename) {
  var self = this;
  var categories = ['guards', 'incidents', 'visitors', 'temp'];
  var filePath = null;
  var foundCategory = null;

  for (var i = 0; i < categories.length; i++) {
    var testPath = CONF('upload-path') + categories[i] + '/' + filename;
    if (fs.existsSync(testPath)) {
      filePath = testPath;
      foundCategory = categories[i];
      break;
    }
  }

  if (!filePath) {
    return ERROR_RESPONSE(self.res, 'File not found', 404);
  }

  fs.unlink(filePath, function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to delete file', 500);

    // Also try to delete thumbnail
    var thumbPath = CONF('upload-path') + foundCategory + '/thumb_' + filename.replace('img_', '');
    if (fs.existsSync(thumbPath)) {
      fs.unlinkSync(thumbPath);
    }

    F.logger.info('File deleted: ' + filename + ' by ' + self.req.user.email);
    SUCCESS_RESPONSE(self.res, null, 'File deleted successfully');
  });
}
