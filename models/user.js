'use strict';

// =================================================================
// User Model — User Business Logic
// =================================================================

const UserModel = {

  TABLE: 'users',
  STATUS: CONSTANTS.USER_STATUS,
  ROLES: CONSTANTS.ROLES,

  validate: function(data, isUpdate) {
    var errors = [];

    if (!isUpdate || data.name !== undefined) {
      if (!data.name || data.name.trim().length < 2) {
        errors.push({ field: 'name', message: 'Name is required (min 2 characters)' });
      }
    }

    if (!isUpdate || data.email !== undefined) {
      if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
        errors.push({ field: 'email', message: 'Valid email is required' });
      }
    }

    if (!isUpdate && !data.password) {
      errors.push({ field: 'password', message: 'Password is required' });
    }

    if (data.password && data.password.length < 8) {
      errors.push({ field: 'password', message: 'Password must be at least 8 characters' });
    }

    if (!isUpdate || data.role !== undefined) {
      var validRoles = Object.values(this.ROLES);
      if (!data.role || validRoles.indexOf(data.role) === -1) {
        errors.push({ field: 'role', message: 'Invalid role. Must be one of: ' + validRoles.join(', ') });
      }
    }

    if (data.phone && data.phone.trim()) {
      if (!/^[+]?[0-9\s\-()]{10,15}$/.test(data.phone.trim())) {
        errors.push({ field: 'phone', message: 'Invalid phone number format' });
      }
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data) {
    return {
      id: UID(),
      name: data.name.trim(),
      email: data.email.toLowerCase().trim(),
      password: HASH_PASSWORD(data.password),
      role: data.role,
      phone: (data.phone || '').trim(),
      avatar: data.avatar || null,
      status: this.STATUS.ACTIVE,
      isFirstLogin: true,
      failedLoginAttempts: 0,
      lastLoginAt: null,
      lastLoginIp: null,
      passwordChangedAt: null,
      passwordResetToken: null,
      passwordResetExpires: null,
      preferences: {
        language: 'en',
        timezone: 'Asia/Kolkata',
        notifications: true,
        emailAlerts: true
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: data.createdBy || null
    };
  },

  toSafeView: function(user) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      avatar: user.avatar,
      status: user.status,
      isFirstLogin: user.isFirstLogin,
      preferences: user.preferences,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt
    };
  },

  isLocked: function(user) {
    return user.status === this.STATUS.LOCKED;
  },

  isPasswordExpired: function(user, maxDays) {
    maxDays = maxDays || 90;
    if (!user.passwordChangedAt) return false;
    var changed = new Date(user.passwordChangedAt);
    var now = new Date();
    var daysSinceChange = (now - changed) / (24 * 60 * 60 * 1000);
    return daysSinceChange > maxDays;
  },

  validatePasswordStrength: function(password) {
    var result = { valid: true, errors: [] };

    if (password.length < 8) result.errors.push('Minimum 8 characters');
    if (!/[A-Z]/.test(password)) result.errors.push('At least one uppercase letter');
    if (!/[a-z]/.test(password)) result.errors.push('At least one lowercase letter');
    if (!/[0-9]/.test(password)) result.errors.push('At least one number');
    if (!/[!@#$%^&*]/.test(password)) result.errors.push('At least one special character (!@#$%^&*)');

    result.valid = result.errors.length === 0;
    return result;
  }
};

module.exports = UserModel;
