'use strict';

// =================================================================
// Shift Model — Shift Business Logic
// =================================================================

const ShiftModel = {

  TABLE: 'shifts',
  TYPES: CONSTANTS.SHIFT_TYPES,

  DAYS_OF_WEEK: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],

  validate: function(data) {
    var errors = [];

    if (!data.name || data.name.trim().length < 2) {
      errors.push({ field: 'name', message: 'Shift name is required' });
    }

    if (!data.startTime || !/^\d{2}:\d{2}$/.test(data.startTime)) {
      errors.push({ field: 'startTime', message: 'Start time is required (HH:MM)' });
    }

    if (!data.endTime || !/^\d{2}:\d{2}$/.test(data.endTime)) {
      errors.push({ field: 'endTime', message: 'End time is required (HH:MM)' });
    }

    if (!data.siteId) {
      errors.push({ field: 'siteId', message: 'Site ID is required' });
    }

    if (data.requiredGuards !== undefined) {
      var guards = parseInt(data.requiredGuards);
      if (isNaN(guards) || guards < 1 || guards > 100) {
        errors.push({ field: 'requiredGuards', message: 'Required guards must be between 1 and 100' });
      }
    }

    if (data.days && Array.isArray(data.days)) {
      var invalidDays = data.days.filter(function(d) { return ShiftModel.DAYS_OF_WEEK.indexOf(d) === -1; });
      if (invalidDays.length > 0) {
        errors.push({ field: 'days', message: 'Invalid day(s): ' + invalidDays.join(', ') });
      }
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data, userId) {
    return {
      id: UID(),
      name: data.name.trim(),
      type: data.type || this.TYPES.MORNING,
      startTime: data.startTime,
      endTime: data.endTime,
      siteId: data.siteId,
      siteName: data.siteName || '',
      requiredGuards: parseInt(data.requiredGuards) || 1,
      assignedGuards: [],
      days: data.days || this.DAYS_OF_WEEK,
      breakDuration: parseInt(data.breakDuration) || 30,
      gracePeriod: parseInt(data.gracePeriod) || 15,
      overtimeThreshold: parseInt(data.overtimeThreshold) || 480,
      color: data.color || '#3498db',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: userId
    };
  },

  getDuration: function(startTime, endTime) {
    var start = new Date('2000-01-01T' + startTime);
    var end = new Date('2000-01-01T' + endTime);
    var diff = end - start;
    if (diff < 0) diff += 24 * 60 * 60 * 1000;
    return Math.round(diff / 60000);
  },

  getDurationHours: function(startTime, endTime) {
    return (this.getDuration(startTime, endTime) / 60).toFixed(1);
  },

  isOvernight: function(startTime, endTime) {
    return endTime < startTime;
  },

  getAssignedCountForDate: function(shift, date) {
    return (shift.assignedGuards || []).filter(function(a) { return a.date === date; }).length;
  },

  isFullyStaffed: function(shift, date) {
    return this.getAssignedCountForDate(shift, date) >= shift.requiredGuards;
  },

  timeOverlaps: function(shift1Start, shift1End, shift2Start, shift2End) {
    return shift1Start < shift2End && shift2Start < shift1End;
  }
};

module.exports = ShiftModel;
