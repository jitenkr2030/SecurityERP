'use strict';

// =================================================================
// Clients API — Client CRUD & Management
// =================================================================

exports.install = function() {
  F.route('/api/clients', api_list, ['authorize']);
  F.route('/api/clients', api_create, ['authorize', 'post']);
  F.route('/api/clients/{id}', api_get, ['authorize']);
  F.route('/api/clients/{id}', api_update, ['authorize', 'put']);
  F.route('/api/clients/{id}', api_remove, ['authorize', 'delete']);
  F.route('/api/clients/{id}/sites', api_client_sites, ['authorize']);
  F.route('/api/clients/{id}/billing', api_client_billing, ['authorize']);
  F.route('/api/clients/stats', api_stats, ['authorize']);
};

function api_list() {
  var self = this;
  var db = NOSQL('clients');
  var pagination = PAGINATE(self.query);

  var findQuery = db.find();

  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.search) findQuery.where('name', 'contains', self.query.search);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, clients) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch clients', 500);

    var total = clients.length;
    var paginatedClients = clients.slice(pagination.skip, pagination.skip + pagination.limit);

    PAGINATED_RESPONSE(self.res, paginatedClients, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  var required = ['name', 'contactPerson', 'phone'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  NOSQL('clients').one().where('name', body.name.trim()).callback(function(err, existing) {
    if (existing) return ERROR_RESPONSE(self.res, 'Client with this name already exists', 409);

    var client = {
      id: UID(),
      clientCode: 'CLI-' + Date.now().toString(36).toUpperCase(),
      name: body.name.trim(),
      contactPerson: body.contactPerson.trim(),
      phone: body.phone.trim(),
      email: (body.email || '').trim().toLowerCase(),
      address: body.address || '',
      city: body.city || '',
      state: body.state || '',
      pincode: body.pincode || '',
      gstNumber: body.gstNumber || '',
      panNumber: body.panNumber || '',
      billingAddress: body.billingAddress || body.address || '',
      billingCycle: body.billingCycle || 'monthly',
      paymentTerms: body.paymentTerms || 'net_30',
      contractStartDate: body.contractStartDate || null,
      contractEndDate: body.contractEndDate || null,
      ratePerGuard: body.ratePerGuard || 0,
      gstRate: body.gstRate || 18,
      notes: body.notes || '',
      status: 'active',
      sites: [],
      totalBilled: 0,
      totalPaid: 0,
      outstandingAmount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: self.req.user.id
    };

    NOSQL('clients').insert(client).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to create client', 500);
      F.logger.info('Client created: ' + client.name + ' by ' + self.req.user.email);
      SUCCESS_RESPONSE(self.res, client, 'Client created successfully', 201);
    });
  });
}

function api_get(id) {
  var self = this;

  NOSQL('clients').one().where('id', id).callback(function(err, client) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch client', 500);
    if (!client) return ERROR_RESPONSE(self.res, 'Client not found', 404);
    SUCCESS_RESPONSE(self.res, client);
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = [
    'name', 'contactPerson', 'phone', 'email', 'address', 'city', 'state',
    'pincode', 'gstNumber', 'panNumber', 'billingAddress', 'billingCycle',
    'paymentTerms', 'contractStartDate', 'contractEndDate', 'ratePerGuard',
    'gstRate', 'notes', 'status'
  ];

  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) {
      update[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
    }
  });

  NOSQL('clients').modify(update).where('id', id).callback(function(err, count) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to update client', 500);
    if (!count) return ERROR_RESPONSE(self.res, 'Client not found', 404);
    F.logger.info('Client updated: ' + id + ' by ' + self.req.user.email);
    SUCCESS_RESPONSE(self.res, update, 'Client updated successfully');
  });
}

function api_remove(id) {
  var self = this;

  NOSQL('sites').find().where('clientId', id).callback(function(err, sites) {
    if (sites && sites.length > 0) {
      return ERROR_RESPONSE(self.res, 'Cannot delete client with active sites. Remove sites first.', 400);
    }

    NOSQL('clients').modify({
      status: 'inactive',
      updatedAt: new Date().toISOString()
    }).where('id', id).callback(function(err, count) {
      if (err || !count) return ERROR_RESPONSE(self.res, 'Client not found', 404);
      SUCCESS_RESPONSE(self.res, null, 'Client deactivated successfully');
    });
  });
}

function api_client_sites(id) {
  var self = this;

  NOSQL('sites').find().where('clientId', id).callback(function(err, sites) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch sites', 500);
    SUCCESS_RESPONSE(self.res, sites || []);
  });
}

function api_client_billing(id) {
  var self = this;
  var pagination = PAGINATE(self.query);

  NOSQL('billing').find().where('clientId', id).sort('createdAt', true).skip(pagination.skip).take(pagination.limit).callback(function(err, bills) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch billing records', 500);

    NOSQL('billing').count().where('clientId', id).callback(function(err, total) {
      PAGINATED_RESPONSE(self.res, bills || [], total || 0, pagination.page, pagination.limit);
    });
  });
}

function api_stats() {
  var self = this;

  NOSQL('clients').find().callback(function(err, clients) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      total: clients.length,
      active: clients.filter(function(c) { return c.status === 'active'; }).length,
      inactive: clients.filter(function(c) { return c.status === 'inactive'; }).length,
      totalBilled: clients.reduce(function(sum, c) { return sum + (c.totalBilled || 0); }, 0),
      totalPaid: clients.reduce(function(sum, c) { return sum + (c.totalPaid || 0); }, 0),
      totalOutstanding: clients.reduce(function(sum, c) { return sum + (c.outstandingAmount || 0); }, 0)
    };

    SUCCESS_RESPONSE(self.res, stats);
  });
}
