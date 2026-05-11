'use strict';

// =================================================================
// Security ERP — Patrol Page JavaScript
// =================================================================

var PatrolPage = {
  currentPage: 1,
  limit: 25,
  filters: {}
};

function loadPatrols(page) {
  PatrolPage.currentPage = page || 1;

  var params = '?page=' + PatrolPage.currentPage + '&limit=' + PatrolPage.limit;
  if (PatrolPage.filters.siteId) params += '&siteId=' + PatrolPage.filters.siteId;
  if (PatrolPage.filters.status) params += '&status=' + PatrolPage.filters.status;
  if (PatrolPage.filters.date) params += '&date=' + PatrolPage.filters.date;

  Utils.showLoading('patrolTableBody');

  App.get('/patrols' + params, function(response, status) {
    if (status !== 200 || !response || !response.success) {
      Utils.renderEmptyState('patrolTableBody', '&#128208;', 'No patrols found', 'Schedule patrols to see them here.');
      return;
    }

    renderPatrolTable(response.data || []);
    Utils.renderPagination('pagination', PatrolPage.currentPage, response.pagination ? response.pagination.pages : 1, 'loadPatrols');
  });
}

function renderPatrolTable(patrols) {
  var tbody = document.getElementById('patrolTableBody');
  if (!tbody) return;

  if (patrols.length === 0) {
    Utils.renderEmptyState('patrolTableBody', '&#128208;', 'No patrols found', 'Schedule patrols from the site settings.');
    return;
  }

  var html = '';
  patrols.forEach(function(p) {
    var checkpointProgress = p.totalCheckpoints > 0 ? Math.round((p.completedCheckpoints / p.totalCheckpoints) * 100) : 0;
    var color = Utils.stringToColor(p.guardName || '');

    html += '<tr>';
    html += '<td data-label="Code"><span class="fw-bold">' + (p.patrolCode || '—') + '</span></td>';
    html += '<td data-label="Date">' + Utils.formatDate(p.scheduledDate) + '</td>';
    html += '<td data-label="Time">' + (p.scheduledTime || '—') + '</td>';
    html += '<td data-label="Guard"><div style="display:flex;align-items:center;gap:8px;">';
    html += '<div style="width:28px;height:28px;border-radius:50%;background:' + color + ';color:#fff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;">' + Utils.getInitials(p.guardName || '') + '</div>';
    html += '<span>' + (p.guardName || '—') + '</span></div></td>';
    html += '<td data-label="Site">' + (p.siteName || '—') + '</td>';
    html += '<td data-label="Checkpoints">';
    html += '<div style="display:flex;align-items:center;gap:8px;">';
    html += '<div style="flex:1;height:6px;background:#eee;border-radius:3px;overflow:hidden;"><div style="width:' + checkpointProgress + '%;height:100%;background:' + (checkpointProgress === 100 ? '#27ae60' : checkpointProgress > 50 ? '#f39c12' : '#e74c3c') + ';border-radius:3px;"></div></div>';
    html += '<span class="text-xs">' + p.completedCheckpoints + '/' + p.totalCheckpoints + '</span>';
    html += '</div></td>';
    html += '<td data-label="Status">' + Utils.statusBadge(p.status) + '</td>';
    html += '<td data-label="Duration">' + (p.duration ? p.duration + ' min' : '—') + '</td>';
    html += '<td data-label="Actions">';
    html += '<a href="/patrol/' + p.id + '" class="btn btn-sm btn-outline">View</a>';
    html += '</td>';
    html += '</tr>';
  });

  tbody.innerHTML = html;
}

function loadPatrolStats() {
  App.get('/patrols/stats', function(response) {
    if (!response || !response.success) return;

    var s = response.data;
    setTextById('patrolTotal', s.total || 0);
    setTextById('patrolCompleted', s.completed || 0);
    setTextById('patrolMissed', s.missed || 0);
    setTextById('patrolCompliance', (s.complianceRate || 0) + '%');
    setTextById('patrolAvgDuration', (s.averageDuration || 0) + ' min');
  });
}

function filterPatrols() {
  var siteSelect = document.getElementById('filterSite');
  var statusSelect = document.getElementById('filterStatus');
  var dateInput = document.getElementById('filterDate');

  PatrolPage.filters = {
    siteId: siteSelect ? siteSelect.value : '',
    status: statusSelect ? statusSelect.value : '',
    date: dateInput ? dateInput.value : ''
  };

  loadPatrols(1);
}

function loadTodayPatrols() {
  App.get('/patrols/today', function(response) {
    if (!response || !response.success) return;

    var data = response.data;
    setTextById('todayPatrolTotal', data.total || 0);
    setTextById('todayPatrolScheduled', data.scheduled || 0);
    setTextById('todayPatrolInProgress', data.inProgress || 0);
    setTextById('todayPatrolCompleted', data.completed || 0);
    setTextById('todayPatrolMissed', data.missed || 0);
  });
}

function setTextById(id, value) {
  var el = document.getElementById(id);
  if (el) el.textContent = value;
}
