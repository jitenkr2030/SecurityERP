'use strict';

// =================================================================
// GPS API — Location Tracking & Geofencing
// =================================================================

exports.install = function() {
  F.route('/api/gps/track', api_track, ['authorize', 'post']);
  F.route('/api/gps/guard/{guardId}', api_guard_locations, ['authorize']);
  F.route('/api/gps/site/{siteId}', api_site_locations, ['authorize']);
  F.route('/api/gps/history', api_location_history, ['authorize']);
  F.route('/api/gps/geofence', api_check_geofence, ['authorize', 'post']);
  F.route('/api/gps/live', api_live_locations, ['authorize']);
};

function api_track() {
  var self = this;
  var body = self.body;

  if (!body.guardId || !body.latitude || !body.longitude) {
    return ERROR_RESPONSE(self.res, 'Guard ID, latitude and longitude are required', 400);
  }

  var gpsRecord = {
    id: UID(),
    guardId: body.guardId,
    latitude: parseFloat(body.latitude),
    longitude: parseFloat(body.longitude),
    accuracy: body.accuracy || null,
    altitude: body.altitude || null,
    speed: body.speed || null,
    heading: body.heading || null,
    battery: body.battery || null,
    isMoving: body.isMoving || false,
    timestamp: new Date().toISOString()
  };

  // Update guard's current location
  NOSQL('guards').modify({
    currentLatitude: gpsRecord.latitude,
    currentLongitude: gpsRecord.longitude,
    lastLocationUpdate: gpsRecord.timestamp,
    batteryLevel: gpsRecord.battery,
    updatedAt: gpsRecord.timestamp
  }).where('id', body.guardId).callback(function() {});

  // Check geofence
  NOSQL('guards').one().where('id', body.guardId).callback(function(err, guard) {
    if (guard && guard.assignedSiteId) {
      NOSQL('sites').one().where('id', guard.assignedSiteId).callback(function(err, site) {
        if (site && site.latitude && site.longitude) {
          var distance = calculateDistance(
            gpsRecord.latitude, gpsRecord.longitude,
            site.latitude, site.longitude
          );
          gpsRecord.isInsideGeofence = distance <= (site.geofenceRadius || 500);
          gpsRecord.distanceFromSite = Math.round(distance);

          if (!gpsRecord.isInsideGeofence) {
            // Create geofence breach alert
            var alert = {
              id: UID(),
              type: CONSTANTS.ALERT_TYPES.GEOFENCE,
              priority: CONSTANTS.ALERT_PRIORITY.MEDIUM,
              guardId: body.guardId,
              guardName: guard.firstName + ' ' + guard.lastName,
              siteId: site.id,
              siteName: site.name,
              message: guard.firstName + ' has left the geofence at ' + site.name + ' (distance: ' + Math.round(distance) + 'm)',
              latitude: gpsRecord.latitude,
              longitude: gpsRecord.longitude,
              acknowledged: false,
              createdAt: new Date().toISOString()
            };
            NOSQL('alerts').insert(alert);

            if (typeof BROADCAST === 'function') {
              BROADCAST('controlroom', { type: 'geofence_alert', alert: alert, timestamp: Date.now() });
            }
          }
        }

        saveGPSRecord(gpsRecord, self);
      });
    } else {
      saveGPSRecord(gpsRecord, self);
    }
  });
}

function saveGPSRecord(gpsRecord, self) {
  NOSQL('gps').insert(gpsRecord).callback(function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to save location', 500);

    // Broadcast location update
    if (typeof BROADCAST === 'function') {
      BROADCAST('controlroom', {
        type: 'guard_location',
        guardId: gpsRecord.guardId,
        latitude: gpsRecord.latitude,
        longitude: gpsRecord.longitude,
        battery: gpsRecord.battery,
        isInsideGeofence: gpsRecord.isInsideGeofence,
        timestamp: Date.now()
      });
    }

    SUCCESS_RESPONSE(self.res, {
      recorded: true,
      isInsideGeofence: gpsRecord.isInsideGeofence
    }, 'Location recorded');
  });
}

function api_guard_locations(guardId) {
  var self = this;
  var hours = parseInt(self.query.hours) || 24;
  var since = new Date(Date.now() - hours * 3600000).toISOString();

  NOSQL('gps').find().where('guardId', guardId).where('timestamp', '>=', since).sort('timestamp').callback(function(err, locations) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch locations', 500);
    SUCCESS_RESPONSE(self.res, {
      guardId: guardId,
      period: hours + ' hours',
      count: locations.length,
      locations: locations
    });
  });
}

function api_site_locations(siteId) {
  var self = this;

  NOSQL('guards').find().where('assignedSiteId', siteId).where('status', 'on_duty').callback(function(err, guards) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch locations', 500);

    var result = guards.map(function(g) {
      return {
        guardId: g.id,
        name: g.firstName + ' ' + g.lastName,
        employeeId: g.employeeId,
        latitude: g.currentLatitude,
        longitude: g.currentLongitude,
        battery: g.batteryLevel,
        lastUpdate: g.lastLocationUpdate
      };
    });

    SUCCESS_RESPONSE(self.res, { siteId: siteId, guards: result });
  });
}

function api_location_history() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var guardId = self.query.guardId;
  var date = self.query.date;

  var findQuery = NOSQL('gps').find();

  if (guardId) findQuery.where('guardId', guardId);
  if (date) {
    findQuery.where('timestamp', '>=', date + 'T00:00:00');
    findQuery.where('timestamp', '<=', date + 'T23:59:59');
  }

  findQuery.sort('timestamp', true).skip(pagination.skip).take(pagination.limit);

  findQuery.callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch history', 500);

    var countQuery = NOSQL('gps').count();
    if (guardId) countQuery.where('guardId', guardId);

    countQuery.callback(function(err, total) {
      PAGINATED_RESPONSE(self.res, records || [], total || 0, pagination.page, pagination.limit);
    });
  });
}

function api_check_geofence() {
  var self = this;
  var body = self.body;

  if (!body.latitude || !body.longitude || !body.siteId) {
    return ERROR_RESPONSE(self.res, 'Latitude, longitude and siteId are required', 400);
  }

  NOSQL('sites').one().where('id', body.siteId).callback(function(err, site) {
    if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

    if (!site.latitude || !site.longitude) {
      return SUCCESS_RESPONSE(self.res, { insideGeofence: null, message: 'Site coordinates not set' });
    }

    var distance = calculateDistance(body.latitude, body.longitude, site.latitude, site.longitude);
    var radius = site.geofenceRadius || 500;

    SUCCESS_RESPONSE(self.res, {
      insideGeofence: distance <= radius,
      distance: Math.round(distance),
      radius: radius,
      siteLatitude: site.latitude,
      siteLongitude: site.longitude
    });
  });
}

function api_live_locations() {
  var self = this;

  NOSQL('guards').find().or(function(q) {
    q.where('status', 'on_duty');
    q.where('status', 'active');
  }).callback(function(err, guards) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch locations', 500);

    var fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    var result = guards.filter(function(g) {
      return g.currentLatitude && g.currentLongitude && g.lastLocationUpdate;
    }).map(function(g) {
      return {
        guardId: g.id,
        name: g.firstName + ' ' + g.lastName,
        employeeId: g.employeeId,
        status: g.status,
        siteId: g.assignedSiteId,
        siteName: g.assignedSiteName,
        latitude: g.currentLatitude,
        longitude: g.currentLongitude,
        battery: g.batteryLevel,
        lastUpdate: g.lastLocationUpdate,
        isOnline: g.lastLocationUpdate >= fiveMinutesAgo
      };
    });

    SUCCESS_RESPONSE(self.res, { total: result.length, guards: result });
  });
}

// --- Haversine distance in meters ---
function calculateDistance(lat1, lon1, lat2, lon2) {
  var R = 6371000;
  var dLat = (lat2 - lat1) * Math.PI / 180;
  var dLon = (lon2 - lon1) * Math.PI / 180;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
          Math.sin(dLon / 2) * Math.sin(dLon / 2);
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
