'use strict';

// =================================================================
// Security ERP — Dashboard Page JavaScript
// =================================================================

var DashboardPage = {
  refreshInterval: null,
  charts: {}
};

function loadDashboard() {
  loadDashboardOverview();
  loadDashboardAlerts();
  loadAttendanceChart();
  loadSiteSummary();
  loadActivityFeed();

  // Auto-refresh every 60 seconds
  DashboardPage.refreshInterval = setInterval(function() {
    loadDashboardOverview();
    loadDashboardAlerts();
  }, 60000);
}

function loadDashboardOverview() {
  App.get('/dashboard/overview', function(response) {
    if (!response || !response.success) return;

    var data = response.data;
    setTextById('statActiveGuards', data.activeGuards || 0);
    setTextById('statOnDuty', data.onDutyGuards || 0);
    setTextById('statAttendance', (data.attendanceRate || 0) + '%');
    setTextById('statPatrols', (data.completedPatrols || 0) + '/' + (data.todayPatrols || 0));
    setTextById('statAlerts', data.activeAlerts || 0);
    setTextById('statIncidents', data.openIncidents || 0);
    setTextById('statClients', data.activeClients || 0);
    setTextById('statSites', data.activeSites || 0);
    setTextById('statVisitors', data.todayVisitors || 0);
  });
}

function loadDashboardAlerts() {
  App.get('/dashboard/alerts?limit=10', function(response) {
    if (!response || !response.success) return;

    var container = document.getElementById('alertsList');
    if (!container) return;

    var alerts = response.data;

    if (!alerts || alerts.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:30px;"><p>No active alerts</p></div>';
      return;
    }

    var html = '';
    alerts.forEach(function(alert) {
      var priorityClass = alert.priority || 'medium';
      html += '<div class="alert-item">';
      html += '<div class="alert-icon ' + priorityClass + '">&#9888;</div>';
      html += '<div class="alert-content">';
      html += '<div class="alert-message">' + (alert.message || alert.type) + '</div>';
      html += '<div class="alert-time">' + Utils.timeAgo(alert.createdAt) + '</div>';
      html += '</div>';
      html += '<button class="btn btn-sm btn-outline" onclick="acknowledgeAlert(\'' + alert.id + '\')">ACK</button>';
      html += '</div>';
    });

    container.innerHTML = html;
  });
}

function acknowledgeAlert(alertId) {
  App.put('/alerts/' + alertId + '/acknowledge', {}, function(response) {
    if (response && response.success) {
      App.showToast('Alert acknowledged', 'success');
      loadDashboardAlerts();
    }
  });
}

function loadAttendanceChart() {
  App.get('/dashboard/attendance-chart?days=7', function(response) {
    if (!response || !response.success) return;

    var canvas = document.getElementById('attendanceChart');
    if (!canvas) return;

    var data = response.data;
    var labels = data.map(function(d) { return d.label; });
    var presentData = data.map(function(d) { return d.present; });
    var absentData = data.map(function(d) { return d.absent; });

    if (typeof Chart !== 'undefined') {
      if (DashboardPage.charts.attendance) DashboardPage.charts.attendance.destroy();

      DashboardPage.charts.attendance = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [
            {
              label: 'Present',
              data: presentData,
              backgroundColor: 'rgba(39,174,96,0.8)',
              borderRadius: 4
            },
            {
              label: 'Absent',
              data: absentData,
              backgroundColor: 'rgba(231,76,60,0.8)',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
          scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
        }
      });
    }
  });
}

function loadSiteSummary() {
  App.get('/dashboard/site-summary', function(response) {
    if (!response || !response.success) return;

    var container = document.getElementById('siteSummaryGrid');
    if (!container) return;

    var sites = response.data;
    if (!sites || sites.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No active sites</p></div>';
      return;
    }

    var html = '';
    sites.forEach(function(site) {
      var percentage = site.requiredGuards > 0 ? Math.round((site.onDuty / site.requiredGuards) * 100) : 0;
      var fillClass = percentage >= 100 ? 'full' : percentage >= 50 ? 'partial' : 'low';

      html += '<div class="site-card">';
      html += '<div class="site-header"><span class="site-name">' + site.siteName + '</span>';
      html += Utils.statusBadge(site.isFullyStaffed ? 'active' : 'inactive') + '</div>';
      html += '<div class="site-meta">' + (site.clientName || '') + '</div>';
      html += '<div class="site-stats">';
      html += '<div class="site-stat"><div class="value">' + site.onDuty + '</div><div class="label">On Duty</div></div>';
      html += '<div class="site-stat"><div class="value">' + site.requiredGuards + '</div><div class="label">Required</div></div>';
      html += '</div>';
      html += '<div class="staffing-bar"><div class="staffing-fill ' + fillClass + '" style="width:' + Math.min(percentage, 100) + '%"></div></div>';
      html += '</div>';
    });

    container.innerHTML = html;
  });
}

function loadActivityFeed() {
  App.get('/dashboard/activity-feed?limit=15', function(response) {
    if (!response || !response.success) return;

    var container = document.getElementById('activityFeed');
    if (!container) return;

    var activities = response.data;
    if (!activities || activities.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:30px;"><p>No recent activity</p></div>';
      return;
    }

    var html = '';
    activities.forEach(function(activity) {
      var iconClass = activity.type || 'system';
      var icon = '&#128196;';
      switch (activity.type) {
        case 'attendance': icon = '&#9989;'; break;
        case 'incident': icon = '&#9888;'; break;
        case 'alert': icon = '&#128276;'; break;
        case 'visitor': icon = '&#128100;'; break;
        case 'patrol': icon = '&#128208;'; break;
      }

      html += '<div class="activity-item">';
      html += '<div class="activity-icon ' + iconClass + '">' + icon + '</div>';
      html += '<div class="activity-content">';
      html += '<div class="activity-text">' + (activity.message || '') + '</div>';
      html += '<div class="activity-time">' + Utils.timeAgo(activity.timestamp) + '</div>';
      html += '</div></div>';
    });

    container.innerHTML = html;
  });
}

function setTextById(id, value) {
  var el = document.getElementById(id);
  if (el) el.textContent = value;
}

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
  if (DashboardPage.refreshInterval) clearInterval(DashboardPage.refreshInterval);
  Object.values(DashboardPage.charts).forEach(function(chart) { if (chart) chart.destroy(); });
});
