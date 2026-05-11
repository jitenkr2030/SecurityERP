'use strict';

// =================================================================
// Guards Module Controller
// =================================================================

exports.install = function() {
  F.route('/modules/guards', view_index, ['authorize']);
  F.route('/modules/guards/stats', api_module_stats, ['authorize']);
};

function view_index() {
  var self = this;
  self.view('modules/guards/index', {
    title: 'Guard Management',
    user: self.req.user,
    page: 'guards'
  });
}

function api_module_stats() {
  var self = this;
  var db = NOSQL('guards');

  db.find().callback(function(err, guards) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      total: guards.length,
      active: guards.filter(function(g) { return g.status === 'active'; }).length,
      onDuty: guards.filter(function(g) { return g.status === 'on_duty'; }).length,
      offDuty: guards.filter(function(g) { return g.status === 'off_duty'; }).length,
      onLeave: guards.filter(function(g) { return g.status === 'on_leave'; }).length,
      suspended: guards.filter(function(g) { return g.status === 'suspended'; }).length,
      terminated: guards.filter(function(g) { return g.status === 'terminated'; }).length,
      assigned: guards.filter(function(g) { return g.assignedSiteId; }).length,
      unassigned: guards.filter(function(g) { return !g.assignedSiteId && g.status === 'active'; }).length
    };

    SUCCESS_RESPONSE(self.res, stats);
  });
}
