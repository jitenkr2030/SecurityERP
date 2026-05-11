'use strict';

// =================================================================
// Default Controller — Page Routes
// =================================================================

exports.install = function() {

  // --- Public Pages ---
  F.route('/', view_index);
  F.route('/login', view_login);
  F.route('/dashboard', view_dashboard, ['authorize']);
  F.route('/controlroom', view_controlroom, ['authorize']);

  // --- Guard Pages ---
  F.route('/guards', view_guards_index, ['authorize']);
  F.route('/guards/new', view_guards_form, ['authorize']);
  F.route('/guards/{id}', view_guards_detail, ['authorize']);
  F.route('/guards/{id}/edit', view_guards_form, ['authorize']);

  // --- Client Pages ---
  F.route('/clients', view_clients_index, ['authorize']);
  F.route('/clients/new', view_clients_form, ['authorize']);
  F.route('/clients/{id}', view_clients_detail, ['authorize']);
  F.route('/clients/{id}/edit', view_clients_form, ['authorize']);

  // --- Site Pages ---
  F.route('/sites', view_sites_index, ['authorize']);
  F.route('/sites/new', view_sites_form, ['authorize']);
  F.route('/sites/{id}', view_sites_detail, ['authorize']);
  F.route('/sites/{id}/edit', view_sites_form, ['authorize']);

  // --- Attendance Pages ---
  F.route('/attendance', view_attendance_index, ['authorize']);
  F.route('/attendance/report', view_attendance_report, ['authorize']);
  F.route('/attendance/realtime', view_attendance_realtime, ['authorize']);

  // --- Patrol Pages ---
  F.route('/patrol', view_patrol_index, ['authorize']);
  F.route('/patrol/checkpoints', view_patrol_checkpoints, ['authorize']);
  F.route('/patrol/report', view_patrol_report, ['authorize']);

  // --- Incident Pages ---
  F.route('/incidents', view_incidents_index, ['authorize']);
  F.route('/incidents/new', view_incidents_form, ['authorize']);
  F.route('/incidents/{id}', view_incidents_detail, ['authorize']);

  // --- Visitor Pages ---
  F.route('/visitors', view_visitors_index, ['authorize']);
  F.route('/visitors/new', view_visitors_entry, ['authorize']);
  F.route('/visitors/report', view_visitors_report, ['authorize']);

  // --- Shift Pages ---
  F.route('/shifts', view_shifts_index, ['authorize']);
  F.route('/shifts/scheduler', view_shifts_scheduler, ['authorize']);

  // --- Payroll Pages ---
  F.route('/payroll', view_payroll_index, ['authorize']);
  F.route('/payroll/generate', view_payroll_generate, ['authorize']);
  F.route('/payroll/report', view_payroll_report, ['authorize']);

  // --- Billing Pages ---
  F.route('/billing', view_billing_index, ['authorize']);
  F.route('/billing/invoice', view_billing_invoice, ['authorize']);
  F.route('/billing/report', view_billing_report, ['authorize']);

  // --- Reports ---
  F.route('/reports', view_reports_index, ['authorize']);
  F.route('/reports/attendance', view_reports_attendance, ['authorize']);
  F.route('/reports/patrol', view_reports_patrol, ['authorize']);
  F.route('/reports/financial', view_reports_financial, ['authorize']);

  // --- Settings ---
  F.route('/settings', view_settings_index, ['authorize']);
  F.route('/settings/profile', view_settings_profile, ['authorize']);
  F.route('/settings/organization', view_settings_organization, ['authorize']);
};

// --- Page Handlers ---

function view_index() {
  var self = this;
  if (self.req.cookie && self.req.cookie(CONF('default-session-cookie'))) {
    self.redirect('/dashboard');
  } else {
    self.redirect('/login');
  }
}

function view_login() {
  var self = this;
  self.view('login', { title: 'Login', layout: '' });
}

function view_dashboard() {
  var self = this;
  self.view('dashboard', {
    title: 'Dashboard',
    user: self.req.user,
    page: 'dashboard'
  });
}

function view_controlroom() {
  var self = this;
  self.view('controlroom', {
    title: 'Control Room',
    user: self.req.user,
    page: 'controlroom',
    mapKey: CONF('map-api-key') || ''
  });
}

function view_guards_index() {
  var self = this;
  self.view('guards/index', { title: 'Guards', user: self.req.user, page: 'guards' });
}

function view_guards_form() {
  var self = this;
  self.view('guards/form', { title: 'Guard Form', user: self.req.user, page: 'guards', id: self.req.params.id || null });
}

function view_guards_detail() {
  var self = this;
  self.view('guards/detail', { title: 'Guard Detail', user: self.req.user, page: 'guards', id: self.req.params.id });
}

function view_clients_index() {
  var self = this;
  self.view('clients/index', { title: 'Clients', user: self.req.user, page: 'clients' });
}

function view_clients_form() {
  var self = this;
  self.view('clients/form', { title: 'Client Form', user: self.req.user, page: 'clients', id: self.req.params.id || null });
}

function view_clients_detail() {
  var self = this;
  self.view('clients/detail', { title: 'Client Detail', user: self.req.user, page: 'clients', id: self.req.params.id });
}

function view_sites_index() {
  var self = this;
  self.view('sites/index', { title: 'Sites', user: self.req.user, page: 'sites' });
}

function view_sites_form() {
  var self = this;
  self.view('sites/form', { title: 'Site Form', user: self.req.user, page: 'sites', id: self.req.params.id || null });
}

function view_sites_detail() {
  var self = this;
  self.view('sites/detail', { title: 'Site Detail', user: self.req.user, page: 'sites', id: self.req.params.id });
}

function view_attendance_index() {
  var self = this;
  self.view('attendance/index', { title: 'Attendance', user: self.req.user, page: 'attendance' });
}

function view_attendance_report() {
  var self = this;
  self.view('attendance/report', { title: 'Attendance Report', user: self.req.user, page: 'attendance' });
}

function view_attendance_realtime() {
  var self = this;
  self.view('attendance/realtime', { title: 'Real-time Attendance', user: self.req.user, page: 'attendance' });
}

function view_patrol_index() {
  var self = this;
  self.view('patrol/index', { title: 'Patrol', user: self.req.user, page: 'patrol' });
}

function view_patrol_checkpoints() {
  var self = this;
  self.view('patrol/checkpoints', { title: 'Checkpoints', user: self.req.user, page: 'patrol' });
}

function view_patrol_report() {
  var self = this;
  self.view('patrol/report', { title: 'Patrol Report', user: self.req.user, page: 'patrol' });
}

function view_incidents_index() {
  var self = this;
  self.view('incidents/index', { title: 'Incidents', user: self.req.user, page: 'incidents' });
}

function view_incidents_form() {
  var self = this;
  self.view('incidents/form', { title: 'New Incident', user: self.req.user, page: 'incidents' });
}

function view_incidents_detail() {
  var self = this;
  self.view('incidents/detail', { title: 'Incident Detail', user: self.req.user, page: 'incidents', id: self.req.params.id });
}

function view_visitors_index() {
  var self = this;
  self.view('visitors/index', { title: 'Visitors', user: self.req.user, page: 'visitors' });
}

function view_visitors_entry() {
  var self = this;
  self.view('visitors/entry', { title: 'New Visitor', user: self.req.user, page: 'visitors' });
}

function view_visitors_report() {
  var self = this;
  self.view('visitors/report', { title: 'Visitor Report', user: self.req.user, page: 'visitors' });
}

function view_shifts_index() {
  var self = this;
  self.view('shifts/index', { title: 'Shifts', user: self.req.user, page: 'shifts' });
}

function view_shifts_scheduler() {
  var self = this;
  self.view('shifts/scheduler', { title: 'Shift Scheduler', user: self.req.user, page: 'shifts' });
}

function view_payroll_index() {
  var self = this;
  self.view('payroll/index', { title: 'Payroll', user: self.req.user, page: 'payroll' });
}

function view_payroll_generate() {
  var self = this;
  self.view('payroll/generate', { title: 'Generate Payroll', user: self.req.user, page: 'payroll' });
}

function view_payroll_report() {
  var self = this;
  self.view('payroll/report', { title: 'Payroll Report', user: self.req.user, page: 'payroll' });
}

function view_billing_index() {
  var self = this;
  self.view('billing/index', { title: 'Billing', user: self.req.user, page: 'billing' });
}

function view_billing_invoice() {
  var self = this;
  self.view('billing/invoice', { title: 'Invoice', user: self.req.user, page: 'billing' });
}

function view_billing_report() {
  var self = this;
  self.view('billing/report', { title: 'Billing Report', user: self.req.user, page: 'billing' });
}

function view_reports_index() {
  var self = this;
  self.view('reports/index', { title: 'Reports', user: self.req.user, page: 'reports' });
}

function view_reports_attendance() {
  var self = this;
  self.view('reports/attendance', { title: 'Attendance Report', user: self.req.user, page: 'reports' });
}

function view_reports_patrol() {
  var self = this;
  self.view('reports/patrol', { title: 'Patrol Report', user: self.req.user, page: 'reports' });
}

function view_reports_financial() {
  var self = this;
  self.view('reports/financial', { title: 'Financial Report', user: self.req.user, page: 'reports' });
}

function view_settings_index() {
  var self = this;
  self.view('settings/index', { title: 'Settings', user: self.req.user, page: 'settings' });
}

function view_settings_profile() {
  var self = this;
  self.view('settings/profile', { title: 'Profile', user: self.req.user, page: 'settings' });
}

function view_settings_organization() {
  var self = this;
  self.view('settings/organization', { title: 'Organization', user: self.req.user, page: 'settings' });
}
