'use strict';

// =================================================================
// Payroll Model — Payroll Calculation Engine
// =================================================================

const PayrollModel = {

  TABLE: 'payroll',
  STATUS: CONSTANTS.PAYROLL_STATUS,

  validate: function(data) {
    var errors = [];

    if (!data.month || !/^\d{4}-\d{2}$/.test(data.month)) {
      errors.push({ field: 'month', message: 'Month is required in YYYY-MM format' });
    }

    if (!data.guardIds || !Array.isArray(data.guardIds) || data.guardIds.length === 0) {
      errors.push({ field: 'guardIds', message: 'At least one guard ID is required' });
    }

    return errors.length > 0 ? errors : null;
  },

  calculate: function(guard, attendance, month) {
    var year = parseInt(month.split('-')[0]);
    var mon = parseInt(month.split('-')[1]);
    var totalDaysInMonth = new Date(year, mon, 0).getDate();

    var presentDays = attendance.filter(function(a) { return a.status === 'present'; }).length;
    var lateDays = attendance.filter(function(a) { return a.status === 'late'; }).length;
    var absentDays = attendance.filter(function(a) { return a.status === 'absent'; }).length;
    var halfDays = attendance.filter(function(a) { return a.status === 'half_day'; }).length;
    var leaveDays = attendance.filter(function(a) { return a.status === 'on_leave'; }).length;
    var weekOffs = attendance.filter(function(a) { return a.status === 'week_off'; }).length;
    var totalOvertime = attendance.reduce(function(sum, a) { return sum + (a.overtimeHours || 0); }, 0);

    var workingDays = presentDays + lateDays + (halfDays * 0.5);
    var perDaySalary = (guard.basicSalary || 15000) / totalDaysInMonth;
    var earnedBasic = perDaySalary * workingDays;

    var hra = guard.hra || (guard.basicSalary || 15000) * 0.4;
    var da = guard.da || 0;
    var conveyance = guard.conveyance || 1600;
    var medical = guard.medical || 1250;
    var specialAllowance = guard.specialAllowance || 0;

    var hourlyRate = (guard.basicSalary || 15000) / (totalDaysInMonth * 8);
    var overtimeAmount = totalOvertime * hourlyRate * 2;

    var grossEarnings = earnedBasic + hra + da + conveyance + medical + specialAllowance + overtimeAmount;

    var pf = Math.min(grossEarnings * 0.12, 21600 / 12);
    var esi = grossEarnings <= 21000 ? grossEarnings * 0.0075 : 0;
    var professionalTax = 200;
    var tds = 0;
    var advanceDeduction = 0;
    var loanDeduction = 0;

    var totalDeductions = pf + esi + professionalTax + tds + advanceDeduction + loanDeduction;
    var netSalary = Math.round(grossEarnings - totalDeductions);

    return {
      id: UID(),
      payrollNumber: 'PAY-' + month.replace('-', '') + '-' + Date.now().toString(36).toUpperCase(),
      guardId: guard.id,
      guardName: guard.firstName + ' ' + guard.lastName,
      employeeId: guard.employeeId,
      designation: guard.designation,
      siteId: guard.assignedSiteId,
      siteName: guard.assignedSiteName,
      month: month,
      totalDays: totalDaysInMonth,
      workingDays: parseFloat(workingDays.toFixed(1)),
      presentDays: presentDays,
      absentDays: absentDays,
      halfDays: halfDays,
      leaveDays: leaveDays,
      weekOffs: weekOffs,
      lateDays: lateDays,
      totalOvertimeHours: parseFloat(totalOvertime.toFixed(2)),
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
      status: this.STATUS.CALCULATED,
      paymentMethod: null,
      paymentReference: null,
      paidAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  },

  approve: function(payroll, user) {
    payroll.status = this.STATUS.APPROVED;
    payroll.approvedBy = user.id;
    payroll.approvedByName = user.name;
    payroll.approvedAt = new Date().toISOString();
    payroll.updatedAt = new Date().toISOString();
    return payroll;
  },

  reject: function(payroll, reason, user) {
    payroll.status = this.STATUS.REJECTED;
    payroll.rejectionReason = reason;
    payroll.rejectedBy = user.id;
    payroll.rejectedAt = new Date().toISOString();
    payroll.updatedAt = new Date().toISOString();
    return payroll;
  },

  markPaid: function(payroll, paymentMethod, reference, user) {
    payroll.status = this.STATUS.PAID;
    payroll.paymentMethod = paymentMethod;
    payroll.paymentReference = reference;
    payroll.paidAt = new Date().toISOString();
    payroll.paidBy = user.id;
    payroll.updatedAt = new Date().toISOString();
    return payroll;
  },

  getSummary: function(records) {
    return {
      totalRecords: records.length,
      totalGross: records.reduce(function(s, r) { return s + (r.grossEarnings || 0); }, 0),
      totalDeductions: records.reduce(function(s, r) { return s + (r.totalDeductions || 0); }, 0),
      totalNet: records.reduce(function(s, r) { return s + (r.netSalary || 0); }, 0),
      totalOvertime: records.reduce(function(s, r) { return s + (r.totalOvertimeHours || 0); }, 0)
    };
  }
};

module.exports = PayrollModel;
