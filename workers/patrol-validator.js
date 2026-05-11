'use strict';

// =================================================================
// Patrol Validator Worker — Validate Scheduled Patrols
// =================================================================

var PatrolValidatorWorker = {
  name: 'patrol-validator',

  run: function() {
    var today = new Date().toISOString().split('T')[0];
    var now = new Date();
    var currentHour = now.getHours();
    var currentMinute = now.getMinutes();

    F.logger.info('[PatrolValidator] Validating patrols for ' + today);

    return new Promise(function(resolve, reject) {
      NOSQL('patrols').find()
        .where('scheduledDate', today)
        .where('status', CONSTANTS.PATROL_STATUS.SCHEDULED)
        .callback(function(err, patrols) {
          if (err) {
            F.logger.error('[PatrolValidator] Failed: ' + err.message);
            reject(err);
            return;
          }

          var missed = 0;
          var processed = 0;

          if (!patrols || patrols.length === 0) {
            F.logger.info('[PatrolValidator] No pending patrols found');
            resolve({ missed: 0 });
            return;
          }

          patrols.forEach(function(patrol) {
            var scheduledParts = patrol.scheduledTime.split(':');
            var scheduledHour = parseInt(scheduledParts[0]);
            var scheduledMinute = parseInt(scheduledParts[1]);

            // If scheduled time + 30 minutes has passed, mark as missed
            var scheduledMinutes = scheduledHour * 60 + scheduledMinute;
            var currentMinutes = currentHour * 60 + currentMinute;
            var graceMinutes = 30;

            if (currentMinutes > scheduledMinutes + graceMinutes) {
              // Mark patrol as missed
              NOSQL('patrols').modify({
                status: CONSTANTS.PATROL_STATUS.MISSED,
                updatedAt: new Date().toISOString()
              }).where('id', patrol.id).callback(function() {
                missed++;

                // Create alert
                var alert = {
                  id: UID(),
                  type: CONSTANTS.ALERT_TYPES.PATROL_MISSED,
                  priority: CONSTANTS.ALERT_PRIORITY.HIGH,
                  guardId: patrol.guardId,
                  guardName: patrol.guardName,
                  siteId: patrol.siteId,
                  siteName: patrol.siteName,
                  patrolId: patrol.id,
                  message: 'Patrol ' + patrol.patrolCode + ' missed by ' + patrol.guardName + ' at ' + patrol.siteName,
                  acknowledged: false,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                };

                NOSQL('alerts').insert(alert);

                if (typeof BROADCAST === 'function') {
                  BROADCAST('controlroom', {
                    type: 'patrol_missed',
                    patrolId: patrol.id,
                    guardName: patrol.guardName,
                    siteName: patrol.siteName,
                    timestamp: Date.now()
                  });
                }

                processed++;
                if (processed >= patrols.length) {
                  F.logger.info('[PatrolValidator] Completed. Missed: ' + missed);
                  resolve({ missed: missed });
                }
              });
            } else {
              processed++;
              if (processed >= patrols.length) {
                F.logger.info('[PatrolValidator] Completed. Missed: ' + missed);
                resolve({ missed: missed });
              }
            }
          });
        });
    });
  }
};

module.exports = PatrolValidatorWorker;
