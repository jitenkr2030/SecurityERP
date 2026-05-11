'use strict';

// =================================================================
// Security ERP — Control Room Page JavaScript
// =================================================================

var ControlRoom = {
  map: null,
  markers: {},
  activeTab: 'guards',
  refreshInterval: null,
  sosActive: false
};

function initControlRoom() {
  initMap();
  loadControlRoomOverview();
  loadActiveGuards();
  loadActiveAlerts();
  switchPanelTab('guards');

  ControlRoom.refreshInterval = setInterval(function() {
    loadControlRoomOverview();
    loadActiveGuards();
  }, 30000);
}

function initMap() {
  var mapContainer = document.getElementById('crMap');
  if (!mapContainer || typeof L === 'undefined') return;

  ControlRoom.map = L.map('crMap').setView([28.6139, 77.2090], 12);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(ControlRoom.map);

  // Load initial guard locations
  loadGuardLocations();
}

function loadGuardLocations() {
  App.get('/gps/live', function(response) {
    if (!response || !response.success) return;

    var guards = response.data.guards || [];
    var now = Date.now();

    // Clear existing markers
    Object.keys(ControlRoom.markers).forEach(function(id) {
      ControlRoom.map.removeLayer(ControlRoom.markers[id]);
    });
    ControlRoom.markers = {};

    guards.forEach(function(g) {
      if (!g.latitude || !g.longitude) return;

      var isOnline = g.lastUpdate && (now - new Date(g.lastUpdate).getTime()) < 300000;
      var markerColor = isOnline ? '#27ae60' : '#95a5a6';
      if (g.battery !== null && g.battery < 20) markerColor = '#e74c3c';

      var icon = L.divIcon({
        className: 'guard-marker',
        html: '<div style="width:28px;height:28px;border-radius:50%;background:' + markerColor + ';border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">' + Utils.getInitials(g.name) + '</div>',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      var marker = L.marker([g.latitude, g.longitude], { icon: icon })
        .addTo(ControlRoom.map)
        .bindPopup('<strong>' + g.name + '</strong><br>' +
          (g.siteName || 'No site') + '<br>' +
          'Status: ' + (g.status || '—') + '<br>' +
          'Battery: ' + (g.battery || '—') + '%<br>' +
          'Updated: ' + Utils.timeAgo(g.lastUpdate));

      ControlRoom.markers[g.guardId] = marker;
    });
  });
}

function loadControlRoomOverview() {
  App.get('/controlroom/overview', function(response) {
    if (!response || !response.success) return;

    var data = response.data;
    setTextById('crOnDuty', data.onDutyGuards || 0);
    setTextById('crPresent', data.todayPresent || 0);
    setTextById('crAlerts', data.activeAlerts || 0);
    setTextById('crPatrols', data.activePatrols || 0);
    setTextById('crIncidents', data.openIncidents || 0);
    setTextById('crAttendanceRate', (data.attendanceRate || 0) + '%');

    // Update guard count badge
    var guardBadge = document.getElementById('guardTabCount');
    if (guardBadge) guardBadge.textContent = data.onDutyGuards || 0;

    var alertBadge = document.getElementById('alertTabCount');
    if (alertBadge) alertBadge.textContent = data.activeAlerts || 0;
  });
}

function loadActiveGuards() {
  App.get('/controlroom/guards/active', function(response) {
    if (!response || !response.success) return;

    var container = document.getElementById('guardList');
    if (!container) return;

    var guards = response.data;
    if (!guards || guards.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:30px;"><p>No active guards</p></div>';
      return;
    }

    var html = '';
    guards.forEach(function(g) {
      var isOnline = g.lastSeen && (Date.now() - new Date(g.lastSeen).getTime()) < 300000;
      var avatarClass = isOnline ? 'online' : 'offline';
      if (g.battery !== null && g.battery < 15) avatarClass = 'alert';

      html += '<div class="cr-guard-item" onclick="focusGuard(\'' + g.id + '\')">';
      html += '<div class="guard-avatar ' + avatarClass + '">' + Utils.getInitials(g.name) + '</div>';
      html += '<div class="guard-info">';
      html += '<div class="guard-name">' + g.name + '</div>';
      html += '<div class="guard-site">' + (g.siteName || 'Unassigned') + '</div>';
      html += '</div>';
      html += '<div class="guard-meta">';
      html += '<div class="guard-battery">' + Utils.batteryIcon(g.battery) + ' ' + (g.battery !== null ? g.battery + '%' : '—') + '</div>';
      html += '<div class="guard-time">' + Utils.timeAgo(g.lastSeen) + '</div>';
      html += '</div></div>';
    });

    container.innerHTML = html;
  });
}

function loadActiveAlerts() {
  App.get('/controlroom/alerts?limit=20', function(response) {
    if (!response || !response.success) return;

    var container = document.getElementById('alertList');
    if (!container) return;

    var alerts = response.data || [];
    if (alerts.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:30px;"><p>No active alerts</p></div>';
      return;
    }

    var html = '';
    alerts.forEach(function(a) {
      html += '<div class="alert-item">';
      html += '<div class="alert-icon ' + (a.priority || 'medium') + '">&#9888;</div>';
      html += '<div class="alert-content">';
      html += '<div class="alert-message">' + (a.message || a.type) + '</div>';
      html += '<div class="alert-time">' + Utils.timeAgo(a.createdAt) + '</div>';
      html += '</div>';
      html += '<button class="btn btn-sm btn-outline" onclick="acknowledgeCRAlert(\'' + a.id + '\')">ACK</button>';
      html += '</div>';
    });

    container.innerHTML = html;
  });
}

function switchPanelTab(tab) {
  ControlRoom.activeTab = tab;

  document.querySelectorAll('.cr-panel-tab').forEach(function(el) { el.classList.remove('active'); });
  document.querySelectorAll('.cr-panel-section').forEach(function(el) { el.classList.remove('active'); });

  var tabEl = document.querySelector('.cr-panel-tab[data-tab="' + tab + '"]');
  if (tabEl) tabEl.classList.add('active');

  var section = document.getElementById('panel-' + tab);
  if (section) section.classList.add('active');
}

function focusGuard(guardId) {
  var marker = ControlRoom.markers[guardId];
  if (marker && ControlRoom.map) {
    ControlRoom.map.setView(marker.getLatLng(), 16);
    marker.openPopup();
  }
}

function acknowledgeCRAlert(alertId) {
  App.put('/controlroom/alerts/' + alertId + '/acknowledge', {}, function(response) {
    if (response && response.success) {
      App.showToast('Alert acknowledged', 'success');
      loadActiveAlerts();
      loadControlRoomOverview();
    }
  });
}

function centerMap() {
  if (ControlRoom.map) {
    ControlRoom.map.setView([28.6139, 77.2090], 12);
  }
}

function toggleMapLayer() {
  // Toggle satellite view
}

function broadcastMessage() {
  var message = prompt('Enter broadcast message:');
  if (!message) return;

  App.post('/controlroom/broadcast', { message: message, target: 'global' }, function(response) {
    if (response && response.success) {
      App.showToast('Message broadcasted', 'success');
    }
  });
}

// Handle real-time events
function handleGuardLocation(data) {
  if (!ControlRoom.map || !data.latitude || !data.longitude) return;

  var existing = ControlRoom.markers[data.guardId];
  if (existing) {
    existing.setLatLng([data.latitude, data.longitude]);
  }
}

function handleSOSAlert(data) {
  ControlRoom.sosActive = true;
  var banner = document.getElementById('sosBanner');
  if (banner) {
    banner.classList.add('active');
    var sosText = banner.querySelector('.sos-text');
    if (sosText) sosText.textContent = 'SOS: ' + (data.guardName || 'Unknown') + ' — ' + (data.message || 'Emergency');
  }
  App.showToast('SOS ALERT: ' + (data.guardName || 'Unknown guard'), 'error', 10000);
}

function dismissSOS() {
  ControlRoom.sosActive = false;
  var banner = document.getElementById('sosBanner');
  if (banner) banner.classList.remove('active');
}

// Cleanup
window.addEventListener('beforeunload', function() {
  if (ControlRoom.refreshInterval) clearInterval(ControlRoom.refreshInterval);
});
