'use strict';

// =================================================================
// Alert Model — Alert Business Logic
// =================================================================

const AlertModel = {

  TABLE: 'alerts',
  TYPES: CONSTANTS.ALERT_TYPES,
  PRIORITY: CONSTANTS.ALERT_PRIORITY,

  create: function(data) {
    return {
      id: UID(),
      type: data.type || this.TYPES.SYSTEM,
      priority: data.priority || this.PRIORITY.MEDIUM,
      guardId: data.guardId || null,
      guardName: data.guardName || null,
      siteId: data.siteId || null,
      siteName: data.siteName || null,
      incidentId: data.incidentId || null,
      patrolId: data.patrolId || null,
      message: data.message || '',
      description: data.description || '',
      latitude: data.latitude || null,
      longitude: data.longitude || null,
      metadata: data.metadata || {},
      acknowledged: false,
      acknowledgedBy: null,
      acknowledgedByName: null,
      acknowledgedAt: null,
      status: 'active',
      resolvedBy: null,
      resolvedByName: null,
      resolvedAt: null,
      resolution: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  },

  createSOS: function(guardId, guardName, latitude, longitude) {
    return this.create({
      type: this.TYPES.SOS,
      priority: this.PRIORITY.CRITICAL,
      guardId: guardId,
      guardName: guardName,
      message: 'SOS Alert - Guard ' + guardName + ' requires immediate assistance',
      latitude: latitude,
      longitude: longitude
    });
  },

  createGeofenceAlert: function(guardId, guardName, siteId, siteName, latitude, longitude, distance) {
    return this.create({
      type: this.TYPES.GEOFENCE,
      priority: this.PRIORITY.MEDIUM,
      guardId: guardId,
      guardName: guardName,
      siteId: siteId,
      siteName: siteName,
      message: guardName + ' has left the geofence at ' + siteName + ' (distance: ' + Math.round(distance) + 'm)',
      latitude: latitude,
      longitude: longitude
    });
  },

  createPatrolMissedAlert: function(guardId, guardName, siteId, siteName, patrolId) {
    return this.create({
      type: this.TYPES.PATROL_MISSED,
      priority: this.PRIORITY.HIGH,
      guardId: guardId,
      guardName: guardName,
      siteId: siteId,
      siteName: siteName,
      patrolId: patrolId,
      message: 'Patrol missed by ' + guardName + ' at ' + siteName
    });
  },

  createShiftAbsentAlert: function(guardId, guardName, siteId, siteName, shiftName) {
    return this.create({
      type: this.TYPES.SHIFT_ABSENT,
      priority: this.PRIORITY.HIGH,
      guardId: guardId,
      guardName: guardName,
      siteId: siteId,
      siteName: siteName,
      message: guardName + ' absent for ' + shiftName + ' shift at ' + siteName
    });
  },

  createLowBatteryAlert: function(guardId, guardName, battery) {
    return this.create({
      type: this.TYPES.LOW_BATTERY,
      priority: this.PRIORITY.LOW,
      guardId: guardId,
      guardName: guardName,
      message: guardName + '\'s device battery is low (' + battery + '%)',
      metadata: { battery: battery }
    });
  },

  acknowledge: function(alert, user) {
    alert.acknowledged = true;
    alert.acknowledgedBy = user.id;
    alert.acknowledgedByName = user.name;
    alert.acknowledgedAt = new Date().toISOString();
    alert.updatedAt = new Date().toISOString();
    return alert;
  },

  resolve: function(alert, resolution, user) {
    alert.status = 'resolved';
    alert.acknowledged = true;
    alert.acknowledgedBy = alert.acknowledgedBy || user.id;
    alert.acknowledgedAt = alert.acknowledgedAt || new Date().toISOString();
    alert.resolvedBy = user.id;
    alert.resolvedByName = user.name;
    alert.resolvedAt = new Date().toISOString();
    alert.resolution = resolution || '';
    alert.updatedAt = new Date().toISOString();
    return alert;
  },

  getActiveCount: function(alerts) {
    return alerts.filter(function(a) { return !a.acknowledged; }).length;
  },

  getCriticalCount: function(alerts) {
    return alerts.filter(function(a) { return !a.acknowledged && a.priority === 'critical'; }).length;
  },

  getResponseTime: function(alert) {
    if (!alert.acknowledgedAt) return null;
    var created = new Date(alert.createdAt);
    var acknowledged = new Date(alert.acknowledgedAt);
    return Math.round((acknowledged - created) / 60000);
  },

  getAverageResponseTime: function(alerts) {
    var responded = alerts.filter(function(a) { return a.acknowledgedAt; });
    if (responded.length === 0) return 0;
    var total = responded.reduce(function(sum, a) {
      return sum + (AlertModel.getResponseTime(a) || 0);
    }, 0);
    return Math.round(total / responded.length);
  }
};

module.exports = AlertModel;
