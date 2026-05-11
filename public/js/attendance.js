'use strict';

// =================================================================
// Security ERP — Attendance Page JavaScript
// =================================================================

var AttendancePage = {
  currentPage: 1,
  limit: 25,
  filters: {}
};

function loadAttendance(page) {
  AttendancePage.currentPage = page || 1;

  var params = '?page=' + AttendancePage.currentPage + '&limit=' + AttendancePage.limit;
  if (AttendancePage.filters.date) params += '&date=' + AttendancePage.filters.date;
  if (AttendancePage.filters.siteId) params += '&siteId=' + AttendancePage.filters.siteId;
  if (AttendancePage.filters.status) params += '&status=' + AttendancePage.filters.status;
  if (AttendancePage.filters.month) params += '&month=' + AttendancePage.filters.month;

  Utils.showLoading('attendanceTableBody');

  App.get('/attendance' + params, function(response, status) {
    if (status !== 200 || !response || !response.success) {
      Utils.renderEmptyState('attendanceTableBody', '&#128197;', 'No attendance records', 'Records will appear once guards check in.');
      return;
    }

    renderAttendanceTable(response.data || []);
    Utils.renderPagination('pagination', AttendancePage.currentPage, response.pagination ? response.pagination.pages : 1, 'loadAttendance');
  });
}

function renderAttendanceTable(records) {
  var tbody = document.getElementById('attendanceTableBody');
  if (!tbody) return;

  if (records.length === 0) {
    Utils.renderEmptyState('attendanceTableBody', '&#128197;', 'No records found', 'Try adjusting your filters.');
    return;
  }

  var html = '';
  records.forEach(function(r) {
    var color = Utils.stringToColor(r.guardName || '');
    html += '<tr>';
    html += '<td data-label="Guard"><div style="display:flex;align-items:center;gap:8px;">';
    html += '<div style="width:28px;height:28px;border-radius:50%;background:' + color + ';color:#fff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;">' + Utils.getInitials(r.guardName || '') + '</div>';
    html += '<span>' + (r.guardName || '—') + '</span></div></td>';
    html += '<td data-label="Site">' + (r.siteName || '—') + '</td>';
    html += '<td data-label="Date">' + Utils.formatDate(r.date) + '</td>';
    html += '<td data-label="Shift">' + (r.shift || '—') + '</td>';
    html += '<td data-label="Check In">' + Utils.formatTime(r.checkInTime) + '</td>';
    html += '<td data-label="Check Out">' + Utils.formatTime(r.checkOutTime) + '</td>';
    html += '<td data-label="Hours">' + (r.totalHours ? r.totalHours.toFixed(1) + 'h' : '—') + '</td>';
    html += '<td data-label="OT">' + (r.overtimeHours > 0 ? '<span class="text-warning">' + r.overtimeHours.toFixed(1) + 'h</span>' : '—') + '</td>';
    html += '<td data-label="Status">' + Utils.statusBadge(r.status) + '</td>';
    html += '</tr>';
  });

  tbody.innerHTML = html;
}

function loadTodayAttendance() {
  App.get('/attendance/today', function(response) {
    if (!response || !response.success) return;

    var data = response.data;
    setTextById('todayTotal', data.total || 0);
    setTextById('todayPresent', data.checkedIn || 0);
    setTextById('todayCheckedOut', data.checkedOut || 0);
    setTextById('todayLate', data.late || 0);
    setTextById('todayAbsent', data.absent || 0);
    setTextById('todayLeave', data.onLeave || 0);
  });
}

function filterAttendance() {
  var dateInput = document.getElementById('filterDate');
  var siteSelect = document.getElementById('filterSite');
  var statusSelect = document.getElementById('filterStatus');

  AttendancePage.filters = {
    date: dateInput ? dateInput.value : '',
    siteId: siteSelect ? siteSelect.value : '',
    status: statusSelect ? statusSelect.value : ''
  };

  loadAttendance(1);
}

function exportAttendance() {
  var month = AttendancePage.filters.month || new Date().toISOString().substring(0, 7);
  window.open('/api/attendance/export?month=' + month, '_blank');
}

function setTextById(id, value) {
  var el = document.getElementById(id);
  if (el) el.textContent = value;
}
