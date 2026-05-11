'use strict';

// =================================================================
// Authorization — Role-Based Permission System
// =================================================================

const PERMISSIONS = {
  admin: {
    guards: { create: true, read: true, update: true, delete: true, export: true },
    clients: { create: true, read: true, update: true, delete: true, export: true },
    sites: { create: true, read: true, update: true, delete: true },
    attendance: { create: true, read: true, update: true, delete: true, approve: true, export: true },
    patrol: { create: true, read: true, update: true, delete: true, approve: true },
    incidents: { create: true, read: true, update: true, delete: true, escalate: true, close: true },
    visitors: { create: true, read: true, update: true, delete: true },
    shifts: { create: true, read: true, update: true, delete: true, assign: true },
    payroll: { create: true, read: true, update: true, delete: true, approve: true, disburse: true },
    billing: { create: true, read: true, update: true, delete: true, approve: true, send: true },
    users: { create: true, read: true, update: true, delete: true, reset_password: true },
    reports: { read: true, export: true, schedule: true },
    settings: { read: true, update: true },
    dashboard: { read: true },
    controlroom: { read: true, command: true },
    alerts: { read: true, acknowledge: true, resolve: true }
  },

  manager: {
    guards: { create: true, read: true, update: true, delete: false, export: true },
    clients: { create: true, read: true, update: true, delete: false, export: true },
    sites: { create: true, read: true, update: true, delete: false },
    attendance: { create: true, read: true, update: true, delete: false, approve: true, export: true },
    patrol: { create: true, read: true, update: true, delete: false, approve: true },
    incidents: { create: true, read: true, update: true, delete: false, escalate: true, close: true },
    visitors: { create: true, read: true, update: true, delete: false },
    shifts: { create: true, read: true, update: true, delete: true, assign: true },
    payroll: { create: true, read: true, update: true, delete: false, approve: false, disburse: false },
    billing: { create: true, read: true, update: true, delete: false, approve: false, send: true },
    users: { create: false, read: true, update: false, delete: false, reset_password: false },
    reports: { read: true, export: true, schedule: false },
    settings: { read: true, update: false },
    dashboard: { read: true },
    controlroom: { read: true, command: false },
    alerts: { read: true, acknowledge: true, resolve: true }
  },

  supervisor: {
    guards: { create: false, read: true, update: true, delete: false, export: false },
    clients: { create: false, read: true, update: false, delete: false, export: false },
    sites: { create: false, read: true, update: false, delete: false },
    attendance: { create: true, read: true, update: true, delete: false, approve: false, export: false },
    patrol: { create: true, read: true, update: true, delete: false, approve: false },
    incidents: { create: true, read: true, update: true, delete: false, escalate: true, close: false },
    visitors: { create: true, read: true, update: true, delete: false },
    shifts: { create: false, read: true, update: false, delete: false, assign: false },
    payroll: { create: false, read: false, update: false, delete: false, approve: false, disburse: false },
    billing: { create: false, read: false, update: false, delete: false, approve: false, send: false },
    users: { create: false, read: false, update: false, delete: false, reset_password: false },
    reports: { read: true, export: false, schedule: false },
    settings: { read: false, update: false },
    dashboard: { read: true },
    controlroom: { read: true, command: false },
    alerts: { read: true, acknowledge: true, resolve: false }
  },

  guard: {
    guards: { create: false, read: true, update: false, delete: false, export: false },
    clients: { create: false, read: false, update: false, delete: false, export: false },
    sites: { create: false, read: true, update: false, delete: false },
    attendance: { create: true, read: true, update: false, delete: false, approve: false, export: false },
    patrol: { create: true, read: true, update: true, delete: false, approve: false },
    incidents: { create: true, read: true, update: false, delete: false, escalate: false, close: false },
    visitors: { create: true, read: true, update: false, delete: false },
    shifts: { create: false, read: true, update: false, delete: false, assign: false },
    payroll: { create: false, read: true, update: false, delete: false, approve: false, disburse: false },
    billing: { create: false, read: false, update: false, delete: false, approve: false, send: false },
    users: { create: false, read: false, update: false, delete: false, reset_password: false },
    reports: { read: false, export: false, schedule: false },
    settings: { read: true, update: false },
    dashboard: { read: true },
    controlroom: { read: false, command: false },
    alerts: { read: true, acknowledge: false, resolve: false }
  },

  client: {
    guards: { create: false, read: true, update: false, delete: false, export: false },
    clients: { create: false, read: true, update: false, delete: false, export: false },
    sites: { create: false, read: true, update: false, delete: false },
    attendance: { create: false, read: true, update: false, delete: false, approve: false, export: true },
    patrol: { create: false, read: true, update: false, delete: false, approve: false },
    incidents: { create: false, read: true, update: false, delete: false, escalate: false, close: false },
    visitors: { create: false, read: true, update: false, delete: false },
    shifts: { create: false, read: true, update: false, delete: false, assign: false },
    payroll: { create: false, read: false, update: false, delete: false, approve: false, disburse: false },
    billing: { create: false, read: true, update: false, delete: false, approve: false, send: false },
    users: { create: false, read: false, update: false, delete: false, reset_password: false },
    reports: { read: true, export: true, schedule: false },
    settings: { read: false, update: false },
    dashboard: { read: true },
    controlroom: { read: false, command: false },
    alerts: { read: false, acknowledge: false, resolve: false }
  },

  controlroom: {
    guards: { create: false, read: true, update: false, delete: false, export: false },
    clients: { create: false, read: true, update: false, delete: false, export: false },
    sites: { create: false, read: true, update: false, delete: false },
    attendance: { create: false, read: true, update: false, delete: false, approve: false, export: false },
    patrol: { create: false, read: true, update: true, delete: false, approve: false },
    incidents: { create: true, read: true, update: true, delete: false, escalate: true, close: false },
    visitors: { create: false, read: true, update: false, delete: false },
    shifts: { create: false, read: true, update: false, delete: false, assign: false },
    payroll: { create: false, read: false, update: false, delete: false, approve: false, disburse: false },
    billing: { create: false, read: false, update: false, delete: false, approve: false, send: false },
    users: { create: false, read: false, update: false, delete: false, reset_password: false },
    reports: { read: true, export: false, schedule: false },
    settings: { read: false, update: false },
    dashboard: { read: true },
    controlroom: { read: true, command: true },
    alerts: { read: true, acknowledge: true, resolve: true }
  }
};

// --- Check Permission ---
CHECK_PERMISSION = function(role, resource, action) {
  if (!PERMISSIONS[role]) return false;
  if (!PERMISSIONS[role][resource]) return false;
  return PERMISSIONS[role][resource][action] === true;
};

// --- Permission Middleware ---
REQUIRE_PERMISSION = function(resource, action) {
  return function(req, res, next) {
    if (!req.user) {
      return ERROR_RESPONSE(res, 'Authentication required', 401);
    }

    const role = req.user.role;
    if (!CHECK_PERMISSION(role, resource, action)) {
      return ERROR_RESPONSE(res, 'You do not have permission to perform this action', 403);
    }

    next();
  };
};

// --- Get all permissions for a role ---
GET_ROLE_PERMISSIONS = function(role) {
  return PERMISSIONS[role] || {};
};
