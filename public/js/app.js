'use strict';

// =================================================================
// Security ERP — Core Application JavaScript
// =================================================================

var App = {
  token: null,
  user: null,
  baseUrl: '/api',

  // --- Initialize App ---
  init: function() {
    this.token = localStorage.getItem('auth_token');
    this.user = this.getStoredUser();
    this.setupAxiosDefaults();
    this.setupNavigation();
    this.setupSidebar();
    this.checkAuth();
    this.initWebSocket();
  },

  // --- Get stored user ---
  getStoredUser: function() {
    try {
      var userData = localStorage.getItem('auth_user');
      return userData ? JSON.parse(userData) : null;
    } catch (e) {
      return null;
    }
  },

  // --- Setup API defaults ---
  setupAxiosDefaults: function() {
    // Simple AJAX helper
    this.ajax = function(method, url, data, callback) {
      var xhr = new XMLHttpRequest();
      var fullUrl = App.baseUrl + url;

      xhr.open(method, fullUrl, true);
      xhr.setRequestHeader('Content-Type', 'application/json');

      if (App.token) {
        xhr.setRequestHeader('Authorization', 'Bearer ' + App.token);
      }

      xhr.onreadystatechange = function() {
        if (xhr.readyState !== 4) return;
        var response;
        try { response = JSON.parse(xhr.responseText); } catch (e) { response = null; }

        if (xhr.status === 401) {
          App.handleUnauthorized();
          return;
        }

        if (callback) callback(response, xhr.status);
      };

      xhr.send(data ? JSON.stringify(data) : null);
    };
  },

  // --- API Methods ---
  get: function(url, callback) { this.ajax('GET', url, null, callback); },
  post: function(url, data, callback) { this.ajax('POST', url, data, callback); },
  put: function(url, data, callback) { this.ajax('PUT', url, data, callback); },
  del: function(url, callback) { this.ajax('DELETE', url, null, callback); },

  // --- Handle unauthorized ---
  handleUnauthorized: function() {
    this.token = null;
    this.user = null;
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('auth_refresh');
    window.location.href = '/login';
  },

  // --- Check authentication ---
  checkAuth: function() {
    var isLoginPage = window.location.pathname === '/login';
    if (!this.token && !isLoginPage) {
      window.location.href = '/login';
      return false;
    }
    if (this.token && isLoginPage) {
      window.location.href = '/dashboard';
      return false;
    }
    return true;
  },

  // --- Setup active navigation ---
  setupNavigation: function() {
    var currentPath = window.location.pathname;
    var navItems = document.querySelectorAll('.nav-item');

    navItems.forEach(function(item) {
      var href = item.getAttribute('href');
      if (href && (currentPath === href || currentPath.startsWith(href + '/'))) {
        item.classList.add('active');
      }
    });
  },

  // --- Setup sidebar ---
  setupSidebar: function() {
    var menuToggle = document.querySelector('.menu-toggle');
    var sidebar = document.getElementById('sidebar');

    if (menuToggle && sidebar) {
      menuToggle.addEventListener('click', function() {
        sidebar.classList.toggle('open');
      });

      document.addEventListener('click', function(e) {
        if (window.innerWidth <= 768 && sidebar.classList.contains('open')) {
          if (!sidebar.contains(e.target) && e.target !== menuToggle) {
            sidebar.classList.remove('open');
          }
        }
      });
    }
  },

  // --- Initialize WebSocket ---
  initWebSocket: function() {
    if (!this.token) return;

    var protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    var wsUrl = protocol + '//' + window.location.host;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = function() {
        console.log('[WS] Connected');
        if (App.ws.readyState === WebSocket.OPEN) {
          App.ws.send(JSON.stringify({ type: 'auth', token: App.token }));
        }
      };

      this.ws.onmessage = function(event) {
        try {
          var data = JSON.parse(event.data);
          App.handleWSMessage(data);
        } catch (e) { }
      };

      this.ws.onclose = function() {
        console.log('[WS] Disconnected');
        setTimeout(function() { App.initWebSocket(); }, 5000);
      };

      this.ws.onerror = function(err) {
        console.log('[WS] Error');
      };
    } catch (e) {
      console.log('[WS] WebSocket not available');
    }
  },

  // --- Handle WebSocket messages ---
  handleWSMessage: function(data) {
    switch (data.type) {
      case 'auth_success':
        console.log('[WS] Authenticated as ' + data.role);
        break;
      case 'guard_location':
        if (typeof handleGuardLocation === 'function') handleGuardLocation(data);
        break;
      case 'sos_alert':
        App.showToast('SOS Alert: ' + data.message, 'error');
        if (typeof handleSOSAlert === 'function') handleSOSAlert(data);
        break;
      case 'alert_acknowledged':
      case 'patrol_started':
      case 'patrol_completed':
      case 'checkpoint_scanned':
      case 'attendance_checkin':
      case 'attendance_checkout':
      case 'visitor_checkin':
      case 'critical_incident':
      case 'broadcast':
        if (data.type === 'broadcast') {
          App.showToast(data.message, 'info');
        }
        if (typeof handleRealtimeEvent === 'function') handleRealtimeEvent(data);
        break;
      case 'notification':
        App.showToast(data.notification.title || data.notification.message, 'info');
        break;
    }
  },

  // --- Send WebSocket message ---
  wsSend: function(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  },

  // --- Toast notifications ---
  showToast: function(message, type, duration) {
    type = type || 'info';
    duration = duration || 4000;

    var container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    var toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML = '<span>' + message + '</span>';

    container.appendChild(toast);

    setTimeout(function() {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(function() { toast.remove(); }, 300);
    }, duration);
  },

  // --- Format helpers ---
  formatDate: function(dateStr) {
    if (!dateStr) return '—';
    var d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  },

  formatDateTime: function(dateStr) {
    if (!dateStr) return '—';
    var d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  },

  formatTime: function(dateStr) {
    if (!dateStr) return '—';
    var d = new Date(dateStr);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  },

  formatCurrency: function(amount) {
    if (amount === null || amount === undefined) return '—';
    return 'Rs. ' + Number(amount).toLocaleString('en-IN');
  },

  formatStatusBadge: function(status) {
    if (!status) return '';
    return '<span class="badge badge-' + status + '">' + status.replace(/_/g, ' ') + '</span>';
  },

  // --- Confirm dialog ---
  confirm: function(message, callback) {
    if (window.confirm(message)) {
      callback();
    }
  },

  // --- Debounce ---
  debounce: function(func, wait) {
    var timeout;
    return function() {
      var context = this, args = arguments;
      clearTimeout(timeout);
      timeout = setTimeout(function() { func.apply(context, args); }, wait);
    };
  },

  // --- Parse query string ---
  getQueryParams: function() {
    var params = {};
    var search = window.location.search.substring(1);
    if (!search) return params;
    search.split('&').forEach(function(pair) {
      var parts = pair.split('=');
      params[decodeURIComponent(parts[0])] = decodeURIComponent(parts[1] || '');
    });
    return params;
  }
};

// --- Sidebar toggle (global) ---
function toggleSidebar() {
  var sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.toggle('open');
}

// --- Init on DOM ready ---
document.addEventListener('DOMContentLoaded', function() {
  App.init();
});
