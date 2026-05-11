'use strict';

// =================================================================
// Database Backup Script
// =================================================================

const fs = require('fs');
const path = require('path');

var dbPath = path.resolve('db/');
var backupPath = path.resolve('backups/');

function run(callback) {
  console.log('=== Security ERP — Database Backup ===\n');

  if (!fs.existsSync(dbPath)) {
    console.log('No database directory found.');
    if (callback) callback(new Error('No database'));
    return;
  }

  // Ensure backup directory exists
  if (!fs.existsSync(backupPath)) {
    fs.mkdirSync(backupPath, { recursive: true });
  }

  var timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
  var backupDir = path.join(backupPath, 'backup_' + timestamp);

  try {
    fs.mkdirSync(backupDir, { recursive: true });

    var files = fs.readdirSync(dbPath);
    var copied = 0;

    files.forEach(function(file) {
      var srcPath = path.join(dbPath, file);
      var destPath = path.join(backupDir, file);

      if (fs.statSync(srcPath).isFile()) {
        fs.copyFileSync(srcPath, destPath);
        copied++;
        console.log('  Backed up: ' + file);
      }
    });

    // Also backup configs
    var configFiles = ['config', 'config-debug', 'config-release', 'config-test'];
    configFiles.forEach(function(file) {
      var srcPath = path.resolve(file);
      if (fs.existsSync(srcPath)) {
        fs.copyFileSync(srcPath, path.join(backupDir, file + '.bak'));
        copied++;
        console.log('  Backed up: ' + file);
      }
    });

    console.log('\nBackup complete: ' + copied + ' files -> ' + backupDir);

    // Clean old backups (keep last 10)
    var backups = fs.readdirSync(backupPath).sort();
    if (backups.length > 10) {
      var toDelete = backups.slice(0, backups.length - 10);
      toDelete.forEach(function(old) {
        var oldPath = path.join(backupPath, old);
        fs.rmSync(oldPath, { recursive: true, force: true });
        console.log('  Cleaned old backup: ' + old);
      });
    }

    if (callback) callback(null);
  } catch (e) {
    console.error('Backup failed: ' + e.message);
    if (callback) callback(e);
  }
}

if (require.main === module) {
  run();
}

module.exports = { run: run };
