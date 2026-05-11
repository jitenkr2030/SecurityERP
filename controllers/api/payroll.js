'use strict';

// =================================================================
// Payroll API — Salary Calculation & Management
// =================================================================

exports.install = function() {
  F.route('/api/payroll', api_list, ['authorize']);
  F.route('/api/payroll/generate', api_generate, ['authorize', 'post']);
  F.route('/api/payroll/{id}', api_get, ['authorize']);
  F.route('/api/payroll/{id}/approve', api_approve, ['authorize', 'put']);
  F.route('/api/payroll/{id}/reject', api_reject, ['authorize', 'put']);
  F.route('/api/payroll/{id}/mark-paid', api_mark_paid, ['authorize', 'put']);
  F.route('/api/payroll/bulk-approve', api_bulk_approve, ['authorize', 'post']);
  F.route('/api/payroll/summary', api_summary, ['authorize']);
  F.route('/api/payroll/{id}/payslip', api_payslip, ['authorize']);
  F.route('/api/payroll/guard/{guardId}', api_guard_payroll, ['authorize']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('payroll').find();

  if (self.query.month) findQuery.where('month', self.query.month);
  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.guardId) findQuery.where('guardId', self.query.guardId);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch payroll', 500);
    var total = records.length;
    var paginated = records.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_generate() {
  var self = this;
  var body = self.body;

  if (!body.month || !body.guardIds || !Array.isArray(body.guardIds)) {
    return ERROR_RESPONSE(self.res, 'Month and guardIds array are required', 400);
  }

  var month = body.month;
  var monthStart = month + '-01';
  var monthEnd = month + '-31';
  var generated = [];
  var skipped = 0;
  var processed = 0;

  body.guardIds.forEach(function(guardId) {
    // Check if payroll already exists
    NOSQL('payroll').one().where('guardId', guardId).where('month', month).callback(function(err, existing) {
      if (existing) {
        skipped++;
        checkDone();
        return;
      }

      // Get guard info
      NOSQL('guards').one().where('id', guardId).callback(function(err, guard) {
        if (err || !guard) { skipped++; checkDone(); return; }

        // Get attendance records
        NOSQL('attendance').find().where('guardId', guardId).where('date', '>=', monthStart).where('date', '<=', monthEnd).callback(function(err, attendance) {
          var presentDays = attendance ? attendance.filter(function(a) { return a.status === 'present' || a.status === 'late'; }).length : 0;
          var absentDays = attendance ? attendance.filter(function(a) { return a.status === 'absent'; }).length : 0;
          var halfDays = attendance ? attendance.filter(function(a) { return a.status === 'half_day'; }).length : 0;
          var leaveDays = attendance ? attendance.filter(function(a) { return a.status === 'on_leave'; }).length : 0;
          var weekOffs = attendance ? attendance.filter(function(a) { return a.status === 'week_off'; }).length : 0;
          var totalOvertime = attendance ? attendance.reduce(function(sum, a) { return sum + (a.overtimeHours || 0); }, 0) : 0;

          var workingDays = presentDays + halfDays * 0.5;
          var totalDaysInMonth = new Date(parseInt(month.split('-')[0]), parseInt(month.split('-')[1]), 0).getDate();

          // Salary calculation
          var basic = parseFloat(body.basicSalary || guard.basicSalary || 15000);
          var perDaySalary = basic / totalDaysInMonth;
          var earnedBasic = perDaySalary * workingDays;

          var hra = parseFloat(body.hra || guard.hra || basic * 0.4);
          var da = parseFloat(body.da || guard.da || 0);
          var conveyance = parseFloat(body.conveyance || guard.conveyance || 1600);
          var medical = parseFloat(body.medical || guard.medical || 1250);
          var specialAllowance = parseFloat(body.specialAllowance || guard.specialAllowance || 0);

          var hourlyRate = basic / (totalDaysInMonth * 8);
          var overtimeAmount = totalOvertime * hourlyRate * 2;

          var grossEarnings = earnedBasic + hra + da + conveyance + medical + specialAllowance + overtimeAmount;

          var pf = Math.min(grossEarnings * 0.12, 21600);
          var esi = grossEarnings <= 21000 ? grossEarnings * 0.0075 : 0;
          var professionalTax = body.professionalTax || 200;
          var tds = body.tds || 0;
          var advanceDeduction = body.advanceDeduction || 0;
          var loanDeduction = body.loanDeduction || 0;

          var totalDeductions = pf + esi + professionalTax + tds + advanceDeduction + loanDeduction;
          var netSalary = Math.round(grossEarnings - totalDeductions);

          var payroll = {
            id: UID(),
            payrollNumber: 'PAY-' + month + '-' + Date.now().toString(36).toUpperCase(),
            guardId: guardId,
            guardName: guard.firstName + ' ' + guard.lastName,
            employeeId: guard.employeeId,
            designation: guard.designation,
            siteId: guard.assignedSiteId,
            siteName: guard.assignedSiteName,
            month: month,
            totalDays: totalDaysInMonth,
            workingDays: workingDays,
            presentDays: presentDays,
            absentDays: absentDays,
            halfDays: halfDays,
            leaveDays: leaveDays,
            weekOffs: weekOffs,
            totalOvertimeHours: totalOvertime,
            earnings: {
              basic: Math.round(earnedBasic),
              hra: Math.round(hra),
              da: Math.round(da),
              conveyance: Math.round(conveyance),
              medical: Math.round(medical),
              specialAllowance: Math.round(specialAllowance),
              overtime: Math.round(overtimeAmount)
            },
            grossEarnings: Math.round(grossEarnings),
            deductions: {
              pf: Math.round(pf),
              esi: Math.round(esi),
              professionalTax: Math.round(professionalTax),
              tds: Math.round(tds),
              advanceDeduction: Math.round(advanceDeduction),
              loanDeduction: Math.round(loanDeduction)
            },
            totalDeductions: Math.round(totalDeductions),
            netSalary: netSalary,
            status: CONSTANTS.PAYROLL_STATUS.CALCULATED,
            paymentMethod: null,
            paymentReference: null,
            paidAt: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            generatedBy: self.req.user.id
          };

          NOSQL('payroll').insert(payroll).callback(function() {
            generated.push(payroll);
            processed++;
            checkDone();
          });
        });
      });
    });
  });

  function checkDone() {
    if (processed + skipped === body.guardIds.length) {
      F.logger.info('Payroll generated for ' + month + ': ' + generated.length + ' records, ' + skipped + ' skipped');
      SUCCESS_RESPONSE(self.res, { generated: generated.length, skipped: skipped, records: generated }, 'Payroll generated for ' + month);
    }
  }
}

function api_get(id) {
  var self = this;
  NOSQL('payroll').one().where('id', id).callback(function(err, payroll) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch payroll', 500);
    if (!payroll) return ERROR_RESPONSE(self.res, 'Payroll not found', 404);
    SUCCESS_RESPONSE(self.res, payroll);
  });
}

function api_approve(id) {
  var self = this;
  NOSQL('payroll').modify({
    status: CONSTANTS.PAYROLL_STATUS.APPROVED,
    approvedBy: self.req.user.id,
    approvedByName: self.req.user.name,
    approvedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).where('status', CONSTANTS.PAYROLL_STATUS.CALCULATED).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Payroll not found or not in calculated status', 404);
    SUCCESS_RESPONSE(self.res, null, 'Payroll approved');
  });
}

function api_reject(id) {
  var self = this;
  var body = self.body;
  NOSQL('payroll').modify({
    status: CONSTANTS.PAYROLL_STATUS.REJECTED,
    rejectionReason: body.reason || '',
    rejectedBy: self.req.user.id,
    rejectedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Payroll not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Payroll rejected');
  });
}

function api_mark_paid(id) {
  var self = this;
  var body = self.body;

  NOSQL('payroll').modify({
    status: CONSTANTS.PAYROLL_STATUS.PAID,
    paymentMethod: body.paymentMethod || 'bank_transfer',
    paymentReference: body.paymentReference || '',
    paidAt: new Date().toISOString(),
    paidBy: self.req.user.id,
    updatedAt: new Date().toISOString()
  }).where('id', id).where('status', CONSTANTS.PAYROLL_STATUS.APPROVED).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Payroll not found or not approved', 404);
    SUCCESS_RESPONSE(self.res, null, 'Payroll marked as paid');
  });
}

function api_bulk_approve() {
  var self = this;
  var body = self.body;

  if (!body.ids || !Array.isArray(body.ids)) {
    return ERROR_RESPONSE(self.res, 'IDs array is required', 400);
  }

  var processed = 0;
  body.ids.forEach(function(id) {
    NOSQL('payroll').modify({
      status: CONSTANTS.PAYROLL_STATUS.APPROVED,
      approvedBy: self.req.user.id,
      approvedByName: self.req.user.name,
      approvedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }).where('id', id).where('status', CONSTANTS.PAYROLL_STATUS.CALCULATED).callback(function() {
      processed++;
      if (processed === body.ids.length) {
        SUCCESS_RESPONSE(self.res, { processed: processed }, 'Bulk approval completed');
      }
    });
  });
}

function api_summary() {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);

  NOSQL('payroll').find().where('month', month).callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch summary', 500);

    var summary = {
      month: month,
      totalRecords: records.length,
      totalGrossEarnings: records.reduce(function(s, r) { return s + (r.grossEarnings || 0); }, 0),
      totalDeductions: records.reduce(function(s, r) { return s + (r.totalDeductions || 0); }, 0),
      totalNetSalary: records.reduce(function(s, r) { return s + (r.netSalary || 0); }, 0),
      byStatus: {
        draft: records.filter(function(r) { return r.status === 'draft'; }).length,
        calculated: records.filter(function(r) { return r.status === 'calculated'; }).length,
        approved: records.filter(function(r) { return r.status === 'approved'; }).length,
        paid: records.filter(function(r) { return r.status === 'paid'; }).length,
        rejected: records.filter(function(r) { return r.status === 'rejected'; }).length
      }
    };

    SUCCESS_RESPONSE(self.res, summary);
  });
}

function api_payslip(id) {
  var self = this;
  NOSQL('payroll').one().where('id', id).callback(function(err, payroll) {
    if (err || !payroll) return ERROR_RESPONSE(self.res, 'Payroll not found', 404);
    SUCCESS_RESPONSE(self.res, {
      company: {
        name: CONF('company-name'),
        address: CONF('company-address'),
        gstin: CONF('company-gstin')
      },
      payroll: payroll
    });
  });
}

function api_guard_payroll(guardId) {
  var self = this;
  NOSQL('payroll').find().where('guardId', guardId).sort('month', true).callback(function(err, records) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch payroll', 500);
    SUCCESS_RESPONSE(self.res, records || []);
  });
}
