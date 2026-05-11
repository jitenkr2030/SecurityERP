'use strict';

// =================================================================
// Incidents API — Incident Reporting & Management
// =================================================================

exports.install = function() {
  F.route('/api/incidents', api_list, ['authorize']);
  F.route('/api/incidents', api_create, ['authorize', 'post']);
  F.route('/api/incidents/{id}', api_get, ['authorize']);
  F.route('/api/incidents/{id}', api_update, ['authorize', 'put']);
  F.route('/api/incidents/{id}/escalate', api_escalate, ['authorize', 'put']);
  F.route('/api/incidents/{id}/resolve', api_resolve, ['authorize', 'put']);
  F.route('/api/incidents/{id}/close', api_close, ['authorize', 'put']);
  F.route('/api/incidents/{id}/comments', api_add_comment, ['authorize', 'post']);
  F.route('/api/incidents/{id}/evidence', api_upload_evidence, ['authorize', 'post']);
  F.route('/api/incidents/stats', api_stats, ['authorize']);
  F.route('/api/incidents/export', api_export, ['authorize']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('incidents').find();

  if (self.query.siteId) findQuery.where('siteId', self.query.siteId);
  if (self.query.severity) findQuery.where('severity', self.query.severity);
  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.type) findQuery.where('type', self.query.type);
  if (self.query.from) findQuery.where('createdAt', '>=', self.query.from);
  if (self.query.to) findQuery.where('createdAt', '<=', self.query.to);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, incidents) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch incidents', 500);
    var total = incidents.length;
    var paginated = incidents.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  var required = ['siteId', 'type', 'severity', 'description'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  NOSQL('sites').one().where('id', body.siteId).callback(function(err, site) {
    if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

    var incident = {
      id: UID(),
      incidentNumber: 'INC-' + Date.now().toString(36).toUpperCase(),
      siteId: body.siteId,
      siteName: site.name,
      clientId: site.clientId,
      clientName: site.clientName,
      type: body.type,
      subType: body.subType || '',
      severity: body.severity,
      description: body.description.trim(),
      location: body.location || '',
      latitude: body.latitude || null,
      longitude: body.longitude || null,
      reportedBy: self.req.user.id,
      reportedByName: self.req.user.name,
      reportedByRole: self.req.user.role,
      reportedAt: new Date().toISOString(),
      occurredAt: body.occurredAt || new Date().toISOString(),
      witnesses: body.witnesses || [],
      peopleInvolved: body.peopleInvolved || [],
      policeReported: body.policeReported || false,
      policeStation: body.policeStation || '',
      firNumber: body.firNumber || '',
      injuredPersons: body.injuredPersons || [],
      propertyDamage: body.propertyDamage || false,
      estimatedLoss: body.estimatedLoss || 0,
      evidence: [],
      comments: [],
      status: CONSTANTS.INCIDENT_STATUS.OPEN,
      escalatedTo: null,
      escalatedAt: null,
      resolvedAt: null,
      resolvedBy: null,
      resolution: null,
      closedAt: null,
      closedBy: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    NOSQL('incidents').insert(incident).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to create incident', 500);

      // Auto-escalate critical incidents
      if (body.severity === CONSTANTS.INCIDENT_SEVERITY.CRITICAL) {
        var alert = {
          id: UID(),
          type: CONSTANTS.ALERT_TYPES.SYSTEM,
          priority: CONSTANTS.ALERT_PRIORITY.CRITICAL,
          message: 'CRITICAL INCIDENT: ' + body.type + ' at ' + site.name + ' — ' + body.description.substring(0, 100),
          siteId: body.siteId,
          incidentId: incident.id,
          acknowledged: false,
          createdAt: new Date().toISOString()
        };
        NOSQL('alerts').insert(alert);

        if (typeof BROADCAST === 'function') {
          BROADCAST('global', { type: 'critical_incident', incident: incident, alert: alert, timestamp: Date.now() });
        }
      }

      F.logger.info('Incident created: ' + incident.incidentNumber + ' | ' + body.severity + ' at ' + site.name);
      SUCCESS_RESPONSE(self.res, incident, 'Incident reported successfully', 201);
    });
  });
}

function api_get(id) {
  var self = this;
  NOSQL('incidents').one().where('id', id).callback(function(err, incident) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch incident', 500);
    if (!incident) return ERROR_RESPONSE(self.res, 'Incident not found', 404);
    SUCCESS_RESPONSE(self.res, incident);
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = ['type', 'subType', 'severity', 'description', 'location', 'witnesses', 'peopleInvolved',
    'policeReported', 'policeStation', 'firNumber', 'injuredPersons', 'propertyDamage', 'estimatedLoss'];

  var update = { updatedAt: new Date().toISOString() };
  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) update[field] = body[field];
  });

  NOSQL('incidents').modify(update).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Incident not found', 404);
    SUCCESS_RESPONSE(self.res, update, 'Incident updated');
  });
}

function api_escalate(id) {
  var self = this;
  var body = self.body;

  NOSQL('incidents').modify({
    status: CONSTANTS.INCIDENT_STATUS.ESCALATED,
    escalatedTo: body.escalateTo || 'management',
    escalatedBy: self.req.user.id,
    escalatedByName: self.req.user.name,
    escalatedAt: new Date().toISOString(),
    escalationNotes: body.notes || '',
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Incident not found', 404);

    if (typeof BROADCAST === 'function') {
      BROADCAST('role_manager', { type: 'incident_escalated', incidentId: id, escalatedBy: self.req.user.name, timestamp: Date.now() });
    }

    SUCCESS_RESPONSE(self.res, null, 'Incident escalated');
  });
}

function api_resolve(id) {
  var self = this;
  var body = self.body;

  if (!body.resolution) {
    return ERROR_RESPONSE(self.res, 'Resolution notes are required', 400);
  }

  NOSQL('incidents').modify({
    status: CONSTANTS.INCIDENT_STATUS.RESOLVED,
    resolvedBy: self.req.user.id,
    resolvedByName: self.req.user.name,
    resolvedAt: new Date().toISOString(),
    resolution: body.resolution.trim(),
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Incident not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Incident resolved');
  });
}

function api_close(id) {
  var self = this;
  var body = self.body;

  NOSQL('incidents').modify({
    status: CONSTANTS.INCIDENT_STATUS.CLOSED,
    closedBy: self.req.user.id,
    closedByName: self.req.user.name,
    closedAt: new Date().toISOString(),
    closingNotes: body.notes || '',
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Incident not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Incident closed');
  });
}

function api_add_comment(id) {
  var self = this;
  var body = self.body;

  if (!body.comment) {
    return ERROR_RESPONSE(self.res, 'Comment is required', 400);
  }

  var comment = {
    id: UID(),
    userId: self.req.user.id,
    userName: self.req.user.name,
    userRole: self.req.user.role,
    comment: body.comment.trim(),
    createdAt: new Date().toISOString()
  };

  NOSQL('incidents').update(function(doc) {
    if (!doc.comments) doc.comments = [];
    doc.comments.push(comment);
    doc.updatedAt = new Date().toISOString();
    return doc;
  }).where('id', id).callback(function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to add comment', 500);
    SUCCESS_RESPONSE(self.res, comment, 'Comment added', 201);
  });
}

function api_upload_evidence(id) {
  var self = this;

  self.files(function(files) {
    if (!files || files.length === 0) {
      return ERROR_RESPONSE(self.res, 'No file uploaded', 400);
    }

    var file = files[0];
    var ext = file.filename.split('.').pop();
    var filename = 'incident_' + id + '_' + Date.now() + '.' + ext;

    file.move(CONF('upload-incidents') + filename, function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Upload failed', 500);

      var evidence = {
        id: UID(),
        filename: filename,
        originalName: file.filename,
        type: file.type,
        size: file.length,
        path: 'uploads/incidents/' + filename,
        uploadedBy: self.req.user.id,
        uploadedByName: self.req.user.name,
        uploadedAt: new Date().toISOString()
      };

      NOSQL('incidents').update(function(doc) {
        if (!doc.evidence) doc.evidence = [];
        doc.evidence.push(evidence);
        doc.updatedAt = new Date().toISOString();
        return doc;
      }).where('id', id).callback(function(err) {
        if (err) return ERROR_RESPONSE(self.res, 'Failed to save evidence', 500);
        SUCCESS_RESPONSE(self.res, evidence, 'Evidence uploaded', 201);
      });
    });
  });
}

function api_stats() {
  var self = this;
  var month = self.query.month;

  var findQuery = NOSQL('incidents').find();
  if (month) {
    findQuery.where('createdAt', '>=', month + '-01');
    findQuery.where('createdAt', '<=', month + '-31');
  }

  findQuery.callback(function(err, incidents) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      total: incidents.length,
      open: incidents.filter(function(i) { return i.status === 'open'; }).length,
      inProgress: incidents.filter(function(i) { return i.status === 'in_progress'; }).length,
      escalated: incidents.filter(function(i) { return i.status === 'escalated'; }).length,
      resolved: incidents.filter(function(i) { return i.status === 'resolved'; }).length,
      closed: incidents.filter(function(i) { return i.status === 'closed'; }).length,
      bySeverity: {
        low: incidents.filter(function(i) { return i.severity === 'low'; }).length,
        medium: incidents.filter(function(i) { return i.severity === 'medium'; }).length,
        high: incidents.filter(function(i) { return i.severity === 'high'; }).length,
        critical: incidents.filter(function(i) { return i.severity === 'critical'; }).length
      },
      byType: {}
    };

    incidents.forEach(function(i) {
      stats.byType[i.type] = (stats.byType[i.type] || 0) + 1;
    });

    SUCCESS_RESPONSE(self.res, stats);
  });
}

function api_export() {
  var self = this;
  var csv = require('csv-stringify');

  NOSQL('incidents').find().sort('createdAt', true).callback(function(err, incidents) {
    if (err) return ERROR_RESPONSE(self.res, 'Export failed', 500);

    var data = [['Number', 'Date', 'Site', 'Type', 'Severity', 'Status', 'Description', 'Reported By']];

    incidents.forEach(function(i) {
      data.push([
        i.incidentNumber,
        i.createdAt,
        i.siteName,
        i.type,
        i.severity,
        i.status,
        i.description.substring(0, 100),
        i.reportedByName
      ]);
    });

    csv(data, function(err, output) {
      if (err) return ERROR_RESPONSE(self.res, 'Export failed', 500);
      self.res.setHeader('Content-Type', 'text/csv');
      self.res.setHeader('Content-Disposition', 'attachment; filename=incidents_export.csv');
      self.res.send(output);
    });
  });
}
