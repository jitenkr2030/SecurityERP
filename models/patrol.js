'use strict';

// =================================================================
// Patrol Model — Patrol Business Logic
// =================================================================

const PatrolModel = {

  TABLE: 'patrols',
  STATUS: CONSTANTS.PATROL_STATUS,
  CHECKPOINT_STATUS: CONSTANTS.CHECKPOINT_STATUS,

  validate: function(data) {
    var errors = [];

    if (!data.siteId) errors.push({ field: 'siteId', message: 'Site ID is required' });
    if (!data.guardId) errors.push({ field: 'guardId', message: 'Guard ID is required' });
    if (!data.scheduledDate) errors.push({ field: 'scheduledDate', message: 'Scheduled date is required' });
    if (!data.scheduledTime) errors.push({ field: 'scheduledTime', message: 'Scheduled time is required' });

    if (data.scheduledDate && !/^\d{4}-\d{2}-\d{2}$/.test(data.scheduledDate)) {
      errors.push({ field: 'scheduledDate', message: 'Date must be in YYYY-MM-DD format' });
    }

    if (data.scheduledTime && !/^\d{2}:\d{2}$/.test(data.scheduledTime)) {
      errors.push({ field: 'scheduledTime', message: 'Time must be in HH:MM format' });
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data, checkpoints) {
    return {
      id: UID(),
      patrolCode: 'PAT-' + Date.now().toString(36).toUpperCase(),
      siteId: data.siteId,
      siteName: data.siteName || '',
      guardId: data.guardId,
      guardName: data.guardName || '',
      clientId: data.clientId || '',
      scheduledDate: data.scheduledDate,
      scheduledTime: data.scheduledTime,
      route: data.route || 'standard',
      checkpoints: (checkpoints || []).map(function(cp) {
        return {
          checkpointId: cp.id,
          name: cp.name,
          order: cp.order || 0,
          latitude: cp.latitude,
          longitude: cp.longitude,
          scanType: cp.scanType || 'qr',
          status: 'pending',
          scannedAt: null,
          scannedLatitude: null,
          scannedLongitude: null,
          notes: null
        };
      }),
      totalCheckpoints: (checkpoints || []).length,
      completedCheckpoints: 0,
      status: this.STATUS.SCHEDULED,
      startedAt: null,
      completedAt: null,
      duration: 0,
      distance: 0,
      notes: data.notes || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: data.createdBy
    };
  },

  start: function(patrol) {
    patrol.status = this.STATUS.IN_PROGRESS;
    patrol.startedAt = new Date().toISOString();
    patrol.updatedAt = new Date().toISOString();
    return patrol;
  },

  scanCheckpoint: function(patrol, checkpointId, locationData) {
    var found = false;
    patrol.checkpoints = patrol.checkpoints.map(function(cp) {
      if (cp.checkpointId === checkpointId && cp.status === 'pending') {
        found = true;
        return {
          checkpointId: cp.checkpointId,
          name: cp.name,
          order: cp.order,
          latitude: cp.latitude,
          longitude: cp.longitude,
          scanType: cp.scanType,
          status: 'visited',
          scannedAt: new Date().toISOString(),
          scannedLatitude: locationData ? locationData.latitude : null,
          scannedLongitude: locationData ? locationData.longitude : null,
          notes: locationData ? locationData.notes : null
        };
      }
      return cp;
    });

    if (found) {
      patrol.completedCheckpoints = patrol.checkpoints.filter(function(cp) {
        return cp.status === 'visited';
      }).length;
    }

    patrol.updatedAt = new Date().toISOString();
    return { patrol: patrol, found: found };
  },

  complete: function(patrol) {
    var allVisited = patrol.completedCheckpoints >= patrol.totalCheckpoints;
    patrol.status = allVisited ? this.STATUS.COMPLETED : this.STATUS.PARTIAL;
    patrol.completedAt = new Date().toISOString();

    if (patrol.startedAt) {
      patrol.duration = Math.round((new Date(patrol.completedAt) - new Date(patrol.startedAt)) / 60000);
    }

    patrol.updatedAt = new Date().toISOString();
    return patrol;
  },

  markMissed: function(patrol) {
    patrol.status = this.STATUS.MISSED;
    patrol.updatedAt = new Date().toISOString();
    return patrol;
  },

  getComplianceRate: function(patrols) {
    if (!patrols || patrols.length === 0) return 0;
    var completed = patrols.filter(function(p) { return p.status === 'completed'; }).length;
    return Math.round((completed / patrols.length) * 100);
  },

  getAverageDuration: function(patrols) {
    var completed = patrols.filter(function(p) { return p.duration > 0; });
    if (completed.length === 0) return 0;
    var totalDuration = completed.reduce(function(sum, p) { return sum + p.duration; }, 0);
    return Math.round(totalDuration / completed.length);
  },

  getCheckpointCompletionRate: function(patrol) {
    if (patrol.totalCheckpoints === 0) return 0;
    return Math.round((patrol.completedCheckpoints / patrol.totalCheckpoints) * 100);
  }
};

module.exports = PatrolModel;
