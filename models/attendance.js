'use strict';

// =================================================================
// Attendance Model — Attendance Business Logic
// =================================================================

const AttendanceModel = {

  TABLE: 'attendance',

  STATUS: CONSTANTS.ATTENDANCE_STATUS,
  CHECK_TYPE: CONSTANTS.CHECK_TYPE,

  validate: function(data) {
    var errors = [];

    if (!data.guardId) {
      errors.push({ field: 'guardId', message: 'Guard ID is required' });
    }

    if (!data.siteId) {
      errors.push({ field: 'siteId', message: 'Site ID is required' });
    }

    if (!data.date) {
      errors.push({ field: 'date', message: 'Date is required' });
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
      errors.push({ field: 'date', message: 'Date must be in YYYY-MM-DD format' });
    }

    return errors.length > 0 ? errors : null;
  },

  createCheckIn: function(data) {
    var now = new Date();
    return {
      id: UID(),
      guardId: data.guardId,
      guardName: data.guardName || '',
      guardEmployeeId: data.guardEmployeeId || '',
      siteId: data.siteId,
      siteName: data.siteName || '',
      clientId: data.clientId || '',
      clientName: data.clientName || '',
      date: data.date || now.toISOString().split('T')[0],
      checkInTime: now.toISOString(),
      checkInLatitude: data.latitude || null,
      checkInLongitude: data.longitude || null,
      checkInPhoto: data.photo || null,
      checkInMethod: data.method || 'gps',
      shift: data.shift || 'morning',
      shiftStart: data.shiftStart || null,
      shiftEnd: data.shiftEnd || null,
      checkOutTime: null,
      checkOutLatitude: null,
      checkOutLongitude: null,
      checkOutPhoto: null,
      totalHours: 0,
      overtimeHours: 0,
      status: 'present',
      isLate: false,
      lateByMinutes: 0,
      notes: data.notes || '',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
  },

  calculateHours: function(checkInTime, checkOutTime) {
    var checkIn = new Date(checkInTime);
    var checkOut = new Date(checkOutTime);
    var diffMs = checkOut - checkIn;
    return parseFloat((diffMs / 3600000).toFixed(2));
  },

  calculateOvertime: function(totalHours, standardHours) {
    standardHours = standardHours || 8;
    return totalHours > standardHours ? parseFloat((totalHours - standardHours).toFixed(2)) : 0;
  },

  determineStatus: function(checkInTime, shiftStart, gracePeriodMinutes) {
    if (!shiftStart) return 'present';

    gracePeriodMinutes = gracePeriodMinutes || 15;
    var shiftStartTime = new Date(checkInTime.split('T')[0] + 'T' + shiftStart);
    var checkIn = new Date(checkInTime);
    var diffMinutes = (checkIn - shiftStartTime) / 60000;

    if (diffMinutes <= gracePeriodMinutes) return 'present';
    if (diffMinutes <= 60) return 'late';
    return 'late';
  },

  getMonthlySummary: function(records) {
    var summary = {
      total: records.length,
      present: 0,
      absent: 0,
      halfDay: 0,
      late: 0,
      onLeave: 0,
      weekOff: 0,
      holiday: 0,
      totalHours: 0,
      overtimeHours: 0
    };

    records.forEach(function(r) {
      switch (r.status) {
        case 'present': summary.present++; break;
        case 'absent': summary.absent++; break;
        case 'half_day': summary.halfDay++; break;
        case 'late': summary.late++; break;
        case 'on_leave': summary.onLeave++; break;
        case 'week_off': summary.weekOff++; break;
        case 'holiday': summary.holiday++; break;
      }
      summary.totalHours += r.totalHours || 0;
      summary.overtimeHours += r.overtimeHours || 0;
    });

    summary.totalHours = parseFloat(summary.totalHours.toFixed(2));
    summary.overtimeHours = parseFloat(summary.overtimeHours.toFixed(2));
    summary.effectiveDays = summary.present + summary.late + (summary.halfDay * 0.5);
    summary.attendanceRate = summary.total > 0 ? Math.round(((summary.present + summary.late) / summary.total) * 100) : 0;

    return summary;
  },

  isWithinGeofence: function(latitude, longitude, siteLatitude, siteLongitude, radius) {
    if (!siteLatitude || !siteLongitude) return null;
    var R = 6371000;
    var dLat = (siteLatitude - latitude) * Math.PI / 180;
    var dLon = (siteLongitude - longitude) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(latitude * Math.PI / 180) * Math.cos(siteLatitude * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    var distance = R * c;
    return distance <= (radius || 500);
  }
};

module.exports = AttendanceModel;
