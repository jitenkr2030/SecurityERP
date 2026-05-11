'use strict';

// =================================================================
// Payroll Calculator Worker — Automated Monthly Payroll Processing
// =================================================================

const PayrollModel = require('../models/payroll');

var PayrollCalculatorWorker = {
  name: 'payroll-calculator',

  run: function() {
    var self = this;
    var now = new Date();
    var lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    var month = lastMonth.toISOString().substring(0, 7);

    F.logger.info('[PayrollCalculator] Starting payroll calculation for ' + month);

    return new Promise(function(resolve, reject) {
      // Get all active guards
      NOSQL('guards').find().where('status', '!=', 'terminated').callback(function(err, guards) {
        if (err) {
          F.logger.error('[PayrollCalculator] Failed to fetch guards: ' + err.message);
          reject(err);
          return;
        }

        var processed = 0;
        var generated = 0;
        var skipped = 0;
        var errors = 0;

        guards.forEach(function(guard) {
          // Skip inactive guards
          if (guard.status === 'inactive' || guard.status === 'suspended') {
            skipped++;
            processed++;
            self.checkComplete(processed, guards.length, generated, skipped, errors, resolve);
            return;
          }

          // Check if payroll already exists
          NOSQL('payroll').one().where('guardId', guard.id).where('month', month).callback(function(err, existing) {
            if (existing) {
              skipped++;
              processed++;
              self.checkComplete(processed, guards.length, generated, skipped, errors, resolve);
              return;
            }

            // Get attendance records
            NOSQL('attendance').find()
              .where('guardId', guard.id)
              .where('date', '>=', month + '-01')
              .where('date', '<=', month + '-31')
              .callback(function(err, attendance) {
                try {
                  var payroll = PayrollModel.calculate(guard, attendance || [], month);
                  payroll.generatedBy = 'system_worker';
                  NOSQL('payroll').insert(payroll);
                  generated++;
                  F.logger.info('[PayrollCalculator] Generated payroll for ' + guard.firstName + ' ' + guard.lastName + ' | Net: Rs.' + payroll.netSalary);
                } catch (e) {
                  errors++;
                  F.logger.error('[PayrollCalculator] Error for guard ' + guard.id + ': ' + e.message);
                }

                processed++;
                self.checkComplete(processed, guards.length, generated, skipped, errors, resolve);
              });
          });
        });

        if (guards.length === 0) {
          F.logger.info('[PayrollCalculator] No guards found');
          resolve({ generated: 0, skipped: 0, errors: 0 });
        }
      });
    });
  },

  checkComplete: function(processed, total, generated, skipped, errors, resolve) {
    if (processed >= total) {
      var result = { generated: generated, skipped: skipped, errors: errors };
      F.logger.info('[PayrollCalculator] Completed: ' + JSON.stringify(result));
      resolve(result);
    }
  }
};

module.exports = PayrollCalculatorWorker;
