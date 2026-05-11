'use strict';

// =================================================================
// Admin Controller — System Administration
// =================================================================

exports.install = function() {
  F.route('/admin', view_admin_dashboard, ['authorize', ADMIN_ROLE]);
  F.route('/admin/users', view_admin_users, ['authorize', ADMIN_ROLE]);
  F.route('/admin/settings', view_admin_settings, ['authorize', ADMIN_ROLE]);
  F.route('/admin/logs', view_admin_logs, ['authorize', ADMIN_ROLE]);

  // Admin API routes
  F.route('/api/admin/system-info', api_system_info, ['authorize', ADMIN_ROLE]);
  F.route('/api/admin/logs', api_logs, ['authorize', ADMIN_ROLE]);
  F.route('/api/admin/clear-cache', api_clear_cache, ['authorize', ADMIN_ROLE]);
  F.route('/api/admin/maintenance', api_toggle_maintenance, ['authorize', ADMIN_ROLE]);
  F.route('/api/admin/backup', api_trigger_backup, ['authorize', ADMIN_ROLE]);
  F.route('/api/admin/stats', api_system_stats, ['authorize', ADMIN_ROLE]);
};

function ADMIN_ROLE(req, res, next) {
  if (req.user.role !== CONSTANTS.ROLES.ADMIN) {
    return ERROR_RESPONSE(res, 'Admin access required', 403);
  }
  next();
}

function view_admin_dashboard() {
  var self = this;
  self.view('admin/dashboard', { title: 'Admin Panel', user: self.req.user, page: 'admin' });
}

function view_admin_users() {
  var self = this;
  self.view('admin/users', { title: 'User Management', user: self.req.user, page: 'admin' });
}

function view_admin_settings() {
  var self = this;
  self.view('admin/settings', { title: 'System Settings', user: self.req.user, page: 'admin' });
}

function view_admin_logs() {
  var self = this;
  self.view('admin/logs', { title: 'System Logs', user: self.req.user, page: 'admin' });
}

function api_system_info() {
  var self = this;
  var os = require('os');

  var info = {
    app: {
      name: CONF('name'),
      version: CONF('version'),
      uptime: process.uptime(),
      debug: CONF('debug')
    },
    server: {
      platform: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      cpus: os.cpus().length,
      totalMemory: (os.totalmem() / (1024 * 1024 * 1024)).toFixed(2) + ' GB',
      freeMemory: (os.freemem() / (1024 * 1024 * 1024)).toFixed(2) + ' GB',
      loadAverage: os.loadavg()
    },
    node: {
      version: process.version,
      memoryUsage: process.memoryUsage()
    },
    websocket: {
      connectedClients: typeof GET_CONNECTED_COUNT === 'function' ? GET_CONNECTED_COUNT() : 0
    }
  };

  SUCCESS_RESPONSE(self.res, info);
}

function api_logs() {
  var self = this;
  var fs = require('fs');
  var path = require('path');

  var lines = parseInt(self.query.lines) || 100;
  var level = self.query.level || 'all';

  var logFile = path.resolve('logs/app.log');

  if (!fs.existsSync(logFile)) {
    return SUCCESS_RESPONSE(self.res, { logs: [] });
  }

  var content = fs.readFileSync(logFile, 'utf-8');
  var logLines = content.split('\n').filter(function(line) { return line.trim(); });

  if (level !== 'all') {
    logLines = logLines.filter(function(line) {
      return line.toLowerCase().indexOf(level.toLowerCase()) !== -1;
    });
  }

  logLines = logLines.slice(-lines);

  SUCCESS_RESPONSE(self.res, { logs: logLines, total: logLines.length });
}

function api_clear_cache() {
  var self = this;
  F.cache.clear();
  F.logger.info('Cache cleared by admin: ' + self.req.user.email);
  SUCCESS_RESPONSE(self.res, null, 'Cache cleared successfully');
}

function api_toggle_maintenance() {
  var self = this;
  var body = self.body;

  CONSTANTS.MAINTENANCE_MODE = body.enabled || false;
  if (body.message) {
    CONSTANTS.MAINTENANCE_MESSAGE = body.message;
  }

  F.logger.info('Maintenance mode ' + (CONSTANTS.MAINTENANCE_MODE ? 'enabled' : 'disabled') + ' by admin: ' + self.req.user.email);
  SUCCESS_RESPONSE(self.res, { maintenance: CONSTANTS.MAINTENANCE_MODE }, 'Maintenance mode updated');
}

function api_trigger_backup() {
  var self = this;
  try {
    var backupScript = require('../scripts/backup');
    backupScript.run(function(err) {
      if (err) {
        return ERROR_RESPONSE(self.res, 'Backup failed: ' + err.message, 500);
      }
      SUCCESS_RESPONSE(self.res, null, 'Backup completed successfully');
    });
  } catch (err) {
    ERROR_RESPONSE(self.res, 'Backup failed: ' + err.message, 500);
  }
}

function api_system_stats() {
  var self = this;
  var db = NOSQL;

  var stats = {};

  db('users').count().where('status', 'active').callback(function(err, count) {
    stats.activeUsers = count || 0;

    db('guards').count().where('status', 'active').callback(function(err, count) {
      stats.activeGuards = count || 0;

      db('clients').count().callback(function(err, count) {
        stats.totalClients = count || 0;

        db('sites').count().callback(function(err, count) {
          stats.totalSites = count || 0;

          db('incidents').count().where('status', 'open').callback(function(err, count) {
            stats.openIncidents = count || 0;

            db('alerts').count().where('acknowledged', false).callback(function(err, count) {
              stats.activeAlerts = count || 0;

              stats.connectedClients = typeof GET_CONNECTED_COUNT === 'function' ? GET_CONNECTED_COUNT() : 0;
              stats.scheduler = typeof SCHEDULER_STATUS === 'function' ? SCHEDULER_STATUS() : {};

              SUCCESS_RESPONSE(self.res, stats);
            });
          });
        });
      });
    });
  });
}
