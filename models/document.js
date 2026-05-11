'use strict';

// =================================================================
// Document Model — Document Management Business Logic
// =================================================================

const DocumentModel = {

  TABLE: 'documents',
  TYPES: CONSTANTS.DOCUMENT_TYPES,

  ALLOWED_EXTENSIONS: {
    image: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
    document: ['pdf', 'doc', 'docx'],
    spreadsheet: ['xls', 'xlsx', 'csv']
  },

  validate: function(data) {
    var errors = [];

    if (!data.entityType) errors.push({ field: 'entityType', message: 'Entity type is required (guard, client, site, incident)' });
    if (!data.entityId) errors.push({ field: 'entityId', message: 'Entity ID is required' });
    if (!data.type) errors.push({ field: 'type', message: 'Document type is required' });

    if (data.type && !this.TYPES[data.type]) {
      errors.push({ field: 'type', message: 'Invalid document type' });
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data, file, userId) {
    var ext = file.filename ? file.filename.split('.').pop().toLowerCase() : '';

    return {
      id: UID(),
      entityType: data.entityType,
      entityId: data.entityId,
      type: data.type || 'other',
      filename: file.filename || '',
      originalName: file.originalName || file.filename || '',
      mimeType: file.type || file.mimeType || '',
      extension: ext,
      size: file.length || file.size || 0,
      path: file.path || '',
      url: file.url || '',
      thumbnailUrl: file.thumbnailUrl || null,
      description: data.description || '',
      expiryDate: data.expiryDate || null,
      isExpired: false,
      verifiedBy: null,
      verifiedAt: null,
      uploadedBy: userId,
      uploadedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  },

  getFileCategory: function(mimeType) {
    if (!mimeType) return 'unknown';
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType === 'application/pdf') return 'pdf';
    if (mimeType.indexOf('word') !== -1 || mimeType.indexOf('document') !== -1) return 'document';
    if (mimeType.indexOf('sheet') !== -1 || mimeType.indexOf('excel') !== -1) return 'spreadsheet';
    return 'other';
  },

  formatFileSize: function(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    var sizes = ['B', 'KB', 'MB', 'GB'];
    var i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + sizes[i];
  },

  isExpired: function(document) {
    if (!document.expiryDate) return false;
    return new Date(document.expiryDate) < new Date();
  },

  getDaysUntilExpiry: function(document) {
    if (!document.expiryDate) return null;
    var diff = new Date(document.expiryDate) - new Date();
    return Math.ceil(diff / (24 * 60 * 60 * 1000));
  },

  verify: function(document, userId) {
    document.verifiedBy = userId;
    document.verifiedAt = new Date().toISOString();
    document.updatedAt = new Date().toISOString();
    return document;
  },

  getDocumentsByType: function(documents, type) {
    return (documents || []).filter(function(d) { return d.type === type; });
  },

  hasRequiredDocuments: function(documents, requiredTypes) {
    var existingTypes = (documents || []).map(function(d) { return d.type; });
    return requiredTypes.every(function(type) { return existingTypes.indexOf(type) !== -1; });
  }
};

module.exports = DocumentModel;
