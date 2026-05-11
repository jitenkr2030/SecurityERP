'use strict';

// =================================================================
// Reports API — Report Generation & Export
// =================================================================

exports.install = function() {
  F.route('/api/reports/attendance', api_attendance_report, ['authorize']);
  F.route('/api/reports/patrol', api_patrol_report, ['authorize']);
  F.route('/api/reports/incident', api_incident_report, ['authorize']);
  F.route('/api/reports/financial', api_financial_report, ['authorize']);
  F.route('/api/reports/guard-performance', api_guard_performance, ['authorize']);
  F.route('/api/reports/client-summary', api_client_summary, ['authorize']);
  F.route('/api/reports/site-audit', api_site_audit, ['authorize']);
  F.route('/api/reports/export/{type}', api_export_report, ['authorize']);
};

function api_attendance_report() {
  var self = this;
  var startDate = self.query.startDate || new Date().toISOString().substring(0, 7) + '-01';
  var endDate = self.query.endDate || new Date().toISOString().split('T')[0];
  var siteId = self.query.siteId;
  var guardId = self.query.guardId;

  var findQuery = NOSQL('attendance').find();
  findQuery.where('date', '>=', startDate);
  findQuery.where('date', '<=', endDate);
  if (siteId) findQuery.where('siteId', siteId);
  if (guardId) findQuery.where('guardId', guardId);

  findQuery.callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to generate report', 500);

    var report = {
      period: { start: startDate, end: endDate },
      generatedAt: new Date().toISOString(),
      summary: {
        totalRecords: records.length,
        present: records.filter(function(r) { return r.status === 'present'; }).length,
        late: records.filter(function(r) { return r.status === 'late'; }).length,
        absent: records.filter(function(r) { return r.status === 'absent'; }).length,
        halfDay: records.filter(function(r) { return r.status === 'half_day'; }).length,
        onLeave: records.filter(function(r) { return r.status === 'on_leave'; }).length,
        weekOff: records.filter(function(r) { return r.status === 'week_off'; }).length,
        totalHours: parseFloat(records.reduce(function(s, r) { return s + (r.totalHours || 0); }, 0).toFixed(2)),
        totalOvertime: parseFloat(records.reduce(function(s, r) { return s + (r.overtimeHours || 0); }, 0).toFixed(2))
      },
      bySite: {},
      byGuard: {}
    };

    records.forEach(function(r) {
      // Group by site
      if (!report.bySite[r.siteId]) {
        report.bySite[r.siteId] = { siteName: r.siteName, total: 0, present: 0, absent: 0, late: 0 };
      }
      report.bySite[r.siteId].total++;
      if (r.status === 'present') report.bySite[r.siteId].present++;
      if (r.status === 'absent') report.bySite[r.siteId].absent++;
      if (r.status === 'late') report.bySite[r.siteId].late++;

      // Group by guard
      if (!report.byGuard[r.guardId]) {
        report.byGuard[r.guardId] = { guardName: r.guardName, total: 0, present: 0, absent: 0, totalHours: 0, overtime: 0 };
      }
      report.byGuard[r.guardId].total++;
      if (r.status === 'present' || r.status === 'late') report.byGuard[r.guardId].present++;
      if (r.status === 'absent') report.byGuard[r.guardId].absent++;
      report.byGuard[r.guardId].totalHours += r.totalHours || 0;
      report.byGuard[r.guardId].overtime += r.overtimeHours || 0;
    });

    if (report.summary.totalRecords > 0) {
      report.summary.attendanceRate = Math.round(((report.summary.present + report.summary.late) / report.summary.totalRecords) * 100);
    }

    SUCCESS_RESPONSE(self.res, report);
  });
}

function api_patrol_report() {
  var self = this;
  var startDate = self.query.startDate || new Date().toISOString().substring(0, 7) + '-01';
  var endDate = self.query.endDate || new Date().toISOString().split('T')[0];

  NOSQL('patrols').find().where('scheduledDate', '>=', startDate).where('scheduledDate', '<=', endDate).callback(function(err, patrols) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to generate report', 500);

    var report = {
      period: { start: startDate, end: endDate },
      generatedAt: new Date().toISOString(),
      summary: {
        totalPatrols: patrols.length,
        completed: patrols.filter(function(p) { return p.status === 'completed'; }).length,
        partial: patrols.filter(function(p) { return p.status === 'partial'; }).length,
        missed: patrols.filter(function(p) { return p.status === 'missed'; }).length,
        inProgress: patrols.filter(function(p) { return p.status === 'in_progress'; }).length,
        averageDuration: 0,
        complianceRate: 0
      },
      bySite: {},
      checkpointsSummary: { total: 0, visited: 0, skipped: 0 }
    };

    var completedPatrols = patrols.filter(function(p) { return p.duration > 0; });
    if (completedPatrols.length > 0) {
      report.summary.averageDuration = Math.round(completedPatrols.reduce(function(s, p) { return s + p.duration; }, 0) / completedPatrols.length);
    }

    if (patrols.length > 0) {
      report.summary.complianceRate = Math.round((patrols.filter(function(p) { return p.status === 'completed'; }).length / patrols.length) * 100);
    }

    patrols.forEach(function(p) {
      if (!report.bySite[p.siteId]) {
        report.bySite[p.siteId] = { siteName: p.siteName, total: 0, completed: 0, missed: 0 };
      }
      report.bySite[p.siteId].total++;
      if (p.status === 'completed') report.bySite[p.siteId].completed++;
      if (p.status === 'missed') report.bySite[p.siteId].missed++;

      (p.checkpoints || []).forEach(function(cp) {
        report.checkpointsSummary.total++;
        if (cp.status === 'visited') report.checkpointsSummary.visited++;
        if (cp.status === 'skipped') report.checkpointsSummary.skipped++;
      });
    });

    SUCCESS_RESPONSE(self.res, report);
  });
}

function api_incident_report() {
  var self = this;
  var startDate = self.query.startDate || new Date().toISOString().substring(0, 7) + '-01';
  var endDate = self.query.endDate || new Date().toISOString().split('T')[0];

  NOSQL('incidents').find().where('createdAt', '>=', startDate).where('createdAt', '<=', endDate).callback(function(err, incidents) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to generate report', 500);

    var report = {
      period: { start: startDate, end: endDate },
      generatedAt: new Date().toISOString(),
      summary: {
        totalIncidents: incidents.length,
        open: incidents.filter(function(i) { return i.status === 'open'; }).length,
        inProgress: incidents.filter(function(i) { return i.status === 'in_progress'; }).length,
        escalated: incidents.filter(function(i) { return i.status === 'escalated'; }).length,
        resolved: incidents.filter(function(i) { return i.status === 'resolved'; }).length,
        closed: incidents.filter(function(i) { return i.status === 'closed'; }).length,
        bySeverity: {
          low: incidents.filter(function(i) { return i.severity === 'low'; }).length,
          medium: incidents.filter(function(i) { return i.severity === 'medium'; }).length,
          high: incidents.filter(function(i) { return i.severity === 'high'; }).length,
          critical: incidents.filter(function(i) { return i.severity === 'critical'; }).length
        },
        byType: {},
        bySite: {}
      }
    };

    incidents.forEach(function(i) {
      report.summary.byType[i.type] = (report.summary.byType[i.type] || 0) + 1;
      report.summary.bySite[i.siteName] = (report.summary.bySite[i.siteName] || 0) + 1;
    });

    SUCCESS_RESPONSE(self.res, report);
  });
}

function api_financial_report() {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);

  var report = {
    month: month,
    generatedAt: new Date().toISOString(),
    billing: {},
    payroll: {}
  };

  NOSQL('billing').find().where('billingMonth', month).callback(function(err, bills) {
    report.billing = {
      totalInvoices: bills.length,
      totalBilled: bills.reduce(function(s, b) { return s + (b.grandTotal || 0); }, 0),
      totalCollected: bills.reduce(function(s, b) { return s + (b.amountPaid || 0); }, 0),
      totalOutstanding: bills.reduce(function(s, b) { return s + (b.balance || 0); }, 0)
    };

    NOSQL('payroll').find().where('month', month).callback(function(err, payrolls) {
      report.payroll = {
        totalRecords: payrolls.length,
        totalGross: payrolls.reduce(function(s, p) { return s + (p.grossEarnings || 0); }, 0),
        totalDeductions: payrolls.reduce(function(s, p) { return s + (p.totalDeductions || 0); }, 0),
        totalNetPay: payrolls.reduce(function(s, p) { return s + (p.netSalary || 0); }, 0),
        byStatus: {
          calculated: payrolls.filter(function(p) { return p.status === 'calculated'; }).length,
          approved: payrolls.filter(function(p) { return p.status === 'approved'; }).length,
          paid: payrolls.filter(function(p) { return p.status === 'paid'; }).length
        }
      };

      report.netRevenue = report.billing.totalCollected - report.payroll.totalNetPay;
      SUCCESS_RESPONSE(self.res, report);
    });
  });
}

function api_guard_performance() {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);
  var guardId = self.query.guardId;

  NOSQL('attendance').find().where('date', '>=', month + '-01').where('date', '<=', month + '-31').callback(function(err, attendance) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to generate report', 500);

    var guardMap = {};
    attendance.forEach(function(a) {
      if (!guardMap[a.guardId]) {
        guardMap[a.guardId] = {
          guardId: a.guardId,
          guardName: a.guardName,
          totalDays: 0,
          present: 0,
          absent: 0,
          late: 0,
          totalHours: 0,
          overtime: 0,
          patrolCompliance: 0,
          incidentsReported: 0
        };
      }
      guardMap[a.guardId].totalDays++;
      if (a.status === 'present') guardMap[a.guardId].present++;
      if (a.status === 'absent') guardMap[a.guardId].absent++;
      if (a.status === 'late') guardMap[a.guardId].late++;
      guardMap[a.guardId].totalHours += a.totalHours || 0;
      guardMap[a.guardId].overtime += a.overtimeHours || 0;
    });

    var performance = Object.values(guardMap);

    if (guardId) {
      performance = performance.filter(function(p) { return p.guardId === guardId; });
    }

    performance.forEach(function(p) {
      p.attendanceRate = p.totalDays > 0 ? Math.round(((p.present + p.late) / p.totalDays) * 100) : 0;
      p.punctualityRate = (p.present + p.late) > 0 ? Math.round((p.present / (p.present + p.late)) * 100) : 0;
      p.totalHours = parseFloat(p.totalHours.toFixed(2));
      p.overtime = parseFloat(p.overtime.toFixed(2));
    });

    SUCCESS_RESPONSE(self.res, { month: month, guards: performance });
  });
}

function api_client_summary() {
  var self = this;

  NOSQL('clients').find().where('status', 'active').callback(function(err, clients) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to generate report', 500);

    var result = [];
    var processed = 0;

    clients.forEach(function(client) {
      NOSQL('sites').count().where('clientId', client.id).where('status', 'active').callback(function(err, siteCount) {
        NOSQL('guards').count().where('assignedSiteId', 'in', [client.id]).callback(function(err, guardCount) {
          result.push({
            clientId: client.id,
            clientName: client.name,
            totalSites: siteCount || 0,
            totalBilled: client.totalBilled || 0,
            totalPaid: client.totalPaid || 0,
            outstanding: client.outstandingAmount || 0
          });

          processed++;
          if (processed === clients.length) {
            SUCCESS_RESPONSE(self.res, result);
          }
        });
      });
    });
  });
}

function api_site_audit() {
  var self = this;
  var siteId = self.query.siteId;

  if (!siteId) return ERROR_RESPONSE(self.res, 'Site ID is required', 400);

  var today = new Date().toISOString().split('T')[0];

  NOSQL('sites').one().where('id', siteId).callback(function(err, site) {
    if (err || !site) return ERROR_RESPONSE(self.res, 'Site not found', 404);

    var audit = { site: site, generatedAt: new Date().toISOString() };

    NOSQL('guards').find().where('assignedSiteId', siteId).callback(function(err, guards) {
      audit.guards = guards || [];
      audit.activeGuards = guards ? guards.filter(function(g) { return g.status === 'active' || g.status === 'on_duty'; }).length : 0;
      audit.isFullyStaffed = audit.activeGuards >= site.requiredGuards;

      NOSQL('attendance').find().where('siteId', siteId).where('date', today).callback(function(err, attendance) {
        audit.todayAttendance = attendance || [];

        NOSQL('patrols').find().where('siteId', siteId).where('scheduledDate', today).callback(function(err, patrols) {
          audit.todayPatrols = patrols || [];
          audit.patrolCompliance = patrols.length > 0 ? Math.round((patrols.filter(function(p) { return p.status === 'completed'; }).length / patrols.length) * 100) : 0;

          NOSQL('incidents').find().where('siteId', siteId).where('createdAt', '>=', today).callback(function(err, incidents) {
            audit.todayIncidents = incidents || [];
            SUCCESS_RESPONSE(self.res, audit);
          });
        });
      });
    });
  });
}

function api_export_report(type) {
  var self = this;
  var csv = require('csv-stringify');

  var exportFunctions = {
    attendance: exportAttendanceCSV,
    patrol: exportPatrolCSV,
    incidents: exportIncidentsCSV,
    billing: exportBillingCSV
  };

  if (!exportFunctions[type]) {
    return ERROR_RESPONSE(self.res, 'Invalid export type. Available: ' + Object.keys(exportFunctions).join(', '), 400);
  }

  exportFunctions[type](self, csv);
}

function exportAttendanceCSV(self, csv) {
  var month = self.query.month || new Date().toISOString().substring(0, 7);
  NOSQL('attendance').find().where('date', '>=', month + '-01').where('date', '<=', month + '-31').sort('date').callback(function(err, records) {
    var data = [['Date', 'Employee ID', 'Guard Name', 'Site', 'Check In', 'Check Out', 'Hours', 'Overtime', 'Status']];
    records.forEach(function(r) {
      data.push([r.date, r.guardEmployeeId, r.guardName, r.siteName, r.checkInTime, r.checkOutTime, r.totalHours, r.overtimeHours, r.status]);
    });
    csv(data, function(err, output) {
      self.res.setHeader('Content-Type', 'text/csv');
      self.res.setHeader('Content-Disposition', 'attachment; filename=attendance_' + month + '.csv');
      self.res.send(output);
    });
  });
}

function exportPatrolCSV(self, csv) {
  var month = self.query.month || new Date().toISOString().substring(0, 7);
  NOSQL('patrols').find().where('scheduledDate', '>=', month + '-01').where('scheduledDate', '<=', month + '-31').sort('scheduledDate').callback(function(err, patrols) {
    var data = [['Date', 'Time', 'Patrol Code', 'Guard', 'Site', 'Checkpoints', 'Completed', 'Status', 'Duration']];
    patrols.forEach(function(p) {
      data.push([p.scheduledDate, p.scheduledTime, p.patrolCode, p.guardName, p.siteName, p.totalCheckpoints, p.completedCheckpoints, p.status, p.duration]);
    });
    csv(data, function(err, output) {
      self.res.setHeader('Content-Type', 'text/csv');
      self.res.setHeader('Content-Disposition', 'attachment; filename=patrols_' + month + '.csv');
      self.res.send(output);
    });
  });
}

function exportIncidentsCSV(self, csv) {
  NOSQL('incidents').find().sort('createdAt', true).callback(function(err, incidents) {
    var data = [['Number', 'Date', 'Site', 'Type', 'Severity', 'Status', 'Reported By', 'Description']];
    incidents.forEach(function(i) {
      data.push([i.incidentNumber, i.createdAt, i.siteName, i.type, i.severity, i.status, i.reportedByName, i.description.substring(0, 100)]);
    });
    csv(data, function(err, output) {
      self.res.setHeader('Content-Type', 'text/csv');
      self.res.setHeader('Content-Disposition', 'attachment; filename=incidents_export.csv');
      self.res.send(output);
    });
  });
}

function exportBillingCSV(self, csv) {
  NOSQL('billing').find().sort('createdAt', true).callback(function(err, bills) {
    var data = [['Invoice', 'Client', 'Month', 'Subtotal', 'GST', 'Grand Total', 'Paid', 'Balance', 'Status']];
    bills.forEach(function(b) {
      data.push([b.invoiceNumber, b.clientName, b.billingMonth, b.subtotal, b.gstAmount, b.grandTotal, b.amountPaid, b.balance, b.status]);
    });
    csv(data, function(err, output) {
      self.res.setHeader('Content-Type', 'text/csv');
      self.res.setHeader('Content-Disposition', 'attachment; filename=billing_export.csv');
      self.res.send(output);
    });
  });
}
