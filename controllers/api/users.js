'use strict';

// =================================================================
// Users API — User Management
// =================================================================

exports.install = function() {
  F.route('/api/users', api_list, ['authorize']);
  F.route('/api/users', api_create, ['authorize', 'post']);
  F.route('/api/users/{id}', api_get, ['authorize']);
  F.route('/api/users/{id}', api_update, ['authorize', 'put']);
  F.route('/api/users/{id}', api_remove, ['authorize', 'delete']);
  F.route('/api/users/{id}/reset-password', api_reset_password, ['authorize', 'post']);
  F.route('/api/users/{id}/toggle-status', api_toggle_status, ['authorize', 'put']);
  F.route('/api/users/stats', api_stats, ['authorize']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('users').find();

  if (self.query.role) findQuery.where('role', self.query.role);
  if (self.query.status) findQuery.where('status', self.query.status);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, users) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch users', 500);

    // Remove sensitive fields
    var safeUsers = users.map(function(u) {
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        phone: u.phone,
        status: u.status,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt
      };
    });

    var total = safeUsers.length;
    var paginated = safeUsers.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_create() {
  var self = this;
  var body = self.body;

  var required = ['name', 'email', 'password', 'role'];
  for (var i = 0; i < required.length; i++) {
    if (!body[required[i]]) {
      return ERROR_RESPONSE(self.res, required[i] + ' is required', 400);
    }
  }

  var validRoles = Object.values(CONSTANTS.ROLES);
  if (validRoles.indexOf(body.role) === -1) {
    return ERROR_RESPONSE(self.res, 'Invalid role. Must be one of: ' + validRoles.join(', '), 400);
  }

  if (body.password.length < 8) {
    return ERROR_RESPONSE(self.res, 'Password must be at least 8 characters', 400);
  }

  NOSQL('users').one().where('email', body.email.toLowerCase().trim()).callback(function(err, existing) {
    if (existing) return ERROR_RESPONSE(self.res, 'Email already registered', 409);

    var user = {
      id: UID(),
      name: body.name.trim(),
      email: body.email.toLowerCase().trim(),
      password: HASH_PASSWORD(body.password),
      role: body.role,
      phone: body.phone || '',
      status: CONSTANTS.USER_STATUS.ACTIVE,
      isFirstLogin: true,
      failedLoginAttempts: 0,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: self.req.user.id
    };

    NOSQL('users').insert(user).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to create user', 500);
      F.logger.info('User created: ' + user.email + ' (' + user.role + ') by ' + self.req.user.email);
      SUCCESS_RESPONSE(self.res, {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        status: user.status
      }, 'User created successfully', 201);
    });
  });
}

function api_get(id) {
  var self = this;
  NOSQL('users').one().where('id', id).callback(function(err, user) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch user', 500);
    if (!user) return ERROR_RESPONSE(self.res, 'User not found', 404);

    SUCCESS_RESPONSE(self.res, {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      status: user.status,
      isFirstLogin: user.isFirstLogin,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt
    });
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = ['name', 'phone', 'role'];
  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) update[field] = body[field];
  });

  // Only admin can change roles
  if (body.role && self.req.user.role !== CONSTANTS.ROLES.ADMIN) {
    delete update.role;
  }

  NOSQL('users').modify(update).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'User not found', 404);
    SUCCESS_RESPONSE(self.res, update, 'User updated');
  });
}

function api_remove(id) {
  var self = this;

  if (id === self.req.user.id) {
    return ERROR_RESPONSE(self.res, 'Cannot delete your own account', 400);
  }

  NOSQL('users').modify({
    status: CONSTANTS.USER_STATUS.INACTIVE,
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'User not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'User deactivated');
  });
}

function api_reset_password(id) {
  var self = this;
  var body = self.body;

  var newPassword = body.newPassword || 'Reset@' + Date.now().toString(36);
  if (newPassword.length < 8) {
    return ERROR_RESPONSE(self.res, 'Password must be at least 8 characters', 400);
  }

  NOSQL('users').modify({
    password: HASH_PASSWORD(newPassword),
    isFirstLogin: true,
    failedLoginAttempts: 0,
    status: CONSTANTS.USER_STATUS.ACTIVE,
    passwordChangedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'User not found', 404);
    F.logger.info('Password reset for user: ' + id + ' by admin: ' + self.req.user.email);
    SUCCESS_RESPONSE(self.res, { temporaryPassword: body.newPassword ? undefined : newPassword }, 'Password reset successfully');
  });
}

function api_toggle_status(id) {
  var self = this;
  var body = self.body;

  if (!body.status) {
    return ERROR_RESPONSE(self.res, 'Status is required', 400);
  }

  var validStatuses = Object.values(CONSTANTS.USER_STATUS);
  if (validStatuses.indexOf(body.status) === -1) {
    return ERROR_RESPONSE(self.res, 'Invalid status', 400);
  }

  NOSQL('users').modify({
    status: body.status,
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'User not found', 404);
    SUCCESS_RESPONSE(self.res, { status: body.status }, 'User status updated to ' + body.status);
  });
}

function api_stats() {
  var self = this;

  NOSQL('users').find().callback(function(err, users) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      total: users.length,
      active: users.filter(function(u) { return u.status === 'active'; }).length,
      inactive: users.filter(function(u) { return u.status === 'inactive'; }).length,
      locked: users.filter(function(u) { return u.status === 'locked'; }).length,
      byRole: {}
    };

    users.forEach(function(u) {
      stats.byRole[u.role] = (stats.byRole[u.role] || 0) + 1;
    });

    SUCCESS_RESPONSE(self.res, stats);
  });
}
