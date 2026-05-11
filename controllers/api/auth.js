'use strict';

// =================================================================
// Auth API — Authentication & Authorization
// =================================================================

const jwt = require('jsonwebtoken');

exports.install = function() {
  F.route('/api/auth/login', api_login, ['post', AUTH_RATE_LIMITER]);
  F.route('/api/auth/refresh', api_refresh_token, ['post']);
  F.route('/api/auth/logout', api_logout, ['authorize', 'post']);
  F.route('/api/auth/change-password', api_change_password, ['authorize', 'post']);
  F.route('/api/auth/forgot-password', api_forgot_password, ['post', AUTH_RATE_LIMITER]);
  F.route('/api/auth/me', api_get_profile, ['authorize']);
  F.route('/api/auth/update-profile', api_update_profile, ['authorize', 'put']);
};

function api_login() {
  var self = this;
  var body = self.body;

  if (!body.email || !body.password) {
    return ERROR_RESPONSE(self.res, 'Email and password are required', 400);
  }

  var email = body.email.toLowerCase().trim();

  NOSQL('users').one().where('email', email).callback(function(err, user) {
    if (err) return ERROR_RESPONSE(self.res, 'Authentication failed', 500);
    if (!user) return ERROR_RESPONSE(self.res, 'Invalid email or password', 401);

    if (user.status === 'locked') {
      return ERROR_RESPONSE(self.res, 'Account is locked. Contact administrator.', 403);
    }

    if (user.status === 'inactive') {
      return ERROR_RESPONSE(self.res, 'Account is inactive. Contact administrator.', 403);
    }

    if (!COMPARE_PASSWORD(body.password, user.password)) {
      // Track failed attempts
      var attempts = (user.failedLoginAttempts || 0) + 1;
      var update = { failedLoginAttempts: attempts, updatedAt: new Date().toISOString() };

      if (attempts >= 5) {
        update.status = 'locked';
        update.lockedAt = new Date().toISOString();
      }

      NOSQL('users').modify(update).where('id', user.id).callback(function() {});

      return ERROR_RESPONSE(self.res, 'Invalid email or password', 401);
    }

    // Successful login
    var tokenPayload = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    };

    if (user.assignedSiteId) {
      tokenPayload.siteId = user.assignedSiteId;
    }

    var token = GENERATE_TOKEN(tokenPayload);
    var refreshToken = GENERATE_REFRESH_TOKEN({ id: user.id });

    // Update user login info
    NOSQL('users').modify({
      failedLoginAttempts: 0,
      lastLoginAt: new Date().toISOString(),
      lastLoginIp: self.req.headers['x-forwarded-for'] || self.req.connection.remoteAddress,
      status: 'active',
      updatedAt: new Date().toISOString()
    }).where('id', user.id).callback(function() {});

    // Store session
    NOSQL('sessions').insert({
      id: UID(),
      userId: user.id,
      token: token,
      refreshToken: refreshToken,
      ip: self.req.headers['x-forwarded-for'] || self.req.connection.remoteAddress,
      userAgent: self.req.headers['user-agent'],
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    });

    F.logger.info('User logged in: ' + user.email + ' (' + user.role + ')');

    SUCCESS_RESPONSE(self.res, {
      token: token,
      refreshToken: refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        avatar: user.avatar,
        isFirstLogin: user.isFirstLogin || false
      }
    }, 'Login successful');
  });
}

function api_refresh_token() {
  var self = this;
  var body = self.body;

  if (!body.refreshToken) {
    return ERROR_RESPONSE(self.res, 'Refresh token is required', 400);
  }

  try {
    var decoded = jwt.verify(body.refreshToken, CONF('jwt-secret'));

    NOSQL('users').one().where('id', decoded.id).callback(function(err, user) {
      if (err || !user) return ERROR_RESPONSE(self.res, 'User not found', 404);
      if (user.status !== 'active') return ERROR_RESPONSE(self.res, 'Account is not active', 403);

      var tokenPayload = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      };

      var newToken = GENERATE_TOKEN(tokenPayload);
      var newRefreshToken = GENERATE_REFRESH_TOKEN({ id: user.id });

      SUCCESS_RESPONSE(self.res, {
        token: newToken,
        refreshToken: newRefreshToken
      }, 'Token refreshed');
    });
  } catch (err) {
    ERROR_RESPONSE(self.res, 'Invalid or expired refresh token', 401);
  }
}

function api_logout() {
  var self = this;
  var authHeader = self.req.headers['authorization'];
  var token = authHeader ? authHeader.substring(7) : null;

  if (token) {
    NOSQL('sessions').remove().where('token', token).callback(function() {});
  }

  F.logger.info('User logged out: ' + self.req.user.email);
  SUCCESS_RESPONSE(self.res, null, 'Logged out successfully');
}

function api_change_password() {
  var self = this;
  var body = self.body;

  if (!body.currentPassword || !body.newPassword) {
    return ERROR_RESPONSE(self.res, 'Current password and new password are required', 400);
  }

  if (body.newPassword.length < 8) {
    return ERROR_RESPONSE(self.res, 'New password must be at least 8 characters', 400);
  }

  NOSQL('users').one().where('id', self.req.user.id).callback(function(err, user) {
    if (err || !user) return ERROR_RESPONSE(self.res, 'User not found', 404);

    if (!COMPARE_PASSWORD(body.currentPassword, user.password)) {
      return ERROR_RESPONSE(self.res, 'Current password is incorrect', 401);
    }

    NOSQL('users').modify({
      password: HASH_PASSWORD(body.newPassword),
      isFirstLogin: false,
      passwordChangedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }).where('id', self.req.user.id).callback(function() {
      SUCCESS_RESPONSE(self.res, null, 'Password changed successfully');
    });
  });
}

function api_forgot_password() {
  var self = this;
  var body = self.body;

  if (!body.email) {
    return ERROR_RESPONSE(self.res, 'Email is required', 400);
  }

  NOSQL('users').one().where('email', body.email.toLowerCase().trim()).callback(function(err, user) {
    // Always return success to prevent email enumeration
    if (!user) {
      return SUCCESS_RESPONSE(self.res, null, 'If the email exists, a reset link has been sent');
    }

    var resetToken = GENERATE_TOKEN({ id: user.id, purpose: 'password_reset' }, '1h');

    NOSQL('users').modify({
      passwordResetToken: resetToken,
      passwordResetExpires: new Date(Date.now() + 3600000).toISOString(),
      updatedAt: new Date().toISOString()
    }).where('id', user.id).callback(function() {});

    // TODO: Send email with reset link
    F.logger.info('Password reset requested for: ' + user.email);

    SUCCESS_RESPONSE(self.res, null, 'If the email exists, a reset link has been sent');
  });
}

function api_get_profile() {
  var self = this;

  NOSQL('users').one().where('id', self.req.user.id).callback(function(err, user) {
    if (err || !user) return ERROR_RESPONSE(self.res, 'User not found', 404);

    var safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      avatar: user.avatar,
      status: user.status,
      isFirstLogin: user.isFirstLogin,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt
    };

    SUCCESS_RESPONSE(self.res, safeUser);
  });
}

function api_update_profile() {
  var self = this;
  var body = self.body;

  var allowedFields = ['name', 'phone', 'avatar'];
  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) {
      update[field] = body[field];
    }
  });

  NOSQL('users').modify(update).where('id', self.req.user.id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Update failed', 500);
    SUCCESS_RESPONSE(self.res, update, 'Profile updated successfully');
  });
}
