'use strict';

// =================================================================
// Control Room Controller — Live Monitoring & Dispatch
// =================================================================

exports.install = function() {
  F.route('/api/controlroom/overview', api_overview, ['authorize']);
  F.route('/api/controlroom/guards/active', api_active_guards, ['authorize']);
  F.route('/api/controlroom/alerts', api_active_alerts, ['authorize']);
  F.route('/api/controlroom/alerts/{id}/acknowledge', api_acknowledge_alert, ['authorize', 'put']);
  F.route('/api/controlroom/patrols/live', api_live_patrols, ['authorize']);
  F.route('/api/controlroom/incidents/open', api_open_incidents, ['authorize']);
  F.route('/api/controlroom/dispatch', api_dispatch_guard, ['authorize', 'post']);
  F.route('/api/controlroom/broadcast', api_broadcast_message, ['authorize', 'post']);
};

function api_overview() {
  var self = this;
  var db = NOSQL;
  var overview = {};

  db('guards').find().where('status', 'on_duty').callback(function(err, guards) {
    overview.onDutyGuards = guards ? guards.length : 0;
    overview.guards = guards || [];

    db('alerts').find().where('acknowledged', false).callback(function(err, alerts) {
      overview.activeAlerts = alerts ? alerts.length : 0;
      overview.alerts = alerts ? alerts.slice(0, 20) : [];

      db('incidents').find().where('status', 'open').callback(function(err, incidents) {
        overview.openIncidents = incidents ? incidents.length : 0;

        db('patrols').find().where('status', 'in_progress').callback(function(err, patrols) {
          overview.activePatrols = patrols ? patrols.length : 0;

          db('attendance').find().where('date', new Date().toISOString().split('T')[0]).callback(function(err, attendance) {
            var present = attendance ? attendance.filter(function(a) { return a.status === 'present' || a.status === 'on_duty'; }) : [];
            overview.todayPresent = present.length;
            overview.todayTotal = attendance ? attendance.length : 0;
            overview.attendanceRate = overview.todayTotal > 0 ? Math.round((overview.todayPresent / overview.todayTotal) * 100) : 0;

            overview.connectedClients = typeof GET_CONNECTED_COUNT === 'function' ? GET_CONNECTED_COUNT() : 0;

            SUCCESS_RESPONSE(self.res, overview);
          });
        });
      });
    });
  });
}

function api_active_guards() {
  var self = this;
  var db = NOSQL('guards');

  db.find().or(function(q) {
    q.where('status', 'on_duty');
    q.where('status', 'active');
  }).callback(function(err, guards) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch active guards', 500);

    var result = guards.map(function(g) {
      return {
        id: g.id,
        name: g.firstName + ' ' + g.lastName,
        phone: g.phone,
        status: g.status,
        siteId: g.assignedSiteId,
        siteName: g.assignedSiteName,
        shift: g.currentShift,
        lastSeen: g.lastLocationUpdate,
        latitude: g.currentLatitude,
        longitude: g.currentLongitude,
        battery: g.batteryLevel
      };
    });

    SUCCESS_RESPONSE(self.res, result);
  });
}

function api_active_alerts() {
  var self = this;
  var db = NOSQL('alerts');
  var pagination = PAGINATE(self.query);

  db.find().where('acknowledged', false).sort('createdAt', true).skip(pagination.skip).take(pagination.limit).callback(function(err, alerts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch alerts', 500);

    db.count().where('acknowledged', false).callback(function(err, total) {
      PAGINATED_RESPONSE(self.res, alerts || [], total || 0, pagination.page, pagination.limit);
    });
  });
}

function api_acknowledge_alert(id) {
  var self = this;
  var db = NOSQL('alerts');

  db.modify({
    acknowledged: true,
    acknowledgedBy: self.req.user.id,
    acknowledgedByName: self.req.user.name,
    acknowledgedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Alert not found', 404);

    BROADCAST('controlroom', {
      type: 'alert_acknowledged',
      alertId: id,
      acknowledgedBy: self.req.user.name,
      timestamp: Date.now()
    });

    SUCCESS_RESPONSE(self.res, null, 'Alert acknowledged');
  });
}

function api_live_patrols() {
  var self = this;
  var db = NOSQL('patrols');

  db.find().where('status', 'in_progress').callback(function(err, patrols) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch patrols', 500);
    SUCCESS_RESPONSE(self.res, patrols || []);
  });
}

function api_open_incidents() {
  var self = this;
  var db = NOSQL('incidents');
  var pagination = PAGINATE(self.query);

  db.find().where('status', 'open').sort('createdAt', true).skip(pagination.skip).take(pagination.limit).callback(function(err, incidents) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch incidents', 500);

    db.count().where('status', 'open').callback(function(err, total) {
      PAGINATED_RESPONSE(self.res, incidents || [], total || 0, pagination.page, pagination.limit);
    });
  });
}

function api_dispatch_guard() {
  var self = this;
  var body = self.body;

  if (!body.guardId || !body.siteId) {
    return ERROR_RESPONSE(self.res, 'Guard ID and Site ID are required', 400);
  }

  var db = NOSQL('guards');
  db.one().where('id', body.guardId).callback(function(err, guard) {
    if (err || !guard) return ERROR_RESPONSE(self.res, 'Guard not found', 404);

    db.modify({
      assignedSiteId: body.siteId,
      assignedSiteName: body.siteName || '',
      status: 'on_duty',
      updatedAt: new Date().toISOString()
    }).where('id', body.guardId).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Dispatch failed', 500);

      BROADCAST('controlroom', {
        type: 'guard_dispatched',
        guardId: body.guardId,
        guardName: guard.firstName + ' ' + guard.lastName,
        siteId: body.siteId,
        timestamp: Date.now()
      });

      SEND_TO_USER(body.guardId, {
        type: 'dispatch_order',
        siteId: body.siteId,
        siteName: body.siteName,
        message: body.message || 'You have been dispatched to a new site'
      });

      SUCCESS_RESPONSE(self.res, null, 'Guard dispatched successfully');
    });
  });
}

function api_broadcast_message() {
  var self = this;
  var body = self.body;

  if (!body.message) {
    return ERROR_RESPONSE(self.res, 'Message is required', 400);
  }

  var target = body.target || 'global';

  BROADCAST(target, {
    type: 'broadcast',
    message: body.message,
    priority: body.priority || 'medium',
    sender: self.req.user.name,
    timestamp: Date.now()
  });

  F.logger.info('Broadcast sent by ' + self.req.user.name + ' to ' + target + ': ' + body.message);
  SUCCESS_RESPONSE(self.res, null, 'Message broadcasted successfully');
}
