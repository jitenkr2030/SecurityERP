'use strict';

// =================================================================
// Attendance API — Check-in/Out & Tracking
// =================================================================

exports.install = function() {
  F.route('/api/attendance', api_list, ['authorize']);
  F.route('/api/attendance/checkin', api_checkin, ['authorize', 'post']);
  F.route('/api/attendance/checkout', api_checkout, ['authorize', 'post']);
  F.route('/api/attendance/{id}', api_get, ['authorize']);
  F.route('/api/attendance/{id}', api_update, ['authorize', 'put']);
  F.route('/api/attendance/bulk', api_bulk_action, ['authorize', 'post']);
  F.route('/api/attendance/today', api_today, ['authorize']);
  F.route('/api/attendance/summary', api_summary, ['authorize']);
  F.route('/api/attendance/export', api_export, ['authorize']);
  F.route('/api/attendance/guard/{guardId}', api_guard_history, ['authorize']);
};

function api_list() {
  var self = this;
  var db = NOSQL('attendance');
  var pagination = PAGINATE(self.query);

  var findQuery = db.find();

  if (self.query.date) findQuery.where('date', self.query.date);
  if (self.query.siteId) findQuery.where('siteId', self.query.siteId);
  if (self.query.guardId) findQuery.where('guardId', self.query.guardId);
  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.month) {
    findQuery.where('date', '>=', self.query.month + '-01');
    findQuery.where('date', '<=', self.query.month + '-31');
  }

  findQuery.sort('date', true).sort('checkInTime', true);

  findQuery.callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch attendance', 500);

    var total = records.length;
    var paginated = records.slice(pagination.skip, pagination.skip + pagination.limit);

    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_checkin() {
  var self = this;
  var body = self.body;

  if (!body.guardId || !body.siteId) {
    return ERROR_RESPONSE(self.res, 'Guard ID and Site ID are required', 400);
  }

  var today = new Date().toISOString().split('T')[0];

  // Check if already checked in today
  NOSQL('attendance').one().where('guardId', body.guardId).where('date', today).callback(function(err, existing) {
    if (existing && existing.checkInTime && !existing.checkOutTime) {
      return ERROR_RESPONSE(self.res, 'Guard is already checked in today', 409);
    }

    if (existing && existing.checkOutTime) {
      // Already checked out, create new record (double shift)
    }

    // Get guard info
    NOSQL('guards').one().where('id', body.guardId).callback(function(err, guard) {
      if (err || !guard) return ERROR_RESPONSE(self.res, 'Guard not found', 404);

      // Get site info
      NOSQL('sites').one().where('id', body.siteId).callback(function(err, site) {
        if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

        var now = new Date();
        var checkInTime = now.toISOString();
        var status = determineAttendanceStatus(now, body.shiftStart);

        var attendance = {
          id: UID(),
          guardId: body.guardId,
          guardName: guard.firstName + ' ' + guard.lastName,
          guardEmployeeId: guard.employeeId,
          siteId: body.siteId,
          siteName: site.name,
          clientId: site.clientId,
          clientName: site.clientName,
          date: today,
          checkInTime: checkInTime,
          checkInLatitude: body.latitude || null,
          checkInLongitude: body.longitude || null,
          checkInPhoto: body.photo || null,
          checkInMethod: body.method || 'gps',
          shift: body.shift || guard.currentShift || 'morning',
          shiftStart: body.shiftStart || null,
          shiftEnd: body.shiftEnd || null,
          checkOutTime: null,
          checkOutLatitude: null,
          checkOutLongitude: null,
          checkOutPhoto: null,
          totalHours: 0,
          overtimeHours: 0,
          status: status,
          isLate: status === 'late',
          lateByMinutes: 0,
          notes: body.notes || '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        // Calculate lateness
        if (body.shiftStart) {
          var shiftStart = new Date(today + 'T' + body.shiftStart);
          var diffMs = now - shiftStart;
          if (diffMs > 0) {
            attendance.lateByMinutes = Math.round(diffMs / 60000);
            if (attendance.lateByMinutes > 15) {
              attendance.status = 'late';
              attendance.isLate = true;
            }
          }
        }

        if (existing) {
          // Update existing record
          NOSQL('attendance').modify(attendance).where('id', existing.id).callback(function(err) {
            if (err) return ERROR_RESPONSE(self.res, 'Check-in failed', 500);
            handleCheckinResponse(self, attendance, guard);
          });
        } else {
          NOSQL('attendance').insert(attendance).callback(function(err) {
            if (err) return ERROR_RESPONSE(self.res, 'Check-in failed', 500);
            handleCheckinResponse(self, attendance, guard);
          });
        }
      });
    });
  });
}

function handleCheckinResponse(self, attendance, guard) {
  // Update guard status
  NOSQL('guards').modify({
    status: 'on_duty',
    lastCheckIn: attendance.checkInTime,
    assignedSiteId: attendance.siteId,
    assignedSiteName: attendance.siteName,
    updatedAt: new Date().toISOString()
  }).where('id', attendance.guardId).callback(function() {});

  // Broadcast
  if (typeof BROADCAST === 'function') {
    BROADCAST('controlroom', {
      type: 'attendance_checkin',
      guardId: attendance.guardId,
      guardName: attendance.guardName,
      siteName: attendance.siteName,
      time: attendance.checkInTime,
      status: attendance.status,
      timestamp: Date.now()
    });
  }

  F.logger.info('Guard checked in: ' + attendance.guardName + ' at ' + attendance.siteName);
  SUCCESS_RESPONSE(self.res, attendance, 'Check-in successful', 201);
}

function api_checkout() {
  var self = this;
  var body = self.body;

  if (!body.guardId) {
    return ERROR_RESPONSE(self.res, 'Guard ID is required', 400);
  }

  var today = new Date().toISOString().split('T')[0];

  NOSQL('attendance').one().where('guardId', body.guardId).where('date', today).where('checkOutTime', null).callback(function(err, record) {
    if (err) return ERROR_RESPONSE(self.res, 'Checkout failed', 500);
    if (!record) return ERROR_RESPONSE(self.res, 'No active check-in found for today', 404);

    var now = new Date();
    var checkInTime = new Date(record.checkInTime);
    var totalMs = now - checkInTime;
    var totalHours = parseFloat((totalMs / 3600000).toFixed(2));
    var standardHours = 8;
    var overtimeHours = totalHours > standardHours ? parseFloat((totalHours - standardHours).toFixed(2)) : 0;

    NOSQL('attendance').modify({
      checkOutTime: now.toISOString(),
      checkOutLatitude: body.latitude || null,
      checkOutLongitude: body.longitude || null,
      checkOutPhoto: body.photo || null,
      totalHours: totalHours,
      overtimeHours: overtimeHours,
      updatedAt: new Date().toISOString()
    }).where('id', record.id).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Checkout failed', 500);

      // Update guard status
      NOSQL('guards').modify({
        status: 'off_duty',
        lastCheckOut: now.toISOString(),
        updatedAt: new Date().toISOString()
      }).where('id', body.guardId).callback(function() {});

      // Broadcast
      if (typeof BROADCAST === 'function') {
        BROADCAST('controlroom', {
          type: 'attendance_checkout',
          guardId: body.guardId,
          guardName: record.guardName,
          siteName: record.siteName,
          totalHours: totalHours,
          overtimeHours: overtimeHours,
          timestamp: Date.now()
        });
      }

      F.logger.info('Guard checked out: ' + record.guardName + ' | Hours: ' + totalHours);
      SUCCESS_RESPONSE(self.res, {
        totalHours: totalHours,
        overtimeHours: overtimeHours,
        checkOutTime: now.toISOString()
      }, 'Checkout successful');
    });
  });
}

function api_get(id) {
  var self = this;

  NOSQL('attendance').one().where('id', id).callback(function(err, record) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch record', 500);
    if (!record) return ERROR_RESPONSE(self.res, 'Record not found', 404);
    SUCCESS_RESPONSE(self.res, record);
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = ['status', 'notes', 'shift', 'overtimeHours'];
  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) update[field] = body[field];
  });

  update.updatedBy = self.req.user.id;

  NOSQL('attendance').modify(update).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Record not found', 404);
    SUCCESS_RESPONSE(self.res, update, 'Attendance updated');
  });
}

function api_bulk_action() {
  var self = this;
  var body = self.body;

  if (!body.ids || !Array.isArray(body.ids) || !body.action) {
    return ERROR_RESPONSE(self.res, 'IDs array and action are required', 400);
  }

  var validActions = ['approve', 'mark_present', 'mark_absent', 'mark_leave'];
  if (validActions.indexOf(body.action) === -1) {
    return ERROR_RESPONSE(self.res, 'Invalid action. Must be: ' + validActions.join(', '), 400);
  }

  var statusMap = {
    'approve': 'present',
    'mark_present': 'present',
    'mark_absent': 'absent',
    'mark_leave': 'on_leave'
  };

  var update = {
    status: statusMap[body.action],
    updatedAt: new Date().toISOString(),
    updatedBy: self.req.user.id
  };

  var processed = 0;
  var total = body.ids.length;

  body.ids.forEach(function(id) {
    NOSQL('attendance').modify(update).where('id', id).callback(function() {
      processed++;
      if (processed === total) {
        SUCCESS_RESPONSE(self.res, { processed: processed }, 'Bulk action completed: ' + body.action);
      }
    });
  });
}

function api_today() {
  var self = this;
  var today = new Date().toISOString().split('T')[0];

  NOSQL('attendance').find().where('date', today).callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch today attendance', 500);

    var summary = {
      date: today,
      total: records.length,
      checkedIn: records.filter(function(r) { return r.checkInTime && !r.checkOutTime; }).length,
      checkedOut: records.filter(function(r) { return r.checkOutTime; }).length,
      present: records.filter(function(r) { return r.status === 'present'; }).length,
      late: records.filter(function(r) { return r.status === 'late'; }).length,
      absent: records.filter(function(r) { return r.status === 'absent'; }).length,
      onLeave: records.filter(function(r) { return r.status === 'on_leave'; }).length,
      records: records
    };

    SUCCESS_RESPONSE(self.res, summary);
  });
}

function api_summary() {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);
  var guardId = self.query.guardId;
  var siteId = self.query.siteId;

  var findQuery = NOSQL('attendance').find();
  findQuery.where('date', '>=', month + '-01');
  findQuery.where('date', '<=', month + '-31');
  if (guardId) findQuery.where('guardId', guardId);
  if (siteId) findQuery.where('siteId', siteId);

  findQuery.callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch summary', 500);

    var totalDays = new Date(parseInt(month.split('-')[0]), parseInt(month.split('-')[1]), 0).getDate();

    var summary = {
      month: month,
      totalDays: totalDays,
      totalRecords: records.length,
      present: records.filter(function(r) { return r.status === 'present'; }).length,
      absent: records.filter(function(r) { return r.status === 'absent'; }).length,
      halfDay: records.filter(function(r) { return r.status === 'half_day'; }).length,
      late: records.filter(function(r) { return r.status === 'late'; }).length,
      onLeave: records.filter(function(r) { return r.status === 'on_leave'; }).length,
      weekOff: records.filter(function(r) { return r.status === 'week_off'; }).length,
      holiday: records.filter(function(r) { return r.status === 'holiday'; }).length,
      totalHours: records.reduce(function(sum, r) { return sum + (r.totalHours || 0); }, 0).toFixed(2),
      totalOvertimeHours: records.reduce(function(sum, r) { return sum + (r.overtimeHours || 0); }, 0).toFixed(2),
      attendanceRate: records.length > 0 ? Math.round((records.filter(function(r) { return r.status === 'present' || r.status === 'late'; }).length / records.length) * 100) : 0
    };

    SUCCESS_RESPONSE(self.res, summary);
  });
}

function api_export() {
  var self = this;
  var csv = require('csv-stringify');
  var month = self.query.month || new Date().toISOString().substring(0, 7);

  NOSQL('attendance').find().where('date', '>=', month + '-01').where('date', '<=', month + '-31').sort('date').callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Export failed', 500);

    var data = [['Date', 'Employee ID', 'Guard Name', 'Site', 'Shift', 'Check In', 'Check Out', 'Total Hours', 'Overtime', 'Status']];

    records.forEach(function(r) {
      data.push([
        r.date,
        r.guardEmployeeId || '',
        r.guardName || '',
        r.siteName || '',
        r.shift || '',
        r.checkInTime ? new Date(r.checkInTime).toLocaleTimeString() : '',
        r.checkOutTime ? new Date(r.checkOutTime).toLocaleTimeString() : '',
        r.totalHours || 0,
        r.overtimeHours || 0,
        r.status || ''
      ]);
    });

    csv(data, function(err, output) {
      if (err) return ERROR_RESPONSE(self.res, 'Export failed', 500);
      self.res.setHeader('Content-Type', 'text/csv');
      self.res.setHeader('Content-Disposition', 'attachment; filename=attendance_' + month + '.csv');
      self.res.send(output);
    });
  });
}

function api_guard_history(guardId) {
  var self = this;
  var pagination = PAGINATE(self.query);

  NOSQL('attendance').find().where('guardId', guardId).sort('date', true).skip(pagination.skip).take(pagination.limit).callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch history', 500);

    NOSQL('attendance').count().where('guardId', guardId).callback(function(err, total) {
      PAGINATED_RESPONSE(self.res, records || [], total || 0, pagination.page, pagination.limit);
    });
  });
}

function determineAttendanceStatus(now, shiftStart) {
  if (!shiftStart) return 'present';

  var shiftStartTime = new Date(now.toISOString().split('T')[0] + 'T' + shiftStart);
  var diffMinutes = (now - shiftStartTime) / 60000;

  if (diffMinutes <= 0) return 'present';
  if (diffMinutes <= 15) return 'present';
  if (diffMinutes <= 60) return 'late';
  return 'late';
}
