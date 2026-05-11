'use strict';

// =================================================================
// Visitors API — Visitor Management
// =================================================================

exports.install = function() {
  F.route('/api/visitors', api_list, ['authorize']);
  F.route('/api/visitors', api_create, ['authorize', 'post']);
  F.route('/api/visitors/{id}', api_get, ['authorize']);
  F.route('/api/visitors/{id}/checkin', api_checkin, ['authorize', 'put']);
  F.route('/api/visitors/{id}/checkout', api_checkout, ['authorize', 'put']);
  F.route('/api/visitors/{id}/cancel', api_cancel, ['authorize', 'put']);
  F.route('/api/visitors/blacklist', api_blacklist, ['authorize', 'post']);
  F.route('/api/visitors/today', api_today, ['authorize']);
  F.route('/api/visitors/stats', api_stats, ['authorize']);
  F.route('/api/visitors/{id}/pass', api_generate_pass, ['authorize']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('visitors').find();

  if (self.query.siteId) findQuery.where('siteId', self.query.siteId);
  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.date) findQuery.where('expectedDate', self.query.date);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, visitors) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch visitors', 500);
    var total = visitors.length;
    var paginated = visitors.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  var required = ['visitorName', 'phone', 'siteId', 'purpose', 'expectedDate'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  NOSQL('sites').one().where('id', body.siteId).callback(function(err, site) {
    if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

    // Check blacklist
    NOSQL('blacklist').one().where('phone', body.phone).callback(function(err, blacklisted) {
      if (blacklisted) {
        return ERROR_RESPONSE(self.res, 'This visitor has been blacklisted', 403);
      }

      var visitor = {
        id: UID(),
        visitorCode: 'VIS-' + Date.now().toString(36).toUpperCase(),
        visitorName: body.visitorName.trim(),
        phone: body.phone.trim(),
        email: (body.email || '').trim(),
        photo: body.photo || null,
        idType: body.idType || '',
        idNumber: body.idNumber || '',
        company: body.company || '',
        siteId: body.siteId,
        siteName: site.name,
        purpose: body.purpose.trim(),
        whomToMeet: body.whomToMeet || '',
        department: body.department || '',
        expectedDate: body.expectedDate,
        expectedTimeFrom: body.expectedTimeFrom || '09:00',
        expectedTimeTo: body.expectedTimeTo || '18:00',
        vehicleNumber: body.vehicleNumber || '',
        numberOfPersons: body.numberOfPersons || 1,
        belongings: body.belongings || '',
        remarks: body.remarks || '',
        status: CONSTANTS.VISITOR_STATUS.EXPECTED,
        checkInTime: null,
        checkOutTime: null,
        passNumber: null,
        registeredBy: self.req.user.id,
        registeredByName: self.req.user.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      NOSQL('visitors').insert(visitor).callback(function(err) {
        if (err) return ERROR_RESPONSE(self.res, 'Failed to register visitor', 500);
        F.logger.info('Visitor registered: ' + visitor.visitorName + ' for ' + site.name);
        SUCCESS_RESPONSE(self.res, visitor, 'Visitor registered successfully', 201);
      });
    });
  });
}

function api_get(id) {
  var self = this;
  NOSQL('visitors').one().where('id', id).callback(function(err, visitor) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch visitor', 500);
    if (!visitor) return ERROR_RESPONSE(self.res, 'Visitor not found', 404);
    SUCCESS_RESPONSE(self.res, visitor);
  });
}

function api_checkin(id) {
  var self = this;
  var now = new Date().toISOString();

  NOSQL('visitors').modify({
    status: CONSTANTS.VISITOR_STATUS.CHECKED_IN,
    checkInTime: now,
    checkedInBy: self.req.user.id,
    passNumber: 'PASS-' + Date.now().toString(36).toUpperCase(),
    updatedAt: now
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Visitor not found', 404);

    NOSQL('visitors').one().where('id', id).callback(function(err, visitor) {
      if (typeof BROADCAST === 'function' && visitor) {
        BROADCAST('controlroom', {
          type: 'visitor_checkin',
          visitorName: visitor.visitorName,
          siteName: visitor.siteName,
          purpose: visitor.purpose,
          timestamp: Date.now()
        });
      }
      SUCCESS_RESPONSE(self.res, visitor, 'Visitor checked in');
    });
  });
}

function api_checkout(id) {
  var self = this;
  var now = new Date().toISOString();

  NOSQL('visitors').modify({
    status: CONSTANTS.VISITOR_STATUS.CHECKED_OUT,
    checkOutTime: now,
    checkedOutBy: self.req.user.id,
    updatedAt: now
  }).where('id', id).where('status', CONSTANTS.VISITOR_STATUS.CHECKED_IN).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Visitor not found or not checked in', 404);
    SUCCESS_RESPONSE(self.res, null, 'Visitor checked out');
  });
}

function api_cancel(id) {
  var self = this;
  NOSQL('visitors').modify({
    status: CONSTANTS.VISITOR_STATUS.CANCELLED,
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Visitor not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Visitor entry cancelled');
  });
}

function api_blacklist() {
  var self = this;
  var body = self.body;

  if (!body.phone || !body.reason) {
    return ERROR_RESPONSE(self.res, 'Phone and reason are required', 400);
  }

  NOSQL('blacklist').insert({
    id: UID(),
    name: body.name || '',
    phone: body.phone.trim(),
    idNumber: body.idNumber || '',
    reason: body.reason.trim(),
    blacklistedBy: self.req.user.id,
    blacklistedByName: self.req.user.name,
    createdAt: new Date().toISOString()
  }).callback(function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to blacklist visitor', 500);
    SUCCESS_RESPONSE(self.res, null, 'Visitor blacklisted');
  });
}

function api_today() {
  var self = this;
  var today = new Date().toISOString().split('T')[0];

  NOSQL('visitors').find().where('expectedDate', today).callback(function(err, visitors) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch visitors', 500);

    var summary = {
      date: today,
      total: visitors.length,
      expected: visitors.filter(function(v) { return v.status === 'expected'; }).length,
      checkedIn: visitors.filter(function(v) { return v.status === 'checked_in'; }).length,
      checkedOut: visitors.filter(function(v) { return v.status === 'checked_out'; }).length,
      cancelled: visitors.filter(function(v) { return v.status === 'cancelled'; }).length,
      visitors: visitors
    };

    SUCCESS_RESPONSE(self.res, summary);
  });
}

function api_stats() {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);

  NOSQL('visitors').find().where('expectedDate', '>=', month + '-01').where('expectedDate', '<=', month + '-31').callback(function(err, visitors) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      month: month,
      total: visitors.length,
      checkedIn: visitors.filter(function(v) { return v.status === 'checked_in' || v.status === 'checked_out'; }).length,
      noShows: visitors.filter(function(v) { return v.status === 'expected'; }).length,
      byPurpose: {},
      bySite: {}
    };

    visitors.forEach(function(v) {
      stats.byPurpose[v.purpose] = (stats.byPurpose[v.purpose] || 0) + 1;
      stats.bySite[v.siteName] = (stats.bySite[v.siteName] || 0) + 1;
    });

    SUCCESS_RESPONSE(self.res, stats);
  });
}

function api_generate_pass(id) {
  var self = this;
  NOSQL('visitors').one().where('id', id).callback(function(err, visitor) {
    if (err || !visitor) return ERROR_RESPONSE(self.res, 'Visitor not found', 404);
    if (!visitor.passNumber) return ERROR_RESPONSE(self.res, 'Visitor not checked in yet', 400);

    var passData = {
      passNumber: visitor.passNumber,
      visitorName: visitor.visitorName,
      company: visitor.company,
      siteName: visitor.siteName,
      purpose: visitor.purpose,
      whomToMeet: visitor.whomToMeet,
      validDate: visitor.expectedDate,
      validTime: visitor.expectedTimeFrom + ' - ' + visitor.expectedTimeTo,
      vehicleNumber: visitor.vehicleNumber,
      issuedAt: visitor.checkInTime
    };

    SUCCESS_RESPONSE(self.res, passData, 'Visitor pass data');
  });
}
