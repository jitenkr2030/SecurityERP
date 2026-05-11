'use strict';

// =================================================================
// Guards Module Model — Module-specific guard logic
// =================================================================

var ModuleGuardModel = {

  getActiveBySite: function(db, siteId) {
    return new Promise(function(resolve, reject) {
      db.find()
        .where('assignedSiteId', siteId)
        .or(function(q) {
          q.where('status', 'active');
          q.where('status', 'on_duty');
        })
        .callback(function(err, guards) {
          if (err) reject(err);
          else resolve(guards);
        });
    });
  },

  getOnDutyCount: function(db) {
    return new Promise(function(resolve, reject) {
      db.count().where('status', 'on_duty').callback(function(err, count) {
        if (err) reject(err);
        else resolve(count);
      });
    });
  },

  getUnassignedGuards: function(db) {
    return new Promise(function(resolve, reject) {
      db.find()
        .where('status', 'active')
        .callback(function(err, guards) {
          if (err) reject(err);
          else resolve(guards.filter(function(g) { return !g.assignedSiteId; }));
        });
    });
  },

  getGuardsWithLowBattery: function(db, threshold) {
    threshold = threshold || 20;
    return new Promise(function(resolve, reject) {
      db.find()
        .where('status', 'on_duty')
        .callback(function(err, guards) {
          if (err) reject(err);
          else resolve(guards.filter(function(g) {
            return g.batteryLevel !== null && g.batteryLevel < threshold;
          }));
        });
    });
  },

  getStaleGuards: function(db, minutesThreshold) {
    minutesThreshold = minutesThreshold || 30;
    var cutoff = new Date(Date.now() - minutesThreshold * 60 * 1000).toISOString();
    return new Promise(function(resolve, reject) {
      db.find()
        .where('status', 'on_duty')
        .callback(function(err, guards) {
          if (err) reject(err);
          else resolve(guards.filter(function(g) {
            return !g.lastLocationUpdate || g.lastLocationUpdate < cutoff;
          }));
        });
    });
  },

  getDocumentExpiring: function(db, daysAhead) {
    daysAhead = daysAhead || 30;
    var futureDate = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
    return new Promise(function(resolve, reject) {
      db.find().callback(function(err, guards) {
        if (err) { reject(err); return; }
        var result = [];
        guards.forEach(function(g) {
          if (!g.documents) return;
          var expiring = g.documents.filter(function(d) {
            return d.expiryDate && d.expiryDate <= futureDate && d.expiryDate >= new Date().toISOString();
          });
          if (expiring.length > 0) {
            result.push({ guard: g, expiringDocuments: expiring });
          }
        });
        resolve(result);
      });
    });
  },

  calculateUtilization: function(db) {
    return new Promise(function(resolve, reject) {
      db.find().where('status', '!=', 'terminated').callback(function(err, guards) {
        if (err) { reject(err); return; }
        var total = guards.length;
        var assigned = guards.filter(function(g) { return g.assignedSiteId && g.status !== 'inactive'; }).length;
        resolve({
          total: total,
          assigned: assigned,
          unassigned: total - assigned,
          utilizationRate: total > 0 ? Math.round((assigned / total) * 100) : 0
        });
      });
    });
  }
};

module.exports = ModuleGuardModel;
