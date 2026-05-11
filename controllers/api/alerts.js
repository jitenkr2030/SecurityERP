'use strict';

// =================================================================
// Alerts API — Alert Management & Notification
// =================================================================

exports.install = function() {
  F.route('/api/alerts', api_list, ['authorize']);
  F.route('/api/alerts/{id}', api_get, ['authorize']);
  F.route('/api/alerts/{id}/acknowledge', api_acknowledge, ['authorize', 'put']);
  F.route('/api/alerts/{id}/resolve', api_resolve, ['authorize', 'put']);
  F.route('/api/alerts/bulk-acknowledge', api_bulk_acknowledge, ['authorize', 'post']);
  F.route('/api/alerts/active', api_active, ['authorize']);
  F.route('/api/alerts/stats', api_stats, ['authorize']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('alerts').find();

  if (self.query.type) findQuery.where('type', self.query.type);
  if (self.query.priority) findQuery.where('priority', self.query.priority);
  if (self.query.acknowledged !== undefined) findQuery.where('acknowledged', self.query.acknowledged === 'true');

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, alerts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch alerts', 500);
    var total = alerts.length;
    var paginated = alerts.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_get(id) {
  var self = this;
  NOSQL('alerts').one().where('id', id).callback(function(err, alert) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch alert', 500);
    if (!alert) return ERROR_RESPONSE(self.res, 'Alert not found', 404);
    SUCCESS_RESPONSE(self.res, alert);
  });
}

function api_acknowledge(id) {
  var self = this;
  NOSQL('alerts').modify({
    acknowledged: true,
    acknowledgedBy: self.req.user.id,
    acknowledgedByName: self.req.user.name,
    acknowledgedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).where('acknowledged', false).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Alert not found or already acknowledged', 404);

    if (typeof BROADCAST === 'function') {
      BROADCAST('controlroom', {
        type: 'alert_acknowledged',
        alertId: id,
        acknowledgedBy: self.req.user.name,
        timestamp: Date.now()
      });
    }

    SUCCESS_RESPONSE(self.res, null, 'Alert acknowledged');
  });
}

function api_resolve(id) {
  var self = this;
  var body = self.body;

  NOSQL('alerts').modify({
    status: 'resolved',
    resolvedBy: self.req.user.id,
    resolvedByName: self.req.user.name,
    resolvedAt: new Date().toISOString(),
    resolution: body.resolution || '',
    acknowledged: true,
    acknowledgedBy: self.req.user.id,
    acknowledgedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Alert not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Alert resolved');
  });
}

function api_bulk_acknowledge() {
  var self = this;
  var body = self.body;

  if (!body.ids || !Array.isArray(body.ids)) {
    return ERROR_RESPONSE(self.res, 'IDs array is required', 400);
  }

  var processed = 0;
  body.ids.forEach(function(id) {
    NOSQL('alerts').modify({
      acknowledged: true,
      acknowledgedBy: self.req.user.id,
      acknowledgedByName: self.req.user.name,
      acknowledgedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }).where('id', id).where('acknowledged', false).callback(function() {
      processed++;
      if (processed === body.ids.length) {
        SUCCESS_RESPONSE(self.res, { processed: processed }, 'Bulk acknowledge completed');
      }
    });
  });
}

function api_active() {
  var self = this;
  NOSQL('alerts').find().where('acknowledged', false).sort('createdAt', true).callback(function(err, alerts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch active alerts', 500);
    SUCCESS_RESPONSE(self.res, {
      total: alerts.length,
      critical: alerts.filter(function(a) { return a.priority === 'critical'; }).length,
      high: alerts.filter(function(a) { return a.priority === 'high'; }).length,
      medium: alerts.filter(function(a) { return a.priority === 'medium'; }).length,
      low: alerts.filter(function(a) { return a.priority === 'low'; }).length,
      alerts: alerts
    });
  });
}

function api_stats() {
  var self = this;
  var today = new Date().toISOString().split('T')[0];

  NOSQL('alerts').find().callback(function(err, alerts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      total: alerts.length,
      unacknowledged: alerts.filter(function(a) { return !a.acknowledged; }).length,
      todayAlerts: alerts.filter(function(a) { return a.createdAt && a.createdAt.startsWith(today); }).length,
      byType: {},
      byPriority: {
        critical: alerts.filter(function(a) { return a.priority === 'critical'; }).length,
        high: alerts.filter(function(a) { return a.priority === 'high'; }).length,
        medium: alerts.filter(function(a) { return a.priority === 'medium'; }).length,
        low: alerts.filter(function(a) { return a.priority === 'low'; }).length
      }
    };

    alerts.forEach(function(a) {
      stats.byType[a.type] = (stats.byType[a.type] || 0) + 1;
    });

    SUCCESS_RESPONSE(self.res, stats);
  });
}
