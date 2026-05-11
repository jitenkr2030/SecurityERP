'use strict';

// =================================================================
// Database Migration Script
// =================================================================

const fs = require('fs');
const path = require('path');

var dbPath = path.resolve('db/');

function readCollection(name) {
  var filePath = path.join(dbPath, name + '.nosql');
  if (!fs.existsSync(filePath)) return [];
  var content = fs.readFileSync(filePath, 'utf-8');
  return content.split('\n').filter(function(line) { return line.trim(); }).map(function(line) {
    try { return JSON.parse(line); } catch (e) { return null; }
  }).filter(function(item) { return item !== null; });
}

function writeCollection(name, data) {
  var filePath = path.join(dbPath, name + '.nosql');
  var lines = data.map(function(item) { return JSON.stringify(item); }).join('\n');
  fs.writeFileSync(filePath, lines + '\n');
}

console.log('=== Security ERP — Database Migration ===\n');

// --- Migration: Add missing fields to existing records ---
var migrations = [
  {
    name: 'add_preferences_to_users',
    run: function() {
      var users = readCollection('users');
      var changed = false;
      users.forEach(function(user) {
        if (!user.preferences) {
          user.preferences = { language: 'en', timezone: 'Asia/Kolkata', notifications: true, emailAlerts: true };
          changed = true;
        }
        if (user.failedLoginAttempts === undefined) {
          user.failedLoginAttempts = 0;
          changed = true;
        }
      });
      if (changed) {
        writeCollection('users', users);
        console.log('  [users] Added preferences and failedLoginAttempts fields');
      }
    }
  },
  {
    name: 'add_documents_array_to_guards',
    run: function() {
      var guards = readCollection('guards');
      var changed = false;
      guards.forEach(function(guard) {
        if (!guard.documents) { guard.documents = []; changed = true; }
        if (!guard.skills) { guard.skills = []; changed = true; }
        if (!guard.certifications) { guard.certifications = []; changed = true; }
        if (guard.basicSalary === undefined) { guard.basicSalary = 0; changed = true; }
      });
      if (changed) {
        writeCollection('guards', guards);
        console.log('  [guards] Added documents, skills, certifications, basicSalary fields');
      }
    }
  },
  {
    name: 'add_checkpoints_to_sites',
    run: function() {
      var sites = readCollection('sites');
      var changed = false;
      sites.forEach(function(site) {
        if (!site.checkpoints) { site.checkpoints = []; changed = true; }
        if (!site.amenities) { site.amenities = []; changed = true; }
        if (site.geofenceRadius === undefined) { site.geofenceRadius = 500; changed = true; }
      });
      if (changed) {
        writeCollection('sites', sites);
        console.log('  [sites] Added checkpoints, amenities, geofenceRadius fields');
      }
    }
  }
];

migrations.forEach(function(migration) {
  console.log('Running: ' + migration.name);
  try {
    migration.run();
  } catch (e) {
    console.error('  ERROR: ' + e.message);
  }
});

console.log('\n=== Migration Complete ===');
