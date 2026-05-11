'use strict';

// =================================================================
// Security ERP — Guards Page JavaScript
// =================================================================

var GuardsPage = {
  currentPage: 1,
  currentLimit: 25,
  currentStatus: '',
  currentSearch: '',
  total: 0,
  totalPages: 0
};

function loadGuards(page) {
  GuardsPage.currentPage = page || 1;

  var params = '?page=' + GuardsPage.currentPage + '&limit=' + GuardsPage.currentLimit;
  if (GuardsPage.currentStatus) params += '&status=' + GuardsPage.currentStatus;
  if (GuardsPage.currentSearch) params += '&search=' + encodeURIComponent(GuardsPage.currentSearch);

  Utils.showLoading('guardsTableBody');

  App.get('/guards' + params, function(response, status) {
    if (status !== 200 || !response || !response.success) {
      Utils.renderEmptyState('guardsTableBody', '&#9888;', 'Failed to load guards', 'Please try again later.');
      return;
    }

    var guards = response.data || [];
    GuardsPage.total = response.pagination ? response.pagination.total : guards.length;
    GuardsPage.totalPages = response.pagination ? response.pagination.pages : 1;

    renderGuardsTable(guards);
    Utils.renderPagination('pagination', GuardsPage.currentPage, GuardsPage.totalPages, 'loadGuards');
  });
}

function renderGuardsTable(guards) {
  var tbody = document.getElementById('guardsTableBody');
  if (!tbody) return;

  if (guards.length === 0) {
    Utils.renderEmptyState('guardsTableBody', '&#128104;', 'No guards found', 'Add your first guard to get started.', '+ Add Guard', '/guards/new');
    return;
  }

  var html = '';
  guards.forEach(function(g) {
    var initials = Utils.getInitials(g.firstName + ' ' + g.lastName);
    var color = Utils.stringToColor(g.firstName + ' ' + g.lastName);

    html += '<tr>';
    html += '<td data-label="Employee ID"><span class="fw-bold">' + (g.employeeId || '—') + '</span></td>';
    html += '<td data-label="Name"><div style="display:flex;align-items:center;gap:10px;">';
    html += '<div style="width:32px;height:32px;border-radius:50%;background:' + color + ';color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;flex-shrink:0;">' + initials + '</div>';
    html += '<div><div class="fw-bold">' + g.firstName + ' ' + g.lastName + '</div>';
    if (g.email) html += '<div class="text-xs text-muted">' + g.email + '</div>';
    html += '</div></div></td>';
    html += '<td data-label="Phone">' + (g.phone || '—') + '</td>';
    html += '<td data-label="Designation">' + (g.designation || '—') + '</td>';
    html += '<td data-label="Site">' + (g.assignedSiteName || '<span class="text-muted">Unassigned</span>') + '</td>';
    html += '<td data-label="Status">' + Utils.statusBadge(g.status) + '</td>';
    html += '<td data-label="Actions">';
    html += '<a href="/guards/' + g.id + '" class="btn btn-sm btn-outline">View</a> ';
    html += '<a href="/guards/' + g.id + '/edit" class="btn btn-sm btn-outline">Edit</a>';
    html += '</td>';
    html += '</tr>';
  });

  tbody.innerHTML = html;
}

function loadGuardStats() {
  App.get('/guards/stats', function(response) {
    if (response && response.success) {
      var s = response.data;
      setText('statTotal', s.total || 0);
      setText('statOnDuty', s.onDuty || 0);
      setText('statActive', s.active || 0);
      setText('statOnLeave', s.onLeave || 0);
      setText('statUnassigned', (s.total || 0) - (s.active || 0) - (s.onDuty || 0));
    }
  });
}

function filterGuards() {
  var search = document.getElementById('searchInput');
  var status = document.getElementById('statusFilter');
  GuardsPage.currentSearch = search ? search.value : '';
  GuardsPage.currentStatus = status ? status.value : '';
  loadGuards(1);
}

function exportGuards() {
  window.open('/api/guards/export', '_blank');
}

function setText(id, value) {
  var el = document.getElementById(id);
  if (el) el.textContent = value;
}

// --- Guard Detail Page ---
function loadGuardDetail(guardId) {
  if (!guardId) return;
  App.get('/guards/' + guardId, function(response) {
    if (response && response.success) {
      renderGuardDetail(response.data);
    } else {
      App.showToast('Failed to load guard details', 'error');
    }
  });
}

function renderGuardDetail(guard) {
  var container = document.getElementById('guardDetail');
  if (!container) return;

  var html = '<div class="card"><div class="card-body">';
  html += '<div style="display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap;">';

  var initials = Utils.getInitials(guard.firstName + ' ' + guard.lastName);
  var color = Utils.stringToColor(guard.firstName + ' ' + guard.lastName);

  html += '<div style="width:80px;height:80px;border-radius:50%;background:' + color + ';color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;flex-shrink:0;">' + initials + '</div>';
  html += '<div style="flex:1;">';
  html += '<h2 style="margin-bottom:4px;">' + guard.firstName + ' ' + guard.lastName + '</h2>';
  html += '<p class="text-muted mb-1">' + (guard.employeeId || '') + ' &bull; ' + (guard.designation || 'Security Guard') + '</p>';
  html += Utils.statusBadge(guard.status);
  html += '</div></div>';

  html += '<div class="form-row mt-2">';
  html += detailField('Phone', guard.phone);
  html += detailField('Email', guard.email);
  html += detailField('Date of Joining', Utils.formatDate(guard.dateOfJoining));
  html += detailField('Experience', guard.experience ? guard.experience + ' years' : '—');
  html += detailField('Assigned Site', guard.assignedSiteName || 'Unassigned');
  html += detailField('Current Shift', guard.currentShift || '—');
  html += detailField('Aadhar', guard.aadharNumber ? '****' + guard.aadharNumber.slice(-4) : '—');
  html += detailField('PAN', guard.panNumber || '—');
  html += detailField('Blood Group', guard.bloodGroup || '—');
  html += detailField('City', guard.city || '—');
  html += detailField('Emergency Contact', guard.emergencyContactName || '—');
  html += detailField('Emergency Phone', guard.emergencyContactPhone || '—');
  html += '</div>';
  html += '</div></div>';

  container.innerHTML = html;
}

function detailField(label, value) {
  return '<div class="form-group"><label>' + label + '</label><div class="form-control-static">' + (value || '—') + '</div></div>';
}

// --- Guard Form Page ---
function loadGuardForm(guardId) {
  if (guardId) {
    App.get('/guards/' + guardId, function(response) {
      if (response && response.success) {
        populateGuardForm(response.data);
      }
    });
  }
}

function populateGuardForm(guard) {
  var fields = ['firstName', 'lastName', 'phone', 'email', 'dateOfBirth', 'gender', 'bloodGroup',
    'address', 'city', 'state', 'pincode', 'aadharNumber', 'panNumber', 'dateOfJoining',
    'designation', 'experience', 'education', 'emergencyContactName', 'emergencyContactPhone',
    'bankName', 'bankAccountNumber', 'ifscCode', 'pfNumber', 'esiNumber'];

  fields.forEach(function(field) {
    var el = document.getElementById(field);
    if (el && guard[field]) el.value = guard[field];
  });
}

function saveGuard(guardId) {
  var form = document.getElementById('guardForm');
  if (!form) return;

  var required = ['firstName', 'lastName', 'phone', 'dateOfJoining'];
  for (var i = 0; i < required.length; i++) {
    var el = document.getElementById(required[i]);
    if (!el || !el.value.trim()) {
      App.showToast(required[i] + ' is required', 'error');
      if (el) el.focus();
      return;
    }
  }

  var data = {};
  var inputs = form.querySelectorAll('input, select, textarea');
  inputs.forEach(function(input) {
    if (input.name && input.value) data[input.name] = input.value;
  });

  var url = guardId ? '/guards/' + guardId : '/guards';
  var method = guardId ? 'put' : 'post';

  App[method](url, data, function(response, status) {
    if (response && response.success) {
      App.showToast(guardId ? 'Guard updated successfully' : 'Guard created successfully', 'success');
      setTimeout(function() { window.location.href = '/guards'; }, 1500);
    } else {
      App.showToast(response ? response.error : 'Failed to save guard', 'error');
    }
  });
}
