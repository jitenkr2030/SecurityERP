'use strict';

// =================================================================
// Guard Model — Guard Business Logic & Validation
// =================================================================

const GuardModel = {

  TABLE: 'guards',

  STATUS: CONSTANTS.GUARD_STATUS,

  DESIGNATIONS: [
    'Security Guard',
    'Senior Guard',
    'Head Guard',
    'Security Supervisor',
    'Armed Guard',
    'Personal Security Officer',
    'Lady Guard',
    'Security Officer'
  ],

  // --- Validation ---
  validate: function(data, isUpdate) {
    var errors = [];

    if (!isUpdate || data.firstName !== undefined) {
      if (!data.firstName || data.firstName.trim().length < 2) {
        errors.push({ field: 'firstName', message: 'First name is required (min 2 characters)' });
      }
    }

    if (!isUpdate || data.lastName !== undefined) {
      if (!data.lastName || data.lastName.trim().length < 1) {
        errors.push({ field: 'lastName', message: 'Last name is required' });
      }
    }

    if (!isUpdate || data.phone !== undefined) {
      if (!data.phone || !/^[+]?[0-9\s\-()]{10,15}$/.test(data.phone.trim())) {
        errors.push({ field: 'phone', message: 'Valid phone number is required (10-15 digits)' });
      }
    }

    if (data.email && data.email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
        errors.push({ field: 'email', message: 'Invalid email format' });
      }
    }

    if (data.aadharNumber && data.aadharNumber.trim()) {
      if (!/^\d{12}$/.test(data.aadharNumber.replace(/\s/g, ''))) {
        errors.push({ field: 'aadharNumber', message: 'Aadhar number must be 12 digits' });
      }
    }

    if (data.panNumber && data.panNumber.trim()) {
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(data.panNumber.toUpperCase())) {
        errors.push({ field: 'panNumber', message: 'Invalid PAN number format' });
      }
    }

    if (!isUpdate || data.dateOfJoining !== undefined) {
      if (!data.dateOfJoining) {
        errors.push({ field: 'dateOfJoining', message: 'Date of joining is required' });
      }
    }

    if (data.phone2 && data.phone2.trim()) {
      if (!/^[+]?[0-9\s\-()]{10,15}$/.test(data.phone2.trim())) {
        errors.push({ field: 'phone2', message: 'Invalid alternate phone format' });
      }
    }

    if (data.bloodGroup) {
      var validBloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
      if (validBloodGroups.indexOf(data.bloodGroup) === -1) {
        errors.push({ field: 'bloodGroup', message: 'Invalid blood group' });
      }
    }

    return errors.length > 0 ? errors : null;
  },

  // --- Create Guard ---
  create: function(db, data, userId) {
    var guard = {
      id: UID(),
      employeeId: data.employeeId || 'GRD-' + Date.now().toString(36).toUpperCase(),
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      phone: data.phone.trim(),
      phone2: (data.phone2 || '').trim(),
      email: (data.email || '').trim().toLowerCase(),
      dateOfBirth: data.dateOfBirth || '',
      gender: data.gender || '',
      bloodGroup: data.bloodGroup || '',
      address: data.address || '',
      city: data.city || '',
      state: data.state || '',
      pincode: data.pincode || '',
      aadharNumber: (data.aadharNumber || '').replace(/\s/g, ''),
      panNumber: (data.panNumber || '').toUpperCase(),
      dateOfJoining: data.dateOfJoining,
      designation: data.designation || 'Security Guard',
      experience: parseInt(data.experience) || 0,
      education: data.education || '',
      maritalStatus: data.maritalStatus || '',
      emergencyContactName: data.emergencyContactName || '',
      emergencyContactPhone: data.emergencyContactPhone || '',
      emergencyContactRelation: data.emergencyContactRelation || '',
      bankName: data.bankName || '',
      bankAccountNumber: data.bankAccountNumber || '',
      ifscCode: (data.ifscCode || '').toUpperCase(),
      pfNumber: data.pfNumber || '',
      esiNumber: data.esiNumber || '',
      uanNumber: data.uanNumber || '',
      basicSalary: parseFloat(data.basicSalary) || 0,
      hra: parseFloat(data.hra) || 0,
      da: parseFloat(data.da) || 0,
      conveyance: parseFloat(data.conveyance) || 0,
      medical: parseFloat(data.medical) || 0,
      specialAllowance: parseFloat(data.specialAllowance) || 0,
      status: this.STATUS.ACTIVE,
      assignedSiteId: null,
      assignedSiteName: null,
      currentShift: null,
      currentLatitude: null,
      currentLongitude: null,
      lastLocationUpdate: null,
      lastCheckIn: null,
      lastCheckOut: null,
      batteryLevel: null,
      documents: [],
      skills: data.skills || [],
      certifications: data.certifications || [],
      notes: data.notes || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: userId
    };

    return guard;
  },

  // --- Calculate Total Salary ---
  calculateTotalSalary: function(guard) {
    return (guard.basicSalary || 0) +
           (guard.hra || 0) +
           (guard.da || 0) +
           (guard.conveyance || 0) +
           (guard.medical || 0) +
           (guard.specialAllowance || 0);
  },

  // --- Get Seniority in months ---
  getSeniority: function(guard) {
    if (!guard.dateOfJoining) return 0;
    var joinDate = new Date(guard.dateOfJoining);
    var now = new Date();
    var months = (now.getFullYear() - joinDate.getFullYear()) * 12;
    months += now.getMonth() - joinDate.getMonth();
    return Math.max(0, months);
  },

  // --- Check if documents are complete ---
  hasCompleteDocuments: function(guard) {
    var required = ['aadharNumber', 'panNumber'];
    for (var i = 0; i < required.length; i++) {
      if (!guard[required[i]]) return false;
    }
    return (guard.documents || []).length >= 2;
  },

  // --- Get Safe public view ---
  toPublicView: function(guard) {
    return {
      id: guard.id,
      employeeId: guard.employeeId,
      firstName: guard.firstName,
      lastName: guard.lastName,
      phone: guard.phone,
      email: guard.email,
      status: guard.status,
      designation: guard.designation,
      assignedSiteId: guard.assignedSiteId,
      assignedSiteName: guard.assignedSiteName,
      currentShift: guard.currentShift,
      dateOfJoining: guard.dateOfJoining,
      experience: guard.experience,
      createdAt: guard.createdAt
    };
  }
};

module.exports = GuardModel;
