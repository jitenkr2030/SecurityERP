'use strict';

// =================================================================
// Report Builder Worker — Automated Weekly Report Generation
// =================================================================

var ReportBuilderWorker = {
  name: 'report-builder',

  run: function() {
    var self = this;
    var now = new Date();
    var weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() - 1);
    var weekStart = new Date(weekEnd);
    weekStart.setDate(weekStart.getDate() - 6);

    var startDate = weekStart.toISOString().split('T')[0];
    var endDate = weekEnd.toISOString().split('T')[0];

    F.logger.info('[ReportBuilder] Generating weekly report for ' + startDate + ' to ' + endDate);

    return new Promise(function(resolve, reject) {
      var report = {
        id: UID(),
        type: 'weekly',
        period: { start: startDate, end: endDate },
        generatedAt: new Date().toISOString(),
        sections: {}
      };

      var sectionsComplete = 0;
      var totalSections = 5;

      function checkDone() {
        sectionsComplete++;
        if (sectionsComplete >= totalSections) {
          self.saveReport(report, resolve);
        }
      }

      // Section 1: Attendance Summary
      NOSQL('attendance').find()
        .where('date', '>=', startDate)
        .where('date', '<=', endDate)
        .callback(function(err, attendance) {
          var total = attendance.length;
          var present = attendance.filter(function(a) { return a.status === 'present' || a.status === 'late'; }).length;

          report.sections.attendance = {
            totalRecords: total,
            present: present,
            absent: attendance.filter(function(a) { return a.status === 'absent'; }).length,
            late: attendance.filter(function(a) { return a.status === 'late'; }).length,
            onLeave: attendance.filter(function(a) { return a.status === 'on_leave'; }).length,
            attendanceRate: total > 0 ? Math.round((present / total) * 100) : 0,
            totalHours: parseFloat(attendance.reduce(function(s, a) { return s + (a.totalHours || 0); }, 0).toFixed(2)),
            totalOvertime: parseFloat(attendance.reduce(function(s, a) { return s + (a.overtimeHours || 0); }, 0).toFixed(2))
          };
          checkDone();
        });

      // Section 2: Patrol Summary
      NOSQL('patrols').find()
        .where('scheduledDate', '>=', startDate)
        .where('scheduledDate', '<=', endDate)
        .callback(function(err, patrols) {
          var total = patrols.length;
          var completed = patrols.filter(function(p) { return p.status === 'completed'; }).length;

          report.sections.patrols = {
            totalPatrols: total,
            completed: completed,
            partial: patrols.filter(function(p) { return p.status === 'partial'; }).length,
            missed: patrols.filter(function(p) { return p.status === 'missed'; }).length,
            complianceRate: total > 0 ? Math.round((completed / total) * 100) : 0,
            averageDuration: 0
          };

          var withDuration = patrols.filter(function(p) { return p.duration > 0; });
          if (withDuration.length > 0) {
            report.sections.patrols.averageDuration = Math.round(withDuration.reduce(function(s, p) { return s + p.duration; }, 0) / withDuration.length);
          }
          checkDone();
        });

      // Section 3: Incident Summary
      NOSQL('incidents').find()
        .where('createdAt', '>=', startDate + 'T00:00:00')
        .where('createdAt', '<=', endDate + 'T23:59:59')
        .callback(function(err, incidents) {
          report.sections.incidents = {
            totalIncidents: incidents.length,
            open: incidents.filter(function(i) { return i.status === 'open'; }).length,
            resolved: incidents.filter(function(i) { return i.status === 'resolved'; }).length,
            critical: incidents.filter(function(i) { return i.severity === 'critical'; }).length,
            high: incidents.filter(function(i) { return i.severity === 'high'; }).length,
            byType: {}
          };
          incidents.forEach(function(i) {
            report.sections.incidents.byType[i.type] = (report.sections.incidents.byType[i.type] || 0) + 1;
          });
          checkDone();
        });

      // Section 4: Alert Summary
      NOSQL('alerts').find()
        .where('createdAt', '>=', startDate + 'T00:00:00')
        .where('createdAt', '<=', endDate + 'T23:59:59')
        .callback(function(err, alerts) {
          report.sections.alerts = {
            totalAlerts: alerts.length,
            unacknowledged: alerts.filter(function(a) { return !a.acknowledged; }).length,
            critical: alerts.filter(function(a) { return a.priority === 'critical'; }).length,
            sos: alerts.filter(function(a) { return a.type === 'sos'; }).length,
            geofence: alerts.filter(function(a) { return a.type === 'geofence'; }).length,
            byType: {}
          };
          alerts.forEach(function(a) {
            report.sections.alerts.byType[a.type] = (report.sections.alerts.byType[a.type] || 0) + 1;
          });
          checkDone();
        });

      // Section 5: Guard Activity Summary
      NOSQL('guards').find().callback(function(err, guards) {
        report.sections.guards = {
          total: guards.length,
          active: guards.filter(function(g) { return g.status === 'active' || g.status === 'on_duty'; }).length,
          onLeave: guards.filter(function(g) { return g.status === 'on_leave'; }).length,
          newHires: guards.filter(function(g) {
            return g.createdAt && g.createdAt >= startDate + 'T00:00:00';
          }).length
        };
        checkDone();
      });
    });
  },

  saveReport: function(report, resolve) {
    NOSQL('reports').insert(report);
    F.logger.info('[ReportBuilder] Weekly report generated: ' + report.period.start + ' to ' + report.period.end);

    // Notify managers via WebSocket
    if (typeof BROADCAST === 'function') {
      BROADCAST('role_manager', {
        type: 'report_ready',
        reportId: report.id,
        period: report.period,
        timestamp: Date.now()
      });
    }

    resolve(report);
  }
};

module.exports = ReportBuilderWorker;
