'use strict';

// =================================================================
// Sites API — Site CRUD & Management
// =================================================================

exports.install = function() {
  F.route('/api/sites', api_list, ['authorize']);
  F.route('/api/sites', api_create, ['authorize', 'post']);
  F.route('/api/sites/{id}', api_get, ['authorize']);
  F.route('/api/sites/{id}', api_update, ['authorize', 'put']);
  F.route('/api/sites/{id}', api_remove, ['authorize', 'delete']);
  F.route('/api/sites/{id}/guards', api_site_guards, ['authorize']);
  F.route('/api/sites/{id}/checkpoints', api_site_checkpoints, ['authorize']);
  F.route('/api/sites/{id}/checkpoints', api_add_checkpoint, ['authorize', 'post']);
  F.route('/api/sites/{id}/attendance', api_site_attendance, ['authorize']);
  F.route('/api/sites/stats', api_stats, ['authorize']);
};

function api_list() {
  var self = this;
  var db = NOSQL('sites');
  var pagination = PAGINATE(self.query);

  var findQuery = db.find();

  if (self.query.clientId) findQuery.where('clientId', self.query.clientId);
  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.city) findQuery.where('city', self.query.city);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, sites) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch sites', 500);

    var total = sites.length;
    var paginated = sites.slice(pagination.skip, pagination.skip + pagination.limit);

    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  var required = ['name', 'clientId', 'address', 'city'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  // Validate client exists
  NOSQL('clients').one().where('id', body.clientId).callback(function(err, client) {
    if (err || !client) return ERROR_RESPONSE(self.res, 'Client not found', 404);

    var site = {
      id: UID(),
      siteCode: 'SITE-' + Date.now().toString(36).toUpperCase(),
      name: body.name.trim(),
      clientId: body.clientId,
      clientName: client.name,
      address: body.address.trim(),
      city: body.city.trim(),
      state: body.state || '',
      pincode: body.pincode || '',
      latitude: body.latitude || null,
      longitude: body.longitude || null,
      geofenceRadius: body.geofenceRadius || 500,
      siteType: body.siteType || 'commercial',
      contactPerson: body.contactPerson || '',
      contactPhone: body.contactPhone || '',
      contactEmail: body.contactEmail || '',
      requiredGuards: body.requiredGuards || 1,
      shifts: body.shifts || [],
      checkpoints: [],
      specialInstructions: body.specialInstructions || '',
      amenities: body.amenities || [],
      status: 'active',
      totalGuardsAssigned: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: self.req.user.id
    };

    NOSQL('sites').insert(site).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to create site', 500);

      // Update client sites list
      NOSQL('clients').update(function(doc) {
        if (!doc.sites) doc.sites = [];
        doc.sites.push({ id: site.id, name: site.name });
        return doc;
      }).where('id', body.clientId).callback(function() {});

      F.logger.info('Site created: ' + site.name + ' by ' + self.req.user.email);
      SUCCESS_RESPONSE(self.res, site, 'Site created successfully', 201);
    });
  });
}

function api_get(id) {
  var self = this;

  NOSQL('sites').one().where('id', id).callback(function(err, site) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch site', 500);
    if (!site) return ERROR_RESPONSE(self.res, 'Site not found', 404);
    SUCCESS_RESPONSE(self.res, site);
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = [
    'name', 'address', 'city', 'state', 'pincode', 'latitude', 'longitude',
    'geofenceRadius', 'siteType', 'contactPerson', 'contactPhone', 'contactEmail',
    'requiredGuards', 'shifts', 'specialInstructions', 'amenities', 'status'
  ];

  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) {
      update[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
    }
  });

  NOSQL('sites').modify(update).where('id', id).callback(function(err, count) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to update site', 500);
    if (!count) return ERROR_RESPONSE(self.res, 'Site not found', 404);
    F.logger.info('Site updated: ' + id + ' by ' + self.req.user.email);
    SUCCESS_RESPONSE(self.res, update, 'Site updated successfully');
  });
}

function api_remove(id) {
  var self = this;

  NOSQL('guards').find().where('assignedSiteId', id).where('status', 'on_duty').callback(function(err, guards) {
    if (guards && guards.length > 0) {
      return ERROR_RESPONSE(self.res, 'Cannot deactivate site with active guards. Reassign guards first.', 400);
    }

    NOSQL('sites').modify({
      status: 'inactive',
      updatedAt: new Date().toISOString()
    }).where('id', id).callback(function(err, count) {
      if (err || !count) return ERROR_RESPONSE(self.res, 'Site not found', 404);
      SUCCESS_RESPONSE(self.res, null, 'Site deactivated successfully');
    });
  });
}

function api_site_guards(id) {
  var self = this;

  NOSQL('guards').find().where('assignedSiteId', id).callback(function(err, guards) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch guards', 500);

    var result = guards.map(function(g) {
      return {
        id: g.id,
        employeeId: g.employeeId,
        name: g.firstName + ' ' + g.lastName,
        phone: g.phone,
        status: g.status,
        currentShift: g.currentShift,
        lastLocationUpdate: g.lastLocationUpdate
      };
    });

    SUCCESS_RESPONSE(self.res, result);
  });
}

function api_site_checkpoints(id) {
  var self = this;

  NOSQL('sites').one().where('id', id).callback(function(err, site) {
    if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);
    SUCCESS_RESPONSE(self.res, site.checkpoints || []);
  });
}

function api_add_checkpoint(id) {
  var self = this;
  var body = self.body;

  if (!body.name) {
    return ERROR_RESPONSE(self.res, 'Checkpoint name is required', 400);
  }

  var checkpoint = {
    id: UID(),
    name: body.name.trim(),
    description: body.description || '',
    latitude: body.latitude || null,
    longitude: body.longitude || null,
    qrCode: body.qrCode || null,
    nfcTag: body.nfcTag || null,
    order: body.order || 0,
    scanType: body.scanType || 'qr',
    isActive: true,
    createdAt: new Date().toISOString()
  };

  NOSQL('sites').update(function(doc) {
    if (!doc.checkpoints) doc.checkpoints = [];
    doc.checkpoints.push(checkpoint);
    doc.updatedAt = new Date().toISOString();
    return doc;
  }).where('id', id).callback(function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to add checkpoint', 500);
    SUCCESS_RESPONSE(self.res, checkpoint, 'Checkpoint added successfully', 201);
  });
}

function api_site_attendance(id) {
  var self = this;
  var date = self.query.date || new Date().toISOString().split('T')[0];

  NOSQL('attendance').find().where('siteId', id).where('date', date).callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch attendance', 500);
    SUCCESS_RESPONSE(self.res, records || []);
  });
}

function api_stats() {
  var self = this;

  NOSQL('sites').find().callback(function(err, sites) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      total: sites.length,
      active: sites.filter(function(s) { return s.status === 'active'; }).length,
      inactive: sites.filter(function(s) { return s.status === 'inactive'; }).length,
      totalRequiredGuards: sites.reduce(function(sum, s) { return sum + (s.requiredGuards || 0); }, 0),
      byCity: {},
      bySiteType: {}
    };

    sites.forEach(function(s) {
      stats.byCity[s.city] = (stats.byCity[s.city] || 0) + 1;
      stats.bySiteType[s.siteType] = (stats.bySiteType[s.siteType] || 0) + 1;
    });

    SUCCESS_RESPONSE(self.res, stats);
  });
}
