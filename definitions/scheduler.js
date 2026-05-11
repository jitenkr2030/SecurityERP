'use strict';

// =================================================================
// Scheduler — Background Job Orchestration
// =================================================================

const cron = require('node-cron');

const scheduledJobs = new Map();

SCHEDULER_INIT = function() {
  F.logger.info('Initializing scheduler...');

  // --- Attendance Sync — every 5 minutes ---
  scheduleJob('attendance-sync', '*/5 * * * *', async function() {
    try {
      const AttendanceSyncWorker = require('../workers/attendance-sync');
      await AttendanceSyncWorker.run();
      F.logger.info('[Scheduler] Attendance sync completed');
    } catch (err) {
      F.logger.error('[Scheduler] Attendance sync failed: ' + err.message);
    }
  });

  // --- Patrol Validator — every 10 minutes ---
  scheduleJob('patrol-validator', '*/10 * * * *', async function() {
    try {
      const PatrolValidatorWorker = require('../workers/patrol-validator');
      await PatrolValidatorWorker.run();
      F.logger.info('[Scheduler] Patrol validation completed');
    } catch (err) {
      F.logger.error('[Scheduler] Patrol validation failed: ' + err.message);
    }
  });

  // --- Payroll Calculation — 2nd of every month at 2 AM ---
  scheduleJob('payroll-calculator', '0 2 2 * *', async function() {
    try {
      const PayrollWorker = require('../workers/payroll-calculator');
      await PayrollWorker.run();
      F.logger.info('[Scheduler] Payroll calculation completed');
    } catch (err) {
      F.logger.error('[Scheduler] Payroll calculation failed: ' + err.message);
    }
  });

  // --- Billing Generation — 1st of every month at 3 AM ---
  scheduleJob('billing-generator', '0 3 1 * *', async function() {
    try {
      const BillingWorker = require('../workers/billing-generator');
      await BillingWorker.run();
      F.logger.info('[Scheduler] Billing generation completed');
    } catch (err) {
      F.logger.error('[Scheduler] Billing generation failed: ' + err.message);
    }
  });

  // --- Weekly Report Builder — Monday at 6 AM ---
  scheduleJob('report-builder', '0 6 * * 1', async function() {
    try {
      const ReportWorker = require('../workers/report-builder');
      await ReportWorker.run();
      F.logger.info('[Scheduler] Weekly report generation completed');
    } catch (err) {
      F.logger.error('[Scheduler] Weekly report generation failed: ' + err.message);
    }
  });

  // --- Alert Cleanup — daily at midnight ---
  scheduleJob('alert-cleanup', '0 0 * * *', async function() {
    try {
      const db = NOSQL('alerts');
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      await db.remove().where('status', 'resolved').where('resolvedAt', '<', thirtyDaysAgo).callback(function(err, count) {
        if (!err) F.logger.info('[Scheduler] Cleaned up ' + count + ' old alerts');
      });
    } catch (err) {
      F.logger.error('[Scheduler] Alert cleanup failed: ' + err.message);
    }
  });

  // --- GPS Stale Data Cleanup — every 30 minutes ---
  scheduleJob('gps-cleanup', '*/30 * * * *', async function() {
    try {
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
      const db = NOSQL('gps');
      await db.remove().where('timestamp', '<', twoHoursAgo).callback(function(err, count) {
        if (!err) F.logger.info('[Scheduler] Cleaned up ' + count + ' stale GPS records');
      });
    } catch (err) {
      F.logger.error('[Scheduler] GPS cleanup failed: ' + err.message);
    }
  });

  F.logger.info('Scheduler initialized with ' + scheduledJobs.size + ' jobs');
};

function scheduleJob(name, expression, handler) {
  if (!cron.validate(expression)) {
    F.logger.error('[Scheduler] Invalid cron expression for job: ' + name);
    return;
  }

  const job = cron.schedule(expression, handler, {
    scheduled: true,
    timezone: 'Asia/Kolkata'
  });

  scheduledJobs.set(name, { job: job, expression: expression, lastRun: null });
  F.logger.info('[Scheduler] Registered job: ' + name + ' (' + expression + ')');
}

SCHEDULER_STATUS = function() {
  const status = {};
  scheduledJobs.forEach(function(info, name) {
    status[name] = {
      expression: info.expression,
      running: true,
      lastRun: info.lastRun
    };
  });
  return status;
};

SCHEDULER_STOP = function() {
  scheduledJobs.forEach(function(info) {
    info.job.stop();
  });
  F.logger.info('All scheduled jobs stopped');
};
