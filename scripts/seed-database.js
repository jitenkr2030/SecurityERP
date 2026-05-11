'use strict';

// =================================================================
// Database Seeder — Populate initial data
// =================================================================

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

var dbPath = path.resolve('db/');
if (!fs.existsSync(dbPath)) fs.mkdirSync(dbPath, { recursive: true });

function hashPassword(password) {
  return bcrypt.hashSync(password, bcrypt.genSaltSync(12));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

function saveData(collection, data) {
  var filePath = path.join(dbPath, collection + '.nosql');
  var lines = data.map(function(item) { return JSON.stringify(item); }).join('\n');
  fs.writeFileSync(filePath, lines + '\n');
  console.log('  [' + collection + '] ' + data.length + ' records written');
}

console.log('=== Security ERP — Database Seeder ===\n');

// --- Users ---
var users = [
  {
    id: generateId(),
    name: 'System Administrator',
    email: 'admin@securityerp.com',
    password: hashPassword('Admin@123'),
    role: 'admin',
    phone: '+91-9999999999',
    status: 'active',
    isFirstLogin: true,
    failedLoginAttempts: 0,
    preferences: { language: 'en', timezone: 'Asia/Kolkata' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: generateId(),
    name: 'Operations Manager',
    email: 'manager@securityerp.com',
    password: hashPassword('Manager@123'),
    role: 'manager',
    phone: '+91-8888888888',
    status: 'active',
    isFirstLogin: true,
    failedLoginAttempts: 0,
    preferences: { language: 'en', timezone: 'Asia/Kolkata' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  },
  {
    id: generateId(),
    name: 'Control Room Operator',
    email: 'controlroom@securityerp.com',
    password: hashPassword('Control@123'),
    role: 'controlroom',
    phone: '+91-7777777777',
    status: 'active',
    isFirstLogin: true,
    failedLoginAttempts: 0,
    preferences: { language: 'en', timezone: 'Asia/Kolkata' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// --- Sample Client ---
var clientId = generateId();
var clients = [
  {
    id: clientId,
    clientCode: 'CLI-001',
    name: 'Metro Mall Holdings',
    contactPerson: 'Rajesh Kumar',
    phone: '+91-11-22334455',
    email: 'rajesh@metromall.com',
    address: '45 MG Road, New Delhi',
    city: 'New Delhi',
    state: 'Delhi',
    gstNumber: '07AABCM1234A1Z5',
    billingCycle: 'monthly',
    paymentTerms: 'net_30',
    ratePerGuard: 600,
    gstRate: 18,
    status: 'active',
    sites: [],
    totalBilled: 0,
    totalPaid: 0,
    outstandingAmount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// --- Sample Site ---
var siteId = generateId();
var sites = [
  {
    id: siteId,
    siteCode: 'SITE-001',
    name: 'Metro Mall — Connaught Place',
    clientId: clientId,
    clientName: 'Metro Mall Holdings',
    address: 'Block A, Connaught Place',
    city: 'New Delhi',
    state: 'Delhi',
    latitude: 28.6315,
    longitude: 77.2167,
    geofenceRadius: 300,
    siteType: 'retail',
    contactPerson: 'Amit Sharma',
    contactPhone: '+91-9988776655',
    requiredGuards: 6,
    checkpoints: [
      { id: generateId(), name: 'Main Entrance', order: 1, latitude: 28.6315, longitude: 77.2167, scanType: 'qr', isActive: true },
      { id: generateId(), name: 'Parking Area', order: 2, latitude: 28.6312, longitude: 77.2170, scanType: 'qr', isActive: true },
      { id: generateId(), name: 'Emergency Exit', order: 3, latitude: 28.6318, longitude: 77.2164, scanType: 'qr', isActive: true },
      { id: generateId(), name: 'Food Court', order: 4, latitude: 28.6316, longitude: 77.2172, scanType: 'qr', isActive: true }
    ],
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
];

// --- Sample Guards ---
var guards = [];
var guardNames = [
  { first: 'Ramesh', last: 'Singh' }, { first: 'Sunil', last: 'Kumar' },
  { first: 'Vikram', last: 'Yadav' }, { first: 'Ajay', last: 'Sharma' },
  { first: 'Deepak', last: 'Verma' }, { first: 'Priya', last: 'Devi' }
];

guardNames.forEach(function(name, i) {
  guards.push({
    id: generateId(),
    employeeId: 'GRD-' + String(i + 1).padStart(4, '0'),
    firstName: name.first,
    lastName: name.last,
    phone: '+91-98765' + String(43210 + i),
    dateOfJoining: '2023-0' + (i + 1) + '-15',
    designation: i < 2 ? 'Senior Guard' : 'Security Guard',
    experience: i + 1,
    city: 'New Delhi',
    basicSalary: i < 2 ? 18000 : 15000,
    hra: i < 2 ? 7200 : 6000,
    da: 0,
    conveyance: 1600,
    medical: 1250,
    status: 'active',
    assignedSiteId: i < 4 ? siteId : null,
    assignedSiteName: i < 4 ? 'Metro Mall — Connaught Place' : null,
    documents: [],
    skills: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
});

// --- Save all data ---
console.log('Seeding database...\n');
saveData('users', users);
saveData('clients', clients);
saveData('sites', sites);
saveData('guards', guards);

console.log('\n=== Seeding Complete ===');
console.log('Default login: admin@securityerp.com / Admin@123');
console.log('Manager login: manager@securityerp.com / Manager@123');
console.log('Control Room:  controlroom@securityerp.com / Control@123');

module.exports = { run: function(cb) { if (cb) cb(); } };
