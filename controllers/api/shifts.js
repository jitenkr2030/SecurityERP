'use strict';

// =================================================================
// Shifts API — Shift Scheduling & Management
// =================================================================

exports.install = function() {
  F.route('/api/shifts', api_list, ['authorize']);
  F.route('/api/shifts', api_create, ['authorize', 'post']);
  F.route('/api/shifts/{id}', api_get, ['authorize']);
  F.route('/api/shifts/{id}', api_update, ['authorize', 'put']);
  F.route('/api/shifts/{id}', api_remove, ['authorize', 'delete']);
  F.route('/api/shifts/assign', api_assign_guard, ['authorize', 'post']);
  F.route('/api/shifts/unassign', api_unassign_guard, ['authorize', 'post']);
  F.route('/api/shifts/roster', api_roster, ['authorize']);
  F.route('/api/shifts/conflicts', api_conflicts, ['authorize']);
  F.route('/api/shifts/bulk-assign', api_bulk_assign, ['authorize', 'post']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('shifts').find();

  if (self.query.siteId) findQuery.where('siteId', self.query.siteId);
  if (self.query.type) findQuery.where('type', self.query.type);
  if (self.query.active) findQuery.where('isActive', self.query.active === 'true');

  findQuery.sort('startTime');

  findQuery.callback(function(err, shifts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch shifts', 500);
    var total = shifts.length;
    var paginated = shifts.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  var required = ['name', 'startTime', 'endTime', 'siteId'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  var shift = {
    id: UID(),
    name: body.name.trim(),
    type: body.type || CONSTANTS.SHIFT_TYPES.MORNING,
    startTime: body.startTime,
    endTime: body.endTime,
    siteId: body.siteId,
    siteName: body.siteName || '',
    requiredGuards: body.requiredGuards || 1,
    assignedGuards: [],
    days: body.days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
    breakDuration: body.breakDuration || 30,
    gracePeriod: body.gracePeriod || 15,
    overtimeThreshold: body.overtimeThreshold || 480,
    color: body.color || '#3498db',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: self.req.user.id
  };

  NOSQL('shifts').insert(shift).callback(function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to create shift', 500);
    F.logger.info('Shift created: ' + shift.name + ' by ' + self.req.user.email);
    SUCCESS_RESPONSE(self.res, shift, 'Shift created', 201);
  });
}

function api_get(id) {
  var self = this;
  NOSQL('shifts').one().where('id', id).callback(function(err, shift) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch shift', 500);
    if (!shift) return ERROR_RESPONSE(self.res, 'Shift not found', 404);
    SUCCESS_RESPONSE(self.res, shift);
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = ['name', 'type', 'startTime', 'endTime', 'requiredGuards', 'days', 'breakDuration', 'gracePeriod', 'overtimeThreshold', 'color', 'isActive'];
  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) update[field] = body[field];
  });

  NOSQL('shifts').modify(update).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Shift not found', 404);
    SUCCESS_RESPONSE(self.res, update, 'Shift updated');
  });
}

function api_remove(id) {
  var self = this;
  NOSQL('shifts').modify({ isActive: false, updatedAt: new Date().toISOString() }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Shift not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Shift deactivated');
  });
}

function api_assign_guard() {
  var self = this;
  var body = self.body;

  if (!body.shiftId || !body.guardId) {
    return ERROR_RESPONSE(self.res, 'Shift ID and Guard ID are required', 400);
  }

  NOSQL('shifts').one().where('id', body.shiftId).callback(function(err, shift) {
    if (err || !shift) return ERROR_RESPONSE(self.res, 'Shift not found', 404);

    var assigned = shift.assignedGuards || [];
    var alreadyAssigned = assigned.filter(function(a) { return a.guardId === body.guardId && a.date === body.date; });
    if (alreadyAssigned.length > 0) {
      return ERROR_RESPONSE(self.res, 'Guard already assigned to this shift on this date', 409);
    }

    assigned.push({
      guardId: body.guardId,
      guardName: body.guardName || '',
      date: body.date || new Date().toISOString().split('T')[0],
      assignedAt: new Date().toISOString(),
      assignedBy: self.req.user.id
    });

    NOSQL('shifts').modify({ assignedGuards: assigned, updatedAt: new Date().toISOString() }).where('id', body.shiftId).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Assignment failed', 500);
      SUCCESS_RESPONSE(self.res, null, 'Guard assigned to shift');
    });
  });
}

function api_unassign_guard() {
  var self = this;
  var body = self.body;

  if (!body.shiftId || !body.guardId) {
    return ERROR_RESPONSE(self.res, 'Shift ID and Guard ID are required', 400);
  }

  NOSQL('shifts').one().where('id', body.shiftId).callback(function(err, shift) {
    if (err || !shift) return ERROR_RESPONSE(self.res, 'Shift not found', 404);

    var assigned = (shift.assignedGuards || []).filter(function(a) {
      return !(a.guardId === body.guardId && a.date === body.date);
    });

    NOSQL('shifts').modify({ assignedGuards: assigned, updatedAt: new Date().toISOString() }).where('id', body.shiftId).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Unassign failed', 500);
      SUCCESS_RESPONSE(self.res, null, 'Guard unassigned from shift');
    });
  });
}

function api_roster() {
  var self = this;
  var weekStart = self.query.weekStart || getWeekStart(new Date());
  var siteId = self.query.siteId;

  var findQuery = NOSQL('shifts').find().where('isActive', true);
  if (siteId) findQuery.where('siteId', siteId);

  findQuery.callback(function(err, shifts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch roster', 500);

    var roster = {};
    var days = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      days.push(d.toISOString().split('T')[0]);
    }

    days.forEach(function(day) {
      roster[day] = [];
      shifts.forEach(function(shift) {
        var dayAssignments = (shift.assignedGuards || []).filter(function(a) { return a.date === day; });
        roster[day].push({
          shiftId: shift.id,
          shiftName: shift.name,
          startTime: shift.startTime,
          endTime: shift.endTime,
          requiredGuards: shift.requiredGuards,
          assignedGuards: dayAssignments,
          isFullyStaffed: dayAssignments.length >= shift.requiredGuards
        });
      });
    });

    SUCCESS_RESPONSE(self.res, { weekStart: weekStart, days: days, roster: roster });
  });
}

function api_conflicts() {
  var self = this;
  var date = self.query.date || new Date().toISOString().split('T')[0];

  NOSQL('shifts').find().where('isActive', true).callback(function(err, shifts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to check conflicts', 500);

    var guardAssignments = {};
    var conflicts = [];

    shifts.forEach(function(shift) {
      (shift.assignedGuards || []).filter(function(a) { return a.date === date; }).forEach(function(a) {
        if (!guardAssignments[a.guardId]) guardAssignments[a.guardId] = [];
        guardAssignments[a.guardId].push({
          shiftId: shift.id,
          shiftName: shift.name,
          startTime: shift.startTime,
          endTime: shift.endTime
        });
      });
    });

    Object.keys(guardAssignments).forEach(function(guardId) {
      var assignments = guardAssignments[guardId];
      if (assignments.length > 1) {
        for (var i = 0; i < assignments.length; i++) {
          for (var j = i + 1; j < assignments.length; j++) {
            if (timeOverlaps(assignments[i].startTime, assignments[i].endTime, assignments[j].startTime, assignments[j].endTime)) {
              conflicts.push({
                guardId: guardId,
                shift1: assignments[i],
                shift2: assignments[j]
              });
            }
          }
        }
      }
    });

    SUCCESS_RESPONSE(self.res, { date: date, conflicts: conflicts, totalConflicts: conflicts.length });
  });
}

function api_bulk_assign() {
  var self = this;
  var body = self.body;

  if (!body.assignments || !Array.isArray(body.assignments)) {
    return ERROR_RESPONSE(self.res, 'Assignments array is required', 400);
  }

  var processed = 0;
  var failed = 0;

  body.assignments.forEach(function(assignment) {
    NOSQL('shifts').one().where('id', assignment.shiftId).callback(function(err, shift) {
      if (err || !shift) { failed++; checkDone(); return; }

      var assigned = shift.assignedGuards || [];
      assigned.push({
        guardId: assignment.guardId,
        guardName: assignment.guardName || '',
        date: assignment.date,
        assignedAt: new Date().toISOString(),
        assignedBy: self.req.user.id
      });

      NOSQL('shifts').modify({ assignedGuards: assigned, updatedAt: new Date().toISOString() }).where('id', assignment.shiftId).callback(function() {
        processed++;
        checkDone();
      });
    });
  });

  function checkDone() {
    if (processed + failed === body.assignments.length) {
      SUCCESS_RESPONSE(self.res, { processed: processed, failed: failed }, 'Bulk assignment completed');
    }
  }
}

function getWeekStart(date) {
  var d = new Date(date);
  var day = d.getDay();
  var diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return d.toISOString().split('T')[0];
}

function timeOverlaps(s1, e1, s2, e2) {
  return s1 < e2 && s2 < e1;
}
