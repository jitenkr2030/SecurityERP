'use strict';

// =================================================================
// Patrol API — Patrol Scheduling, Tracking & Checkpoints
// =================================================================

exports.install = function() {
  F.route('/api/patrols', api_list, ['authorize']);
  F.route('/api/patrols', api_create, ['authorize', 'post']);
  F.route('/api/patrols/{id}', api_get, ['authorize']);
  F.route('/api/patrols/{id}/start', api_start, ['authorize', 'put']);
  F.route('/api/patrols/{id}/checkpoint', api_scan_checkpoint, ['authorize', 'post']);
  F.route('/api/patrols/{id}/complete', api_complete, ['authorize', 'put']);
  F.route('/api/patrols/{id}/miss', api_mark_missed, ['authorize', 'put']);
  F.route('/api/patrols/today', api_today, ['authorize']);
  F.route('/api/patrols/live', api_live, ['authorize']);
  F.route('/api/patrols/stats', api_stats, ['authorize']);
  F.route('/api/patrols/schedule', api_schedule, ['authorize', 'post']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('patrols').find();

  if (self.query.siteId) findQuery.where('siteId', self.query.siteId);
  if (self.query.guardId) findQuery.where('guardId', self.query.guardId);
  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.date) findQuery.where('scheduledDate', self.query.date);

  findQuery.sort('scheduledDate', true).sort('scheduledTime', true);

  findQuery.callback(function(err, patrols) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch patrols', 500);
    var total = patrols.length;
    var paginated = patrols.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  var required = ['siteId', 'guardId', 'scheduledDate', 'scheduledTime'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  NOSQL('guards').one().where('id', body.guardId).callback(function(err, guard) {
    if (err || !guard) return ERROR_RESPONSE(self.res, 'Guard not found', 404);

    NOSQL('sites').one().where('id', body.siteId).callback(function(err, site) {
      if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

      var checkpoints = (site.checkpoints || []).map(function(cp) {
        return {
          checkpointId: cp.id,
          name: cp.name,
          order: cp.order,
          latitude: cp.latitude,
          longitude: cp.longitude,
          scanType: cp.scanType,
          status: 'pending',
          scannedAt: null,
          scannedLatitude: null,
          scannedLongitude: null,
          notes: null
        };
      });

      var patrol = {
        id: UID(),
        patrolCode: 'PAT-' + Date.now().toString(36).toUpperCase(),
        siteId: body.siteId,
        siteName: site.name,
        guardId: body.guardId,
        guardName: guard.firstName + ' ' + guard.lastName,
        clientId: site.clientId,
        scheduledDate: body.scheduledDate,
        scheduledTime: body.scheduledTime,
        route: body.route || 'standard',
        checkpoints: checkpoints,
        totalCheckpoints: checkpoints.length,
        completedCheckpoints: 0,
        status: CONSTANTS.PATROL_STATUS.SCHEDULED,
        startedAt: null,
        completedAt: null,
        duration: 0,
        notes: body.notes || '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: self.req.user.id
      };

      NOSQL('patrols').insert(patrol).callback(function(err) {
        if (err) return ERROR_RESPONSE(self.res, 'Failed to create patrol', 500);
        F.logger.info('Patrol scheduled: ' + patrol.patrolCode + ' by ' + self.req.user.email);
        SUCCESS_RESPONSE(self.res, patrol, 'Patrol scheduled', 201);
      });
    });
  });
}

function api_get(id) {
  var self = this;
  NOSQL('patrols').one().where('id', id).callback(function(err, patrol) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch patrol', 500);
    if (!patrol) return ERROR_RESPONSE(self.res, 'Patrol not found', 404);
    SUCCESS_RESPONSE(self.res, patrol);
  });
}

function api_start(id) {
  var self = this;
  var now = new Date().toISOString();

  NOSQL('patrols').modify({
    status: CONSTANTS.PATROL_STATUS.IN_PROGRESS,
    startedAt: now,
    updatedAt: now
  }).where('id', id).where('status', CONSTANTS.PATROL_STATUS.SCHEDULED).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Patrol cannot be started', 400);

    NOSQL('patrols').one().where('id', id).callback(function(err, patrol) {
      if (typeof BROADCAST === 'function' && patrol) {
        BROADCAST('controlroom', {
          type: 'patrol_started',
          patrolId: id,
          guardName: patrol.guardName,
          siteName: patrol.siteName,
          timestamp: Date.now()
        });
      }
    });

    SUCCESS_RESPONSE(self.res, { startedAt: now }, 'Patrol started');
  });
}

function api_scan_checkpoint(id) {
  var self = this;
  var body = self.body;

  if (!body.checkpointId) {
    return ERROR_RESPONSE(self.res, 'Checkpoint ID is required', 400);
  }

  NOSQL('patrols').one().where('id', id).callback(function(err, patrol) {
    if (err || !patrol) return ERROR_RESPONSE(self.res, 'Patrol not found', 404);
    if (patrol.status !== CONSTANTS.PATROL_STATUS.IN_PROGRESS) {
      return ERROR_RESPONSE(self.res, 'Patrol is not in progress', 400);
    }

    var checkpointFound = false;
    var now = new Date().toISOString();

    var updatedCheckpoints = patrol.checkpoints.map(function(cp) {
      if (cp.checkpointId === body.checkpointId) {
        checkpointFound = true;
        return {
          checkpointId: cp.checkpointId,
          name: cp.name,
          order: cp.order,
          latitude: cp.latitude,
          longitude: cp.longitude,
          scanType: cp.scanType,
          status: CONSTANTS.CHECKPOINT_STATUS.VISITED,
          scannedAt: now,
          scannedLatitude: body.latitude || null,
          scannedLongitude: body.longitude || null,
          notes: body.notes || null,
          photo: body.photo || null
        };
      }
      return cp;
    });

    if (!checkpointFound) {
      return ERROR_RESPONSE(self.res, 'Checkpoint not found in this patrol', 404);
    }

    var completedCount = updatedCheckpoints.filter(function(cp) {
      return cp.status === CONSTANTS.CHECKPOINT_STATUS.VISITED;
    }).length;

    NOSQL('patrols').modify({
      checkpoints: updatedCheckpoints,
      completedCheckpoints: completedCount,
      updatedAt: now
    }).where('id', id).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to update checkpoint', 500);

      if (typeof BROADCAST === 'function') {
        BROADCAST('controlroom', {
          type: 'checkpoint_scanned',
          patrolId: id,
          checkpointName: body.checkpointId,
          completedCount: completedCount,
          totalCheckpoints: patrol.totalCheckpoints,
          timestamp: Date.now()
        });
      }

      SUCCESS_RESPONSE(self.res, {
        completedCheckpoints: completedCount,
        totalCheckpoints: patrol.totalCheckpoints,
        isComplete: completedCount >= patrol.totalCheckpoints
      }, 'Checkpoint scanned');
    });
  });
}

function api_complete(id) {
  var self = this;
  var now = new Date();

  NOSQL('patrols').one().where('id', id).callback(function(err, patrol) {
    if (err || !patrol) return ERROR_RESPONSE(self.res, 'Patrol not found', 404);

    var completedCheckpoints = patrol.checkpoints.filter(function(cp) {
      return cp.status === CONSTANTS.CHECKPOINT_STATUS.VISITED;
    }).length;

    var status = completedCheckpoints >= patrol.totalCheckpoints ?
      CONSTANTS.PATROL_STATUS.COMPLETED : CONSTANTS.PATROL_STATUS.PARTIAL;

    var duration = patrol.startedAt ? Math.round((now - new Date(patrol.startedAt)) / 60000) : 0;

    NOSQL('patrols').modify({
      status: status,
      completedAt: now.toISOString(),
      duration: duration,
      completedCheckpoints: completedCheckpoints,
      updatedAt: now.toISOString()
    }).where('id', id).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to complete patrol', 500);

      if (typeof BROADCAST === 'function') {
        BROADCAST('controlroom', {
          type: 'patrol_completed',
          patrolId: id,
          status: status,
          completedCheckpoints: completedCheckpoints,
          totalCheckpoints: patrol.totalCheckpoints,
          duration: duration,
          timestamp: Date.now()
        });
      }

      SUCCESS_RESPONSE(self.res, { status: status, duration: duration, completedCheckpoints: completedCheckpoints }, 'Patrol ' + status);
    });
  });
}

function api_mark_missed(id) {
  var self = this;
  NOSQL('patrols').modify({
    status: CONSTANTS.PATROL_STATUS.MISSED,
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Patrol not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Patrol marked as missed');
  });
}

function api_today() {
  var self = this;
  var today = new Date().toISOString().split('T')[0];

  NOSQL('patrols').find().where('scheduledDate', today).callback(function(err, patrols) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch patrols', 500);

    var summary = {
      date: today,
      total: patrols.length,
      scheduled: patrols.filter(function(p) { return p.status === 'scheduled'; }).length,
      inProgress: patrols.filter(function(p) { return p.status === 'in_progress'; }).length,
      completed: patrols.filter(function(p) { return p.status === 'completed'; }).length,
      partial: patrols.filter(function(p) { return p.status === 'partial'; }).length,
      missed: patrols.filter(function(p) { return p.status === 'missed'; }).length,
      patrols: patrols
    };

    SUCCESS_RESPONSE(self.res, summary);
  });
}

function api_live() {
  var self = this;
  NOSQL('patrols').find().where('status', CONSTANTS.PATROL_STATUS.IN_PROGRESS).callback(function(err, patrols) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch live patrols', 500);
    SUCCESS_RESPONSE(self.res, patrols || []);
  });
}

function api_stats() {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);

  NOSQL('patrols').find().where('scheduledDate', '>=', month + '-01').where('scheduledDate', '<=', month + '-31').callback(function(err, patrols) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      month: month,
      total: patrols.length,
      completed: patrols.filter(function(p) { return p.status === 'completed'; }).length,
      partial: patrols.filter(function(p) { return p.status === 'partial'; }).length,
      missed: patrols.filter(function(p) { return p.status === 'missed'; }).length,
      complianceRate: patrols.length > 0 ? Math.round((patrols.filter(function(p) { return p.status === 'completed'; }).length / patrols.length) * 100) : 0,
      averageDuration: 0
    };

    var completedPatrols = patrols.filter(function(p) { return p.duration > 0; });
    if (completedPatrols.length > 0) {
      stats.averageDuration = Math.round(completedPatrols.reduce(function(sum, p) { return sum + p.duration; }, 0) / completedPatrols.length);
    }

    SUCCESS_RESPONSE(self.res, stats);
  });
}

function api_schedule() {
  var self = this;
  var body = self.body;

  if (!body.siteId || !body.startDate || !body.endDate || !body.shift) {
    return ERROR_RESPONSE(self.res, 'Site ID, start date, end date and shift are required', 400);
  }

  NOSQL('sites').one().where('id', body.siteId).callback(function(err, site) {
    if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

    NOSQL('guards').find().where('assignedSiteId', body.siteId).where('status', 'active').callback(function(err, guards) {
      if (!guards || guards.length === 0) {
        return ERROR_RESPONSE(self.res, 'No guards assigned to this site', 400);
      }

      var start = new Date(body.startDate);
      var end = new Date(body.endDate);
      var time = body.patrolTime || '22:00';
      var created = 0;
      var guardIndex = 0;

      for (var d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        var dateStr = d.toISOString().split('T')[0];
        var guard = guards[guardIndex % guards.length];
        guardIndex++;

        var checkpoints = (site.checkpoints || []).map(function(cp) {
          return {
            checkpointId: cp.id,
            name: cp.name,
            order: cp.order,
            latitude: cp.latitude,
            longitude: cp.longitude,
            scanType: cp.scanType || 'qr',
            status: 'pending',
            scannedAt: null,
            scannedLatitude: null,
            scannedLongitude: null,
            notes: null
          };
        });

        var patrol = {
          id: UID(),
          patrolCode: 'PAT-' + Date.now().toString(36).toUpperCase() + '-' + created,
          siteId: body.siteId,
          siteName: site.name,
          guardId: guard.id,
          guardName: guard.firstName + ' ' + guard.lastName,
          clientId: site.clientId,
          scheduledDate: dateStr,
          scheduledTime: time,
          route: body.route || 'standard',
          checkpoints: checkpoints,
          totalCheckpoints: checkpoints.length,
          completedCheckpoints: 0,
          status: CONSTANTS.PATROL_STATUS.SCHEDULED,
          startedAt: null,
          completedAt: null,
          duration: 0,
          notes: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          createdBy: self.req.user.id
        };

        NOSQL('patrols').insert(patrol);
        created++;
      }

      F.logger.info('Bulk patrol schedule created: ' + created + ' patrols for site ' + site.name);
      SUCCESS_RESPONSE(self.res, { created: created }, created + ' patrols scheduled successfully');
    });
  });
}
