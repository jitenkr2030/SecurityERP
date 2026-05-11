'use strict';

// =================================================================
// Site Model — Site Business Logic & Validation
// =================================================================

const SiteModel = {

  TABLE: 'sites',

  SITE_TYPES: ['commercial', 'residential', 'industrial', 'hospital', 'educational', 'government', 'retail', 'warehouse', 'event', 'other'],

  validate: function(data, isUpdate) {
    var errors = [];

    if (!isUpdate || data.name !== undefined) {
      if (!data.name || data.name.trim().length < 2) {
        errors.push({ field: 'name', message: 'Site name is required' });
      }
    }

    if (!isUpdate || data.clientId !== undefined) {
      if (!data.clientId) {
        errors.push({ field: 'clientId', message: 'Client ID is required' });
      }
    }

    if (!isUpdate || data.address !== undefined) {
      if (!data.address || data.address.trim().length < 5) {
        errors.push({ field: 'address', message: 'Address is required (min 5 characters)' });
      }
    }

    if (!isUpdate || data.city !== undefined) {
      if (!data.city || data.city.trim().length < 2) {
        errors.push({ field: 'city', message: 'City is required' });
      }
    }

    if (data.latitude !== undefined && data.latitude !== null) {
      var lat = parseFloat(data.latitude);
      if (isNaN(lat) || lat < -90 || lat > 90) {
        errors.push({ field: 'latitude', message: 'Latitude must be between -90 and 90' });
      }
    }

    if (data.longitude !== undefined && data.longitude !== null) {
      var lng = parseFloat(data.longitude);
      if (isNaN(lng) || lng < -180 || lng > 180) {
        errors.push({ field: 'longitude', message: 'Longitude must be between -180 and 180' });
      }
    }

    if (data.geofenceRadius !== undefined) {
      var radius = parseInt(data.geofenceRadius);
      if (isNaN(radius) || radius < 50 || radius > 10000) {
        errors.push({ field: 'geofenceRadius', message: 'Geofence radius must be between 50 and 10000 meters' });
      }
    }

    if (data.siteType && this.SITE_TYPES.indexOf(data.siteType) === -1) {
      errors.push({ field: 'siteType', message: 'Invalid site type. Must be one of: ' + this.SITE_TYPES.join(', ') });
    }

    if (data.requiredGuards !== undefined) {
      var guards = parseInt(data.requiredGuards);
      if (isNaN(guards) || guards < 1 || guards > 500) {
        errors.push({ field: 'requiredGuards', message: 'Required guards must be between 1 and 500' });
      }
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data, userId) {
    return {
      id: UID(),
      siteCode: 'SITE-' + Date.now().toString(36).toUpperCase(),
      name: data.name.trim(),
      clientId: data.clientId,
      clientName: data.clientName || '',
      address: data.address.trim(),
      city: data.city.trim(),
      state: data.state || '',
      pincode: data.pincode || '',
      country: data.country || 'India',
      latitude: data.latitude ? parseFloat(data.latitude) : null,
      longitude: data.longitude ? parseFloat(data.longitude) : null,
      geofenceRadius: parseInt(data.geofenceRadius) || 500,
      siteType: data.siteType || 'commercial',
      contactPerson: data.contactPerson || '',
      contactPhone: data.contactPhone || '',
      contactEmail: data.contactEmail || '',
      requiredGuards: parseInt(data.requiredGuards) || 1,
      shifts: data.shifts || [],
      checkpoints: [],
      specialInstructions: data.specialInstructions || '',
      amenities: data.amenities || [],
      accessPoints: data.accessPoints || [],
      status: 'active',
      totalGuardsAssigned: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: userId
    };
  },

  hasCoordinates: function(site) {
    return site.latitude !== null && site.longitude !== null &&
           !isNaN(site.latitude) && !isNaN(site.longitude);
  },

  isFullyStaffed: function(site, activeGuardCount) {
    return activeGuardCount >= (site.requiredGuards || 1);
  },

  getCheckpointsByOrder: function(site) {
    return (site.checkpoints || []).sort(function(a, b) {
      return (a.order || 0) - (b.order || 0);
    });
  },

  hasActiveCheckpoint: function(site) {
    return (site.checkpoints || []).some(function(cp) { return cp.isActive; });
  }
};

module.exports = SiteModel;
