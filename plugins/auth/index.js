'use strict';

// =================================================================
// Auth Plugin — Authentication & Session Management
// =================================================================

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

var AuthPlugin = {
  name: 'auth',
  version: '1.0.0',

  // --- Hash password ---
  hashPassword: function(password) {
    var salt = bcrypt.genSaltSync(12);
    return bcrypt.hashSync(password, salt);
  },

  // --- Compare password ---
  comparePassword: function(password, hash) {
    return bcrypt.compareSync(password, hash);
  },

  // --- Generate JWT ---
  generateToken: function(payload, expiresIn) {
    var secret = CONF('jwt-secret') || 'default-secret';
    return jwt.sign(payload, secret, { expiresIn: expiresIn || CONF('jwt-expires') || '24h' });
  },

  // --- Generate Refresh Token ---
  generateRefreshToken: function(payload) {
    var secret = CONF('jwt-secret') || 'default-secret';
    return jwt.sign(payload, secret, { expiresIn: CONF('jwt-refresh-expires') || '7d' });
  },

  // --- Verify Token ---
  verifyToken: function(token) {
    var secret = CONF('jwt-secret') || 'default-secret';
    return jwt.verify(token, secret);
  },

  // --- Decode Token (without verification) ---
  decodeToken: function(token) {
    return jwt.decode(token);
  },

  // --- Create session ---
  createSession: function(userId, token, refreshToken, ip, userAgent) {
    return {
      id: UID(),
      userId: userId,
      token: token,
      refreshToken: refreshToken,
      ip: ip || '',
      userAgent: userAgent || '',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      lastActivity: new Date().toISOString(),
      isActive: true
    };
  },

  // --- Validate session ---
  validateSession: function(session) {
    if (!session) return false;
    if (!session.isActive) return false;
    if (new Date(session.expiresAt) < new Date()) return false;
    return true;
  },

  // --- Invalidate session ---
  invalidateSession: function(session) {
    session.isActive = false;
    session.invalidatedAt = new Date().toISOString();
    return session;
  },

  // --- Generate password reset token ---
  generateResetToken: function(userId) {
    var secret = CONF('jwt-secret') || 'default-secret';
    return jwt.sign({ id: userId, purpose: 'password_reset' }, secret, { expiresIn: '1h' });
  },

  // --- Verify reset token ---
  verifyResetToken: function(token) {
    try {
      var decoded = this.verifyToken(token);
      if (decoded.purpose !== 'password_reset') return null;
      return decoded;
    } catch (e) {
      return null;
    }
  },

  // --- Validate password strength ---
  validatePassword: function(password) {
    var errors = [];
    var minLength = 8;

    if (!password || password.length < minLength) errors.push('Minimum ' + minLength + ' characters');
    if (!/[A-Z]/.test(password)) errors.push('At least one uppercase letter');
    if (!/[a-z]/.test(password)) errors.push('At least one lowercase letter');
    if (!/[0-9]/.test(password)) errors.push('At least one number');

    return { valid: errors.length === 0, errors: errors };
  },

  // --- Account lockout check ---
  isAccountLocked: function(user) {
    if (user.status !== 'locked') return false;
    if (user.lockedAt) {
      var lockDuration = 30 * 60 * 1000;
      if (Date.now() - new Date(user.lockedAt).getTime() > lockDuration) {
        return false;
      }
    }
    return true;
  },

  // --- Track failed attempt ---
  trackFailedAttempt: function(user) {
    var attempts = (user.failedLoginAttempts || 0) + 1;
    var maxAttempts = 5;
    var update = { failedLoginAttempts: attempts };

    if (attempts >= maxAttempts) {
      update.status = 'locked';
      update.lockedAt = new Date().toISOString();
    }

    update.updatedAt = new Date().toISOString();
    return update;
  },

  // --- Reset failed attempts ---
  resetFailedAttempts: function() {
    return {
      failedLoginAttempts: 0,
      status: 'active',
      lockedAt: null,
      updatedAt: new Date().toISOString()
    };
  }
};

// Make available globally
AUTH_PLUGIN = AuthPlugin;

F.logger.info('Auth plugin loaded');
module.exports = AuthPlugin;
