'use strict';

// =================================================================
// Guards API — Guard CRUD & Management
// =================================================================

exports.install = function() {
  F.route('/api/guards', api_list, ['authorize']);
  F.route('/api/guards', api_create, ['authorize', 'post']);
  F.route('/api/guards/{id}', api_get, ['authorize']);
  F.route('/api/guards/{id}', api_update, ['authorize', 'put']);
  F.route('/api/guards/{id}', api_remove, ['authorize', 'delete']);
  F.route('/api/guards/{id}/assign', api_assign_site, ['authorize', 'put']);
  F.route('/api/guards/{id}/documents', api_upload_document, ['authorize', 'post']);
  F.route('/api/guards/{id}/documents', api_get_documents, ['authorize']);
  F.route('/api/guards/{id}/attendance', api_guard_attendance, ['authorize']);
  F.route('/api/guards/{id}/location', api_update_location, ['authorize', 'post']);
  F.route('/api/guards/stats', api_stats, ['authorize']);
  F.route('/api/guards/export', api_export, ['authorize']);
};

function api_list() {
  var self = this;
  var db = NOSQL('guards');
  var pagination = PAGINATE(self.query);
  var query = {};

  // Filters
  if (self.query.status) query.status = self.query.status;
  if (self.query.siteId) query.assignedSiteId = self.query.siteId;
  if (self.query.search) query.search = self.query.search;

  var findQuery = db.find();

  if (query.status) findQuery.where('status', query.status);
  if (query.siteId) findQuery.where('assignedSiteId', query.siteId);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, guards) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch guards', 500);

    // Text search filter
    if (query.search) {
      var search = query.search.toLowerCase();
      guards = guards.filter(function(g) {
        return (g.firstName + ' ' + g.lastName).toLowerCase().indexOf(search) !== -1 ||
               (g.employeeId || '').toLowerCase().indexOf(search) !== -1 ||
               (g.phone || '').indexOf(search) !== -1;
      });
    }

    var total = guards.length;
    var paginatedGuards = guards.slice(pagination.skip, pagination.skip + pagination.limit);

    // Remove sensitive data
    paginatedGuards = paginatedGuards.map(function(g) {
      return {
        id: g.id,
        employeeId: g.employeeId,
        firstName: g.firstName,
        lastName: g.lastName,
        phone: g.phone,
        email: g.email,
        status: g.status,
        dateOfJoining: g.dateOfJoining,
        assignedSiteId: g.assignedSiteId,
        assignedSiteName: g.assignedSiteName,
        designation: g.designation,
        experience: g.experience,
        createdAt: g.createdAt
      };
    });

    PAGINATED_RESPONSE(self.res, paginatedGuards, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  // Validation
  var required = ['firstName', 'lastName', 'phone', 'dateOfJoining'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  // Check for duplicate phone
  NOSQL('guards').one().where('phone', body.phone).callback(function(err, existing) {
    if (existing) return ERROR_RESPONSE(self.res, 'A guard with this phone number already exists', 409);

    var guard = {
      id: UID(),
      employeeId: body.employeeId || 'GRD-' + Date.now().toString(36).toUpperCase(),
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      phone: body.phone.trim(),
      email: (body.email || '').trim().toLowerCase(),
      dateOfBirth: body.dateOfBirth || '',
      gender: body.gender || '',
      address: body.address || '',
      city: body.city || '',
      state: body.state || '',
      pincode: body.pincode || '',
      aadharNumber: body.aadharNumber || '',
      panNumber: body.panNumber || '',
      dateOfJoining: body.dateOfJoining,
      designation: body.designation || 'Security Guard',
      experience: body.experience || 0,
      education: body.education || '',
      bloodGroup: body.bloodGroup || '',
      emergencyContactName: body.emergencyContactName || '',
      emergencyContactPhone: body.emergencyContactPhone || '',
      bankName: body.bankName || '',
      bankAccountNumber: body.bankAccountNumber || '',
      ifscCode: body.ifscCode || '',
      pfNumber: body.pfNumber || '',
      esiNumber: body.esiNumber || '',
      status: CONSTANTS.GUARD_STATUS.ACTIVE,
      assignedSiteId: null,
      assignedSiteName: null,
      currentShift: null,
      currentLatitude: null,
      currentLongitude: null,
      lastLocationUpdate: null,
      batteryLevel: null,
      documents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: self.req.user.id
    };

    NOSQL('guards').insert(guard).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to create guard', 500);
      F.logger.info('Guard created: ' + guard.firstName + ' ' + guard.lastName + ' by ' + self.req.user.email);
      SUCCESS_RESPONSE(self.res, guard, 'Guard created successfully', 201);
    });
  });
}

function api_get(id) {
  var self = this;

  NOSQL('guards').one().where('id', id).callback(function(err, guard) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch guard', 500);
    if (!guard) return ERROR_RESPONSE(self.res, 'Guard not found', 404);
    SUCCESS_RESPONSE(self.res, guard);
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = [
    'firstName', 'lastName', 'phone', 'email', 'dateOfBirth', 'gender',
    'address', 'city', 'state', 'pincode', 'aadharNumber', 'panNumber',
    'designation', 'experience', 'education', 'bloodGroup',
    'emergencyContactName', 'emergencyContactPhone',
    'bankName', 'bankAccountNumber', 'ifscCode', 'pfNumber', 'esiNumber', 'status'
  ];

  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) {
      update[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
    }
  });

  NOSQL('guards').modify(update).where('id', id).callback(function(err, count) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to update guard', 500);
    if (!count) return ERROR_RESPONSE(self.res, 'Guard not found', 404);
    F.logger.info('Guard updated: ' + id + ' by ' + self.req.user.email);
    SUCCESS_RESPONSE(self.res, update, 'Guard updated successfully');
  });
}

function api_remove(id) {
  var self = this;

  // Soft delete — change status to terminated
  NOSQL('guards').modify({
    status: CONSTANTS.GUARD_STATUS.TERMINATED,
    terminatedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to remove guard', 500);
    if (!count) return ERROR_RESPONSE(self.res, 'Guard not found', 404);
    F.logger.info('Guard terminated: ' + id + ' by ' + self.req.user.email);
    SUCCESS_RESPONSE(self.res, null, 'Guard removed successfully');
  });
}

function api_assign_site(id) {
  var self = this;
  var body = self.body;

  if (!body.siteId) {
    return ERROR_RESPONSE(self.res, 'Site ID is required', 400);
  }

  NOSQL('sites').one().where('id', body.siteId).callback(function(err, site) {
    if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

    NOSQL('guards').modify({
      assignedSiteId: body.siteId,
      assignedSiteName: site.name,
      currentShift: body.shift || null,
      updatedAt: new Date().toISOString()
    }).where('id', id).callback(function(err, count) {
      if (err || !count) return ERROR_RESPONSE(self.res, 'Failed to assign site', 500);

      F.logger.info('Guard ' + id + ' assigned to site ' + site.name + ' by ' + self.req.user.email);
      SUCCESS_RESPONSE(self.res, { siteId: body.siteId, siteName: site.name }, 'Site assigned successfully');
    });
  });
}

function api_upload_document(id) {
  var self = this;

  self.files(function(files) {
    if (!files || files.length === 0) {
      return ERROR_RESPONSE(self.res, 'No file uploaded', 400);
    }

    var file = files[0];
    var allowedTypes = CONSTANTS.ALLOWED_IMAGE_TYPES.concat(CONSTANTS.ALLOWED_DOCUMENT_TYPES);

    if (allowedTypes.indexOf(file.type) === -1) {
      return ERROR_RESPONSE(self.res, 'File type not allowed', 400);
    }

    var ext = file.filename.split('.').pop();
    var filename = 'guard_' + id + '_' + Date.now() + '.' + ext;

    file.move(CONF('upload-guards') + filename, function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'File upload failed', 500);

      var document = {
        id: UID(),
        filename: filename,
        originalName: file.filename,
        type: self.body.documentType || 'other',
        size: file.length,
        path: CONF('upload-guards') + filename,
        uploadedAt: new Date().toISOString(),
        uploadedBy: self.req.user.id
      };

      NOSQL('guards').update(function(doc) {
        if (!doc.documents) doc.documents = [];
        doc.documents.push(document);
        doc.updatedAt = new Date().toISOString();
        return doc;
      }).where('id', id).callback(function(err) {
        if (err) return ERROR_RESPONSE(self.res, 'Failed to save document', 500);
        SUCCESS_RESPONSE(self.res, document, 'Document uploaded successfully', 201);
      });
    });
  });
}

function api_get_documents(id) {
  var self = this;

  NOSQL('guards').one().where('id', id).callback(function(err, guard) {
    if (err || !guard) return ERROR_RESPONSE(self.res, 'Guard not found', 404);
    SUCCESS_RESPONSE(self.res, guard.documents || []);
  });
}

function api_guard_attendance(id) {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);

  NOSQL('attendance').find().where('guardId', id).where('date', '>=', month + '-01').where('date', '<=', month + '-31').callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch attendance', 500);

    var summary = {
      total: records.length,
      present: records.filter(function(r) { return r.status === 'present'; }).length,
      absent: records.filter(function(r) { return r.status === 'absent'; }).length,
      halfDay: records.filter(function(r) { return r.status === 'half_day'; }).length,
      late: records.filter(function(r) { return r.status === 'late'; }).length,
      onLeave: records.filter(function(r) { return r.status === 'on_leave'; }).length,
      weekOff: records.filter(function(r) { return r.status === 'week_off'; }).length,
      records: records
    };

    SUCCESS_RESPONSE(self.res, summary);
  });
}

function api_update_location(id) {
  var self = this;
  var body = self.body;

  if (!body.latitude || !body.longitude) {
    return ERROR_RESPONSE(self.res, 'Latitude and longitude are required', 400);
  }

  var locationUpdate = {
    currentLatitude: body.latitude,
    currentLongitude: body.longitude,
    lastLocationUpdate: new Date().toISOString(),
    batteryLevel: body.battery || null,
    updatedAt: new Date().toISOString()
  };

  NOSQL('guards').modify(locationUpdate).where('id', id).callback(function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to update location', 500);

    // Store GPS record
    NOSQL('gps').insert({
      id: UID(),
      guardId: id,
      latitude: body.latitude,
      longitude: body.longitude,
      accuracy: body.accuracy || null,
      speed: body.speed || null,
      battery: body.battery || null,
      timestamp: new Date().toISOString()
    });

    // Broadcast location update
    if (typeof BROADCAST === 'function') {
      BROADCAST('controlroom', {
        type: 'guard_location',
        guardId: id,
        latitude: body.latitude,
        longitude: body.longitude,
        battery: body.battery,
        timestamp: Date.now()
      });
    }

    SUCCESS_RESPONSE(self.res, null, 'Location updated');
  });
}

function api_stats() {
  var self = this;
  var db = NOSQL('guards');

  var stats = {};

  db.count().callback(function(err, total) {
    stats.total = total || 0;

    db.count().where('status', 'active').callback(function(err, active) {
      stats.active = active || 0;

      db.count().where('status', 'on_duty').callback(function(err, onDuty) {
        stats.onDuty = onDuty || 0;

        db.count().where('status', 'on_leave').callback(function(err, onLeave) {
          stats.onLeave = onLeave || 0;

          db.count().where('status', 'inactive').callback(function(err, inactive) {
            stats.inactive = inactive || 0;

            db.count().where('status', 'suspended').callback(function(err, suspended) {
              stats.suspended = suspended || 0;
              SUCCESS_RESPONSE(self.res, stats);
            });
          });
        });
      });
    });
  });
}

function api_export() {
  var self = this;
  var csv = require('csv-stringify');

  NOSQL('guards').find().sort('firstName').callback(function(err, guards) {
    if (err) return ERROR_RESPONSE(self.res, 'Export failed', 500);

    var data = [['Employee ID', 'Name', 'Phone', 'Email', 'Status', 'Site', 'Designation', 'Joining Date']];

    guards.forEach(function(g) {
      data.push([
        g.employeeId,
        g.firstName + ' ' + g.lastName,
        g.phone,
        g.email || '',
        g.status,
        g.assignedSiteName || 'Unassigned',
        g.designation || '',
        g.dateOfJoining || ''
      ]);
    });

    csv(data, function(err, output) {
      if (err) return ERROR_RESPONSE(self.res, 'Export failed', 500);

      self.res.setHeader('Content-Type', 'text/csv');
      self.res.setHeader('Content-Disposition', 'attachment; filename=guards_export_' + Date.now() + '.csv');
      self.res.send(output);
    });
  });
}
