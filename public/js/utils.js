'use strict';

// =================================================================
// Security ERP — Utility Functions
// =================================================================

var Utils = {

  // --- Pagination helper ---
  renderPagination: function(containerId, currentPage, totalPages, onPageChange) {
    var container = document.getElementById(containerId);
    if (!container) return;
    if (totalPages <= 1) { container.innerHTML = ''; return; }

    var html = '';
    html += '<button ' + (currentPage <= 1 ? 'disabled' : '') + ' onclick="' + onPageChange + '(' + (currentPage - 1) + ')">&laquo;</button>';

    var start = Math.max(1, currentPage - 2);
    var end = Math.min(totalPages, currentPage + 2);

    if (start > 1) {
      html += '<button onclick="' + onPageChange + '(1)">1</button>';
      if (start > 2) html += '<button disabled>...</button>';
    }

    for (var i = start; i <= end; i++) {
      html += '<button class="' + (i === currentPage ? 'active' : '') + '" onclick="' + onPageChange + '(' + i + ')">' + i + '</button>';
    }

    if (end < totalPages) {
      if (end < totalPages - 1) html += '<button disabled>...</button>';
      html += '<button onclick="' + onPageChange + '(' + totalPages + ')">' + totalPages + '</button>';
    }

    html += '<button ' + (currentPage >= totalPages ? 'disabled' : '') + ' onclick="' + onPageChange + '(' + (currentPage + 1) + ')">&raquo;</button>';

    container.innerHTML = html;
  },

  // --- Loading state ---
  showLoading: function(elementId) {
    var el = document.getElementById(elementId);
    if (el) el.innerHTML = '<div class="loading-overlay"><div class="spinner spinner-lg"></div><span>Loading...</span></div>';
  },

  hideLoading: function(elementId) {
    var el = document.getElementById(elementId);
    if (el) { var loader = el.querySelector('.loading-overlay'); if (loader) loader.remove(); }
  },

  // --- Empty state ---
  renderEmptyState: function(elementId, icon, title, message, actionLabel, actionUrl) {
    var el = document.getElementById(elementId);
    if (!el) return;
    var html = '<div class="empty-state">';
    html += '<div class="empty-icon">' + (icon || '&#9744;') + '</div>';
    html += '<h3>' + (title || 'No data found') + '</h3>';
    if (message) html += '<p>' + message + '</p>';
    if (actionLabel && actionUrl) html += '<a href="' + actionUrl + '" class="btn btn-primary">' + actionLabel + '</a>';
    html += '</div>';
    el.innerHTML = html;
  },

  // --- Format status badge ---
  statusBadge: function(status) {
    if (!status) return '<span class="badge">—</span>';
    return '<span class="badge badge-' + status + '">' + status.replace(/_/g, ' ') + '</span>';
  },

  // --- Severity badge ---
  severityBadge: function(severity) {
    if (!severity) return '';
    return '<span class="badge badge-' + severity + '">' + severity.toUpperCase() + '</span>';
  },

  // --- Format date ---
  formatDate: function(dateStr) {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) { return dateStr; }
  },

  // --- Format datetime ---
  formatDateTime: function(dateStr) {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return dateStr; }
  },

  // --- Format time ---
  formatTime: function(dateStr) {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return dateStr; }
  },

  // --- Format currency ---
  formatCurrency: function(amount) {
    if (amount === null || amount === undefined || isNaN(amount)) return '—';
    return 'Rs. ' + Number(amount).toLocaleString('en-IN');
  },

  // --- Truncate text ---
  truncate: function(text, maxLength) {
    if (!text) return '';
    maxLength = maxLength || 50;
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
  },

  // --- Debounce ---
  debounce: function(func, delay) {
    var timer;
    return function() {
      var args = arguments;
      var context = this;
      clearTimeout(timer);
      timer = setTimeout(function() { func.apply(context, args); }, delay || 300);
    };
  },

  // --- Get initials ---
  getInitials: function(name) {
    if (!name) return '?';
    return name.split(' ').map(function(n) { return n[0]; }).join('').toUpperCase().substring(0, 2);
  },

  // --- Random color from string ---
  stringToColor: function(str) {
    if (!str) return '#3498db';
    var colors = ['#e94560', '#3498db', '#27ae60', '#f39c12', '#9b59b6', '#1abc9c', '#e67e22', '#2c3e50'];
    var hash = 0;
    for (var i = 0; i < str.length; i++) { hash = str.charCodeAt(i) + ((hash << 5) - hash); }
    return colors[Math.abs(hash) % colors.length];
  },

  // --- Validate email ---
  isValidEmail: function(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  },

  // --- Validate phone ---
  isValidPhone: function(phone) {
    return /^[+]?[0-9\s\-()]{10,15}$/.test(phone);
  },

  // --- Copy to clipboard ---
  copyToClipboard: function(text) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    App.showToast('Copied to clipboard', 'success', 2000);
  },

  // --- Export table to CSV ---
  exportTableToCSV: function(tableId, filename) {
    var table = document.getElementById(tableId);
    if (!table) return;
    var csv = [];
    var rows = table.querySelectorAll('tr');

    rows.forEach(function(row) {
      var cols = row.querySelectorAll('td, th');
      var rowData = [];
      cols.forEach(function(col) {
        var text = col.innerText.replace(/,/g, '').replace(/\n/g, ' ').trim();
        rowData.push('"' + text + '"');
      });
      csv.push(rowData.join(','));
    });

    var blob = new Blob([csv.join('\n')], { type: 'text/csv' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (filename || 'export') + '_' + new Date().toISOString().split('T')[0] + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  },

  // --- Relative time ---
  timeAgo: function(dateStr) {
    if (!dateStr) return '—';
    var now = Date.now();
    var then = new Date(dateStr).getTime();
    var diff = Math.floor((now - then) / 1000);

    if (diff < 60) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
    if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
    return Utils.formatDate(dateStr);
  },

  // --- Battery icon ---
  batteryIcon: function(level) {
    if (level === null || level === undefined) return '&#128267;';
    if (level > 60) return '&#128267;';
    if (level > 20) return '&#9888;';
    return '&#128308;';
  }
};
