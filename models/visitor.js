'use strict';

// =================================================================
// Visitor Model — Visitor Business Logic
// =================================================================

const VisitorModel = {

  TABLE: 'visitors',
  STATUS: CONSTANTS.VISITOR_STATUS,

  PURPOSES: ['meeting', 'delivery', 'maintenance', 'interview', 'audit', 'inspection', 'official', 'personal', 'other'],

  ID_TYPES: ['aadhar', 'pan', 'driving_license', 'passport', 'voter_id', 'company_id', 'other'],

  validate: function(data) {
    var errors = [];

    if (!data.visitorName || data.visitorName.trim().length < 2) {
      errors.push({ field: 'visitorName', message: 'Visitor name is required' });
    }

    if (!data.phone || !/^[+]?[0-9\s\-()]{10,15}$/.test(data.phone.trim())) {
      errors.push({ field: 'phone', message: 'Valid phone number is required' });
    }

    if (!data.siteId) {
      errors.push({ field: 'siteId', message: 'Site ID is required' });
    }

    if (!data.purpose || data.purpose.trim().length < 2) {
      errors.push({ field: 'purpose', message: 'Purpose of visit is required' });
    }

    if (!data.expectedDate) {
      errors.push({ field: 'expectedDate', message: 'Expected date is required' });
    }

    if (data.numberOfPersons !== undefined) {
      var persons = parseInt(data.numberOfPersons);
      if (isNaN(persons) || persons < 1 || persons > 50) {
        errors.push({ field: 'numberOfPersons', message: 'Number of persons must be between 1 and 50' });
      }
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data, user) {
    return {
      id: UID(),
      visitorCode: 'VIS-' + Date.now().toString(36).toUpperCase(),
      visitorName: data.visitorName.trim(),
      phone: data.phone.trim(),
      email: (data.email || '').trim(),
      photo: data.photo || null,
      idType: data.idType || '',
      idNumber: data.idNumber || '',
      company: data.company || '',
      siteId: data.siteId,
      siteName: data.siteName || '',
      purpose: data.purpose.trim(),
      whomToMeet: data.whomToMeet || '',
      department: data.department || '',
      expectedDate: data.expectedDate,
      expectedTimeFrom: data.expectedTimeFrom || '09:00',
      expectedTimeTo: data.expectedTimeTo || '18:00',
      vehicleNumber: data.vehicleNumber || '',
      numberOfPersons: parseInt(data.numberOfPersons) || 1,
      belongings: data.belongings || '',
      remarks: data.remarks || '',
      status: this.STATUS.EXPECTED,
      checkInTime: null,
      checkOutTime: null,
      checkedInBy: null,
      checkedOutBy: null,
      passNumber: null,
      registeredBy: user.id,
      registeredByName: user.name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  },

  checkIn: function(visitor, userId) {
    visitor.status = this.STATUS.CHECKED_IN;
    visitor.checkInTime = new Date().toISOString();
    visitor.checkedInBy = userId;
    visitor.passNumber = 'PASS-' + Date.now().toString(36).toUpperCase();
    visitor.updatedAt = new Date().toISOString();
    return visitor;
  },

  checkOut: function(visitor, userId) {
    visitor.status = this.STATUS.CHECKED_OUT;
    visitor.checkOutTime = new Date().toISOString();
    visitor.checkedOutBy = userId;
    visitor.updatedAt = new Date().toISOString();
    return visitor;
  },

  cancel: function(visitor) {
    visitor.status = this.STATUS.CANCELLED;
    visitor.updatedAt = new Date().toISOString();
    return visitor;
  },

  getVisitDuration: function(visitor) {
    if (!visitor.checkInTime || !visitor.checkOutTime) return null;
    var checkIn = new Date(visitor.checkInTime);
    var checkOut = new Date(visitor.checkOutTime);
    var minutes = Math.round((checkOut - checkIn) / 60000);
    return {
      minutes: minutes,
      hours: Math.floor(minutes / 60),
      remainingMinutes: minutes % 60,
      formatted: Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
    };
  },

  isOverstay: function(visitor, maxHours) {
    if (!visitor.checkInTime) return false;
    maxHours = maxHours || 8;
    var checkIn = new Date(visitor.checkInTime);
    var now = new Date();
    var hoursStayed = (now - checkIn) / 3600000;
    return hoursStayed > maxHours;
  }
};

module.exports = VisitorModel;
