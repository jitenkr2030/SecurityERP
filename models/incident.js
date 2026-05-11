'use strict';

// =================================================================
// Incident Model — Incident Business Logic
// =================================================================

const IncidentModel = {

  TABLE: 'incidents',
  STATUS: CONSTANTS.INCIDENT_STATUS,
  SEVERITY: CONSTANTS.INCIDENT_SEVERITY,

  INCIDENT_TYPES: [
    'theft',
    'trespassing',
    'vandalism',
    'fire',
    'medical_emergency',
    'assault',
    'suspicious_activity',
    'equipment_failure',
    'power_outage',
    'natural_disaster',
    'protest',
    'bomb_threat',
    'vehicle_incident',
    'substance_abuse',
    'harassment',
    'safety_violation',
    'other'
  ],

  validate: function(data, isUpdate) {
    var errors = [];

    if (!isUpdate || data.siteId !== undefined) {
      if (!data.siteId) errors.push({ field: 'siteId', message: 'Site ID is required' });
    }

    if (!isUpdate || data.type !== undefined) {
      if (!data.type) {
        errors.push({ field: 'type', message: 'Incident type is required' });
      } else if (this.INCIDENT_TYPES.indexOf(data.type) === -1) {
        errors.push({ field: 'type', message: 'Invalid incident type. Must be one of: ' + this.INCIDENT_TYPES.join(', ') });
      }
    }

    if (!isUpdate || data.severity !== undefined) {
      var severities = Object.values(this.SEVERITY);
      if (!data.severity || severities.indexOf(data.severity) === -1) {
        errors.push({ field: 'severity', message: 'Severity is required (low, medium, high, critical)' });
      }
    }

    if (!isUpdate || data.description !== undefined) {
      if (!data.description || data.description.trim().length < 10) {
        errors.push({ field: 'description', message: 'Description is required (min 10 characters)' });
      }
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data, user) {
    return {
      id: UID(),
      incidentNumber: 'INC-' + Date.now().toString(36).toUpperCase(),
      siteId: data.siteId,
      siteName: data.siteName || '',
      clientId: data.clientId || '',
      clientName: data.clientName || '',
      type: data.type,
      subType: data.subType || '',
      severity: data.severity,
      description: data.description.trim(),
      location: data.location || '',
      latitude: data.latitude || null,
      longitude: data.longitude || null,
      reportedBy: user.id,
      reportedByName: user.name,
      reportedByRole: user.role,
      reportedAt: new Date().toISOString(),
      occurredAt: data.occurredAt || new Date().toISOString(),
      witnesses: data.witnesses || [],
      peopleInvolved: data.peopleInvolved || [],
      policeReported: data.policeReported || false,
      policeStation: data.policeStation || '',
      firNumber: data.firNumber || '',
      injuredPersons: data.injuredPersons || [],
      propertyDamage: data.propertyDamage || false,
      estimatedLoss: parseFloat(data.estimatedLoss) || 0,
      evidence: [],
      comments: [],
      status: this.STATUS.OPEN,
      escalatedTo: null,
      escalatedBy: null,
      escalatedByName: null,
      escalatedAt: null,
      escalationNotes: null,
      resolvedAt: null,
      resolvedBy: null,
      resolvedByName: null,
      resolution: null,
      closedAt: null,
      closedBy: null,
      closedByName: null,
      closingNotes: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  },

  escalate: function(incident, escalateTo, user, notes) {
    incident.status = this.STATUS.ESCALATED;
    incident.escalatedTo = escalateTo;
    incident.escalatedBy = user.id;
    incident.escalatedByName = user.name;
    incident.escalatedAt = new Date().toISOString();
    incident.escalationNotes = notes || '';
    incident.updatedAt = new Date().toISOString();
    return incident;
  },

  resolve: function(incident, resolution, user) {
    incident.status = this.STATUS.RESOLVED;
    incident.resolvedBy = user.id;
    incident.resolvedByName = user.name;
    incident.resolvedAt = new Date().toISOString();
    incident.resolution = resolution;
    incident.updatedAt = new Date().toISOString();
    return incident;
  },

  close: function(incident, notes, user) {
    incident.status = this.STATUS.CLOSED;
    incident.closedBy = user.id;
    incident.closedByName = user.name;
    incident.closedAt = new Date().toISOString();
    incident.closingNotes = notes || '';
    incident.updatedAt = new Date().toISOString();
    return incident;
  },

  addComment: function(incident, comment, user) {
    if (!incident.comments) incident.comments = [];
    incident.comments.push({
      id: UID(),
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      comment: comment,
      createdAt: new Date().toISOString()
    });
    incident.updatedAt = new Date().toISOString();
    return incident;
  },

  isCritical: function(incident) {
    return incident.severity === this.SEVERITY.CRITICAL;
  },

  isOpen: function(incident) {
    return [this.STATUS.OPEN, this.STATUS.IN_PROGRESS, this.STATUS.ESCALATED].indexOf(incident.status) !== -1;
  },

  getResponseTime: function(incident) {
    if (!incident.resolvedAt) return null;
    var created = new Date(incident.createdAt);
    var resolved = new Date(incident.resolvedAt);
    return Math.round((resolved - created) / 60000);
  }
};

module.exports = IncidentModel;
