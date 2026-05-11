'use strict';

// =================================================================
// GPS Model — Location Tracking Business Logic
// =================================================================

const GpsModel = {

  TABLE: 'gps',

  create: function(data) {
    return {
      id: UID(),
      guardId: data.guardId,
      latitude: parseFloat(data.latitude),
      longitude: parseFloat(data.longitude),
      accuracy: data.accuracy ? parseFloat(data.accuracy) : null,
      altitude: data.altitude ? parseFloat(data.altitude) : null,
      speed: data.speed ? parseFloat(data.speed) : null,
      heading: data.heading ? parseFloat(data.heading) : null,
      battery: data.battery ? parseInt(data.battery) : null,
      isMoving: data.isMoving || false,
      source: data.source || 'gps',
      timestamp: new Date().toISOString()
    };
  },

  calculateDistance: function(lat1, lon1, lat2, lon2) {
    var R = 6371000;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  },

  isInsideGeofence: function(lat, lon, siteLat, siteLon, radius) {
    if (!siteLat || !siteLon) return null;
    var distance = this.calculateDistance(lat, lon, siteLat, siteLon);
    return {
      inside: distance <= (radius || 500),
      distance: Math.round(distance),
      radius: radius || 500
    };
  },

  calculateSpeed: function(lat1, lon1, time1, lat2, lon2, time2) {
    var distance = this.calculateDistance(lat1, lon1, lat2, lon2);
    var timeDiff = (new Date(time2) - new Date(time1)) / 1000;
    if (timeDiff <= 0) return 0;
    return parseFloat((distance / timeDiff * 3.6).toFixed(2));
  },

  calculateTotalDistance: function(locations) {
    if (!locations || locations.length < 2) return 0;
    var total = 0;
    for (var i = 1; i < locations.length; i++) {
      total += this.calculateDistance(
        locations[i - 1].latitude, locations[i - 1].longitude,
        locations[i].latitude, locations[i].longitude
      );
    }
    return Math.round(total);
  },

  getTimeSinceLastUpdate: function(timestamp) {
    if (!timestamp) return null;
    var diff = Date.now() - new Date(timestamp).getTime();
    var minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return minutes + 'm ago';
    var hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + 'h ' + (minutes % 60) + 'm ago';
    return Math.floor(hours / 24) + 'd ago';
  },

  isOnline: function(lastUpdate, thresholdMinutes) {
    if (!lastUpdate) return false;
    thresholdMinutes = thresholdMinutes || 5;
    var diff = Date.now() - new Date(lastUpdate).getTime();
    return diff <= thresholdMinutes * 60 * 1000;
  },

  filterByAccuracy: function(locations, maxAccuracy) {
    maxAccuracy = maxAccuracy || 100;
    return locations.filter(function(loc) {
      return !loc.accuracy || loc.accuracy <= maxAccuracy;
    });
  },

  clusterLocations: function(locations, radiusMeters) {
    radiusMeters = radiusMeters || 50;
    var clusters = [];

    locations.forEach(function(loc) {
      var added = false;
      for (var i = 0; i < clusters.length; i++) {
        var center = clusters[i].center;
        var dist = GpsModel.calculateDistance(loc.latitude, loc.longitude, center.latitude, center.longitude);
        if (dist <= radiusMeters) {
          clusters[i].points.push(loc);
          added = true;
          break;
        }
      }
      if (!added) {
        clusters.push({
          center: { latitude: loc.latitude, longitude: loc.longitude },
          points: [loc]
        });
      }
    });

    return clusters;
  }
};

module.exports = GpsModel;
