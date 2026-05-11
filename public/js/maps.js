'use strict';

// =================================================================
// Security ERP — Maps Utility (Leaflet.js Wrapper)
// =================================================================

var Maps = {
  instances: {},
  tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  defaultZoom: 13,

  // --- Create map ---
  create: function(containerId, options) {
    if (typeof L === 'undefined') {
      console.warn('Leaflet not loaded');
      return null;
    }

    options = options || {};
    var center = options.center || [28.6139, 77.2090];
    var zoom = options.zoom || this.defaultZoom;

    var map = L.map(containerId).setView(center, zoom);

    L.tileLayer(this.tileUrl, {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    this.instances[containerId] = map;
    return map;
  },

  // --- Get map instance ---
  get: function(containerId) {
    return this.instances[containerId] || null;
  },

  // --- Add guard marker ---
  addGuardMarker: function(map, guard, onClick) {
    var isOnline = guard.lastUpdate && (Date.now() - new Date(guard.lastUpdate).getTime()) < 300000;
    var color = isOnline ? '#27ae60' : '#95a5a6';
    if (guard.battery !== null && guard.battery < 20) color = '#e74c3c';

    var icon = L.divIcon({
      className: 'guard-map-marker',
      html: '<div style="width:30px;height:30px;border-radius:50%;background:' + color + ';border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">' + Utils.getInitials(guard.name) + '</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });

    var marker = L.marker([guard.latitude, guard.longitude], { icon: icon }).addTo(map);

    var popupContent = '<div style="min-width:160px;">' +
      '<strong style="font-size:14px;">' + guard.name + '</strong><br>' +
      '<span style="color:#666;">' + (guard.siteName || 'No site') + '</span><br>' +
      '<span style="font-size:12px;">Battery: ' + (guard.battery || '—') + '%</span><br>' +
      '<span style="font-size:11px;color:#999;">Updated: ' + Utils.timeAgo(guard.lastUpdate) + '</span>' +
      '</div>';

    marker.bindPopup(popupContent);

    if (onClick) {
      marker.on('click', function() { onClick(guard); });
    }

    return marker;
  },

  // --- Add site marker ---
  addSiteMarker: function(map, site, onClick) {
    var icon = L.divIcon({
      className: 'site-map-marker',
      html: '<div style="width:24px;height:24px;border-radius:4px;background:#0f3460;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;">&#9962;</div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    var marker = L.marker([site.latitude, site.longitude], { icon: icon }).addTo(map);
    marker.bindPopup('<strong>' + site.name + '</strong><br>' + (site.address || ''));

    if (onClick) marker.on('click', function() { onClick(site); });
    return marker;
  },

  // --- Draw geofence circle ---
  addGeofence: function(map, lat, lon, radius, options) {
    options = options || {};
    return L.circle([lat, lon], {
      radius: radius || 500,
      color: options.color || '#e94560',
      fillColor: options.fillColor || '#e94560',
      fillOpacity: options.fillOpacity || 0.08,
      weight: options.weight || 2,
      dashArray: options.dashArray || '5,5'
    }).addTo(map);
  },

  // --- Draw path ---
  drawPath: function(map, points, options) {
    if (!points || points.length < 2) return null;
    options = options || {};
    var latlngs = points.map(function(p) { return [p.latitude, p.longitude]; });
    return L.polyline(latlngs, {
      color: options.color || '#3498db',
      weight: options.weight || 3,
      opacity: options.opacity || 0.7,
      dashArray: options.dashArray || null
    }).addTo(map);
  },

  // --- Fit bounds to include all markers ---
  fitBounds: function(map, markers) {
    if (!markers || markers.length === 0) return;
    var group = L.featureGroup(markers);
    map.fitBounds(group.getBounds().pad(0.1));
  },

  // --- Remove marker ---
  removeMarker: function(map, marker) {
    if (marker && map) map.removeLayer(marker);
  },

  // --- Destroy map ---
  destroy: function(containerId) {
    var map = this.instances[containerId];
    if (map) {
      map.remove();
      delete this.instances[containerId];
    }
  },

  // --- Geocode address (using Nominatim) ---
  geocode: function(address, callback) {
    var url = 'https://nominatim.openstreetmap.org/search?format=json&q=' + encodeURIComponent(address);
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.onreadystatechange = function() {
      if (xhr.readyState !== 4) return;
      try {
        var results = JSON.parse(xhr.responseText);
        if (results.length > 0) {
          callback(null, {
            latitude: parseFloat(results[0].lat),
            longitude: parseFloat(results[0].lon),
            displayName: results[0].display_name
          });
        } else {
          callback('Not found', null);
        }
      } catch (e) {
        callback(e, null);
      }
    };
    xhr.send();
  },

  // --- Get current location ---
  getCurrentLocation: function(callback) {
    if (!navigator.geolocation) {
      callback('Geolocation not supported', null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      function(position) {
        callback(null, {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        });
      },
      function(error) {
        callback(error.message, null);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }
};
