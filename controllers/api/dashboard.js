'use strict';

// =================================================================
// Dashboard API — Aggregated Stats & Widgets
// =================================================================

exports.install = function() {
  F.route('/api/dashboard/overview', api_overview, ['authorize']);
  F.route('/api/dashboard/alerts', api_recent_alerts, ['authorize']);
  F.route('/api/dashboard/attendance-chart', api_attendance_chart, ['authorize']);
  F.route('/api/dashboard/incidents-chart', api_incidents_chart, ['authorize']);
  F.route('/api/dashboard/activity-feed', api_activity_feed, ['authorize']);
  F.route('/api/dashboard/site-summary', api_site_summary, ['authorize']);
};

function api_overview() {
  var self = this;
  var today = new Date().toISOString().split('T')[0];
  var db = NOSQL;
  var overview = {};

  db('guards').count().where('status', 'active').callback(function(err, activeGuards) {
    overview.activeGuards = activeGuards || 0;

    db('guards').count().where('status', 'on_duty').callback(function(err, onDuty) {
      overview.onDutyGuards = onDuty || 0;

      db('clients').count().where('status', 'active').callback(function(err, clients) {
        overview.activeClients = clients || 0;

        db('sites').count().where('status', 'active').callback(function(err, sites) {
          overview.activeSites = sites || 0;

          db('attendance').count().where('date', today).callback(function(err, todayAttendance) {
            overview.todayAttendance = todayAttendance || 0;

            db('attendance').find().where('date', today).callback(function(err, records) {
              var presentCount = records ? records.filter(function(r) { return r.status === 'present' || r.status === 'late'; }).length : 0;
              overview.todayPresent = presentCount;
              overview.attendanceRate = todayAttendance > 0 ? Math.round((presentCount / todayAttendance) * 100) : 0;

              db('incidents').count().where('status', 'open').callback(function(err, openIncidents) {
                overview.openIncidents = openIncidents || 0;

                db('alerts').count().where('acknowledged', false).callback(function(err, activeAlerts) {
                  overview.activeAlerts = activeAlerts || 0;

                  db('patrols').find().where('scheduledDate', today).callback(function(err, patrols) {
                    overview.todayPatrols = patrols ? patrols.length : 0;
                    overview.completedPatrols = patrols ? patrols.filter(function(p) { return p.status === 'completed'; }).length : 0;
                    overview.patrolCompliance = overview.todayPatrols > 0 ? Math.round((overview.completedPatrols / overview.todayPatrols) * 100) : 0;

                    db('visitors').count().where('expectedDate', today).callback(function(err, visitors) {
                      overview.todayVisitors = visitors || 0;

                      overview.connectedClients = typeof GET_CONNECTED_COUNT === 'function' ? GET_CONNECTED_COUNT() : 0;

                      SUCCESS_RESPONSE(self.res, overview);
                    });
                  });
                });
              });
            });
          });
        });
      });
    });
  });
}

function api_recent_alerts() {
  var self = this;
  var limit = parseInt(self.query.limit) || 10;

  NOSQL('alerts').find().sort('createdAt', true).take(limit).callback(function(err, alerts) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch alerts', 500);
    SUCCESS_RESPONSE(self.res, alerts || []);
  });
}

function api_attendance_chart() {
  var self = this;
  var days = parseInt(self.query.days) || 7;
  var chartData = [];
  var processed = 0;

  for (var i = days - 1; i >= 0; i--) {
    (function(dayOffset) {
      var date = new Date();
      date.setDate(date.getDate() - dayOffset);
      var dateStr = date.toISOString().split('T')[0];
      var dayLabel = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

      NOSQL('attendance').find().where('date', dateStr).callback(function(err, records) {
        var present = records ? records.filter(function(r) { return r.status === 'present' || r.status === 'late'; }).length : 0;
        var absent = records ? records.filter(function(r) { return r.status === 'absent'; }).length : 0;
        var total = records ? records.length : 0;

        chartData.push({
          date: dateStr,
          label: dayLabel,
          present: present,
          absent: absent,
          total: total,
          rate: total > 0 ? Math.round((present / total) * 100) : 0
        });

        processed++;
        if (processed === days) {
          chartData.sort(function(a, b) { return a.date.localeCompare(b.date); });
          SUCCESS_RESPONSE(self.res, chartData);
        }
      });
    })(i);
  }
}

function api_incidents_chart() {
  var self = this;
  var months = parseInt(self.query.months) || 6;
  var chartData = [];
  var processed = 0;

  for (var i = months - 1; i >= 0; i--) {
    (function(monthOffset) {
      var date = new Date();
      date.setMonth(date.getMonth() - monthOffset);
      var month = date.toISOString().substring(0, 7);

      NOSQL('incidents').find().where('createdAt', '>=', month + '-01').where('createdAt', '<=', month + '-31').callback(function(err, incidents) {
        chartData.push({
          month: month,
          label: date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          total: incidents.length,
          low: incidents.filter(function(i) { return i.severity === 'low'; }).length,
          medium: incidents.filter(function(i) { return i.severity === 'medium'; }).length,
          high: incidents.filter(function(i) { return i.severity === 'high'; }).length,
          critical: incidents.filter(function(i) { return i.severity === 'critical'; }).length
        });

        processed++;
        if (processed === months) {
          chartData.sort(function(a, b) { return a.month.localeCompare(b.month); });
          SUCCESS_RESPONSE(self.res, chartData);
        }
      });
    })(i);
  }
}

function api_activity_feed() {
  var self = this;
  var limit = parseInt(self.query.limit) || 20;
  var activities = [];

  var collected = 0;
  var sources = 4;

  NOSQL('alerts').find().sort('createdAt', true).take(limit).callback(function(err, alerts) {
    (alerts || []).forEach(function(a) {
      activities.push({ type: 'alert', message: a.message, timestamp: a.createdAt, priority: a.priority });
    });
    collected++;
    if (collected === sources) respondFeed(self, activities, limit);
  });

  NOSQL('attendance').find().sort('createdAt', true).take(limit).callback(function(err, records) {
    (records || []).forEach(function(r) {
      activities.push({ type: 'attendance', message: r.guardName + ' checked in at ' + r.siteName, timestamp: r.checkInTime || r.createdAt });
    });
    collected++;
    if (collected === sources) respondFeed(self, activities, limit);
  });

  NOSQL('incidents').find().sort('createdAt', true).take(limit).callback(function(err, incidents) {
    (incidents || []).forEach(function(i) {
      activities.push({ type: 'incident', message: i.incidentNumber + ': ' + i.type + ' at ' + i.siteName, timestamp: i.createdAt, severity: i.severity });
    });
    collected++;
    if (collected === sources) respondFeed(self, activities, limit);
  });

  NOSQL('visitors').find().sort('createdAt', true).take(limit).callback(function(err, visitors) {
    (visitors || []).forEach(function(v) {
      activities.push({ type: 'visitor', message: 'Visitor ' + v.visitorName + ' registered for ' + v.siteName, timestamp: v.createdAt });
    });
    collected++;
    if (collected === sources) respondFeed(self, activities, limit);
  });
}

function respondFeed(self, activities, limit) {
  activities.sort(function(a, b) {
    return (b.timestamp || '').localeCompare(a.timestamp || '');
  });
  SUCCESS_RESPONSE(self.res, activities.slice(0, limit));
}

function api_site_summary() {
  var self = this;
  var today = new Date().toISOString().split('T')[0];

  NOSQL('sites').find().where('status', 'active').callback(function(err, sites) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch sites', 500);

    var result = [];
    var processed = 0;

    sites.forEach(function(site) {
      NOSQL('guards').count().where('assignedSiteId', site.id).where('status', 'on_duty').callback(function(err, onDuty) {
        NOSQL('attendance').count().where('siteId', site.id).where('date', today).callback(function(err, attendance) {
          result.push({
            siteId: site.id,
            siteName: site.name,
            clientName: site.clientName,
            requiredGuards: site.requiredGuards,
            onDuty: onDuty || 0,
            attendance: attendance || 0,
            isFullyStaffed: (onDuty || 0) >= site.requiredGuards
          });

          processed++;
          if (processed === sites.length) {
            SUCCESS_RESPONSE(self.res, result);
          }
        });
      });
    });
  });
}
