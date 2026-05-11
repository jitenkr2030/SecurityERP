'use strict';

// =================================================================
// Startup — Application Initialization
// =================================================================

const fs = require('fs');
const path = require('path');

F.on('ready', function() {
  F.logger.info('=================================');
  F.logger.info(' Security ERP v' + CONF('version'));
  F.logger.info(' Mode: ' + (CONF('debug') ? 'DEVELOPMENT' : 'PRODUCTION'));
  F.logger.info(' Port: ' + CONF('port'));
  F.logger.info('=================================');

  // Ensure database directory exists
  ensureDirectory(CONF('db-path'));

  // Ensure upload directories exist
  ensureDirectory(CONF('upload-path'));
  ensureDirectory(CONF('upload-guards'));
  ensureDirectory(CONF('upload-incidents'));
  ensureDirectory(CONF('upload-visitors'));
  ensureDirectory(CONF('upload-temp'));

  // Ensure fonts directory exists
  ensureDirectory('public/fonts');

  // Initialize WebSocket
  if (typeof WEBSOCKET_INIT === 'function') {
    WEBSOCKET_INIT();
    F.logger.info('WebSocket layer initialized');
  }

  // Initialize Scheduler
  if (typeof SCHEDULER_INIT === 'function') {
    SCHEDULER_INIT();
  }

  // Initialize plugins
  initializePlugins();

  // Seed roles if not present
  seedDefaults();

  F.logger.info('Application startup complete');
  F.logger.info('Listening on ' + CONF('ip') + ':' + CONF('port'));
});

function ensureDirectory(dirPath) {
  const fullPath = path.resolve(dirPath);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
    F.logger.info('Created directory: ' + fullPath);
  }
}

function initializePlugins() {
  const pluginsDir = path.resolve('plugins');
  if (!fs.existsSync(pluginsDir)) return;

  const plugins = fs.readdirSync(pluginsDir);
  plugins.forEach(function(pluginName) {
    const pluginPath = path.join(pluginsDir, pluginName, 'index.js');
    if (fs.existsSync(pluginPath)) {
      try {
        require(pluginPath);
        F.logger.info('Plugin loaded: ' + pluginName);
      } catch (err) {
        F.logger.error('Plugin failed to load: ' + pluginName + ' — ' + err.message);
      }
    }
  });
}

function seedDefaults() {
  const db = NOSQL('users');

  db.find().where('email', 'admin@securityerp.com').callback(function(err, users) {
    if (err || (users && users.length > 0)) return;

    const adminUser = {
      id: UID(),
      name: 'System Administrator',
      email: 'admin@securityerp.com',
      password: HASH_PASSWORD('Admin@123'),
      role: 'admin',
      phone: '+91-9999999999',
      status: 'active',
      isFirstLogin: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const managerUser = {
      id: UID(),
      name: 'Default Manager',
      email: 'manager@securityerp.com',
      password: HASH_PASSWORD('Manager@123'),
      role: 'manager',
      phone: '+91-8888888888',
      status: 'active',
      isFirstLogin: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.insert(adminUser);
    db.insert(managerUser);
    F.logger.info('Default users seeded: admin@securityerp.com, manager@securityerp.com');
  });
}
