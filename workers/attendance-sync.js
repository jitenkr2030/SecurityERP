'use strict';

// =================================================================
// Attendance Sync Worker — Auto-mark Absents & Shift Validation
// =================================================================

var AttendanceSyncWorker = {
  name: 'attendance-sync',

  run: function() {
    var self = this;
    var today = new Date().toISOString().split('T')[0];
    var currentHour = new Date().getHours();

    F.logger.info('[AttendanceSync] Running sync for ' + today);

    return new Promise(function(resolve, reject) {
      // Get all active shifts
      NOSQL('shifts').find().where('isActive', true).callback(function(err, shifts) {
        if (err) {
          F.logger.error('[AttendanceSync] Failed to fetch shifts: ' + err.message);
          reject(err);
          return;
        }

        var processed = 0;
        var alertsCreated = 0;

        shifts.forEach(function(shift) {
          // Parse shift end time
          var shiftEndHour = parseInt(shift.endTime.split(':')[0]);

          // Only process if shift has ended
          if (currentHour < shiftEndHour + 1) {
            processed++;
            if (processed >= shifts.length) self.finish(resolve, alertsCreated);
            return;
          }

          // Get assigned guards for today
          var todayAssignments = (shift.assignedGuards || []).filter(function(a) {
            return a.date === today;
          });

          todayAssignments.forEach(function(assignment) {
            // Check if guard has attendance record
            NOSQL('attendance').one()
              .where('guardId', assignment.guardId)
              .where('date', today)
              .callback(function(err, record) {
                if (!record || (!record.checkInTime && record.status !== 'on_leave' && record.status !== 'week_off' && record.status !== 'holiday')) {
                  // Mark as absent
                  var absentRecord = {
                    id: UID(),
                    guardId: assignment.guardId,
                    guardName: assignment.guardName || '',
                    siteId: shift.siteId,
                    siteName: shift.siteName || '',
                    date: today,
                    shift: shift.name,
                    status: 'absent',
                    checkInTime: null,
                    checkOutTime: null,
                    totalHours: 0,
                    overtimeHours: 0,
                    notes: 'Auto-marked absent by system',
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                  };

                  if (record) {
                    NOSQL('attendance').modify(absentRecord).where('id', record.id).callback(function() {});
                  } else {
                    NOSQL('attendance').insert(absentRecord);
                  }

                  // Create shift absence alert
                  var alert = {
                    id: UID(),
                    type: 'shift_absent',
                    priority: 'high',
                    guardId: assignment.guardId,
                    guardName: assignment.guardName || '',
                    siteId: shift.siteId,
                    siteName: shift.siteName || '',
                    message: (assignment.guardName || 'Guard') + ' absent for ' + shift.name + ' shift at ' + (shift.siteName || 'site'),
                    acknowledged: false,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                  };

                  NOSQL('alerts').insert(alert);
                  alertsCreated++;

                  // Broadcast
                  if (typeof BROADCAST === 'function') {
                    BROADCAST('controlroom', {
                      type: 'shift_absent_alert',
                      alert: alert,
                      timestamp: Date.now()
                    });
                  }
                }

                processed++;
                if (processed >= shifts.length * todayAssignments.length || processed >= shifts.length) {
                  self.finish(resolve, alertsCreated);
                }
              });
          });

          if (todayAssignments.length === 0) {
            processed++;
            if (processed >= shifts.length) self.finish(resolve, alertsCreated);
          }
        });

        if (shifts.length === 0) {
          self.finish(resolve, 0);
        }
      });
    });
  },

  finish: function(resolve, alertsCreated) {
    F.logger.info('[AttendanceSync] Completed. Alerts created: ' + alertsCreated);
    resolve({ alertsCreated: alertsCreated });
  }
};

module.exports = AttendanceSyncWorker;
