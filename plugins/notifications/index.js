'use strict';

// =================================================================
// Notifications Plugin — Email, SMS & In-App Notifications
// =================================================================

const nodemailer = require('nodemailer');

var NotificationPlugin = {
  name: 'notifications',
  version: '1.0.0',

  transporter: null,

  // --- Initialize transporter ---
  init: function() {
    try {
      this.transporter = nodemailer.createTransport({
        host: CONF('smtp-host') || 'localhost',
        port: parseInt(CONF('smtp-port')) || 587,
        secure: CONF('smtp-secure') === 'true',
        auth: {
          user: CONF('smtp-user') || '',
          pass: CONF('smtp-pass') || ''
        }
      });
      F.logger.info('Notification plugin: SMTP transporter initialized');
    } catch (e) {
      F.logger.warn('Notification plugin: SMTP not configured — emails will be logged only');
    }
  },

  // --- Send email ---
  sendEmail: function(to, subject, htmlBody, options) {
    var self = this;
    options = options || {};

    var mailOptions = {
      from: options.from || CONF('smtp-from') || CONF('company-email') || 'noreply@securityerp.com',
      to: Array.isArray(to) ? to.join(', ') : to,
      subject: subject,
      html: htmlBody
    };

    if (options.cc) mailOptions.cc = Array.isArray(options.cc) ? options.cc.join(', ') : options.cc;
    if (options.bcc) mailOptions.bcc = Array.isArray(options.bcc) ? options.bcc.join(', ') : options.bcc;
    if (options.attachments) mailOptions.attachments = options.attachments;

    if (!self.transporter) {
      F.logger.info('[EMAIL LOG] To: ' + mailOptions.to + ' | Subject: ' + subject);
      return Promise.resolve({ logged: true, message: 'Email logged (SMTP not configured)' });
    }

    return self.transporter.sendMail(mailOptions)
      .then(function(info) {
        F.logger.info('Email sent to ' + mailOptions.to + ': ' + info.messageId);
        return { sent: true, messageId: info.messageId };
      })
      .catch(function(err) {
        F.logger.error('Email failed to ' + mailOptions.to + ': ' + err.message);
        return { sent: false, error: err.message };
      });
  },

  // --- Send welcome email ---
  sendWelcomeEmail: function(user, tempPassword) {
    var subject = 'Welcome to Security ERP — Account Created';
    var html = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">' +
      '<div style="background:#1a1a2e;color:#fff;padding:20px;text-align:center;">' +
      '<h1 style="margin:0;">Security ERP</h1></div>' +
      '<div style="padding:20px;background:#f9f9f9;">' +
      '<h2>Welcome, ' + user.name + '!</h2>' +
      '<p>Your account has been created with the following details:</p>' +
      '<table style="width:100%;border-collapse:collapse;">' +
      '<tr><td style="padding:8px;border:1px solid #ddd;"><strong>Email</strong></td><td style="padding:8px;border:1px solid #ddd;">' + user.email + '</td></tr>' +
      '<tr><td style="padding:8px;border:1px solid #ddd;"><strong>Role</strong></td><td style="padding:8px;border:1px solid #ddd;">' + user.role + '</td></tr>' +
      '<tr><td style="padding:8px;border:1px solid #ddd;"><strong>Temporary Password</strong></td><td style="padding:8px;border:1px solid #ddd;">' + tempPassword + '</td></tr>' +
      '</table>' +
      '<p style="margin-top:20px;"><strong>Important:</strong> Please change your password after first login.</p>' +
      '<a href="' + (CONF('hostname') || 'http://localhost:3000') + '/login" style="display:inline-block;background:#e94560;color:#fff;padding:12px 24px;text-decoration:none;border-radius:4px;">Login Now</a>' +
      '</div></div>';

    return this.sendEmail(user.email, subject, html);
  },

  // --- Send password reset email ---
  sendPasswordResetEmail: function(user, resetToken) {
    var resetUrl = (CONF('hostname') || 'http://localhost:3000') + '/reset-password?token=' + resetToken;
    var subject = 'Security ERP — Password Reset Request';
    var html = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">' +
      '<div style="background:#1a1a2e;color:#fff;padding:20px;text-align:center;">' +
      '<h1 style="margin:0;">Security ERP</h1></div>' +
      '<div style="padding:20px;">' +
      '<h2>Password Reset</h2>' +
      '<p>Hello ' + user.name + ',</p>' +
      '<p>You requested a password reset. Click the button below to reset your password:</p>' +
      '<a href="' + resetUrl + '" style="display:inline-block;background:#e94560;color:#fff;padding:12px 24px;text-decoration:none;border-radius:4px;">Reset Password</a>' +
      '<p style="margin-top:20px;color:#666;">This link expires in 1 hour. If you did not request this, please ignore this email.</p>' +
      '</div></div>';

    return this.sendEmail(user.email, subject, html);
  },

  // --- Send incident notification ---
  sendIncidentNotification: function(incident, recipients) {
    var subject = '[' + incident.severity.toUpperCase() + '] Incident Report: ' + incident.incidentNumber;
    var severityColor = { low: '#27ae60', medium: '#f39c12', high: '#e67e22', critical: '#e74c3c' };
    var color = severityColor[incident.severity] || '#333';

    var html = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">' +
      '<div style="background:' + color + ';color:#fff;padding:15px;">' +
      '<h2 style="margin:0;">Incident: ' + incident.incidentNumber + '</h2></div>' +
      '<div style="padding:20px;border:1px solid #eee;">' +
      '<table style="width:100%;border-collapse:collapse;">' +
      '<tr><td style="padding:6px;"><strong>Severity</strong></td><td style="padding:6px;"><span style="background:' + color + ';color:#fff;padding:2px 8px;border-radius:3px;">' + incident.severity.toUpperCase() + '</span></td></tr>' +
      '<tr><td style="padding:6px;"><strong>Type</strong></td><td style="padding:6px;">' + incident.type + '</td></tr>' +
      '<tr><td style="padding:6px;"><strong>Site</strong></td><td style="padding:6px;">' + incident.siteName + '</td></tr>' +
      '<tr><td style="padding:6px;"><strong>Reported By</strong></td><td style="padding:6px;">' + incident.reportedByName + '</td></tr>' +
      '<tr><td style="padding:6px;"><strong>Description</strong></td><td style="padding:6px;">' + incident.description + '</td></tr>' +
      '</table></div></div>';

    return this.sendEmail(recipients, subject, html);
  },

  // --- Send payroll notification ---
  sendPayrollNotification: function(payroll, recipientEmail) {
    var subject = 'Payslip for ' + payroll.month + ' — ' + payroll.payrollNumber;
    var html = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">' +
      '<div style="background:#1a1a2e;color:#fff;padding:20px;text-align:center;">' +
      '<h1 style="margin:0;">Payslip</h1></div>' +
      '<div style="padding:20px;">' +
      '<h2>' + payroll.guardName + ' (' + payroll.employeeId + ')</h2>' +
      '<p><strong>Month:</strong> ' + payroll.month + '</p>' +
      '<table style="width:100%;border-collapse:collapse;">' +
      '<tr><td style="padding:6px;border:1px solid #ddd;"><strong>Gross Earnings</strong></td><td style="padding:6px;border:1px solid #ddd;">Rs. ' + payroll.grossEarnings + '</td></tr>' +
      '<tr><td style="padding:6px;border:1px solid #ddd;"><strong>Total Deductions</strong></td><td style="padding:6px;border:1px solid #ddd;">Rs. ' + payroll.totalDeductions + '</td></tr>' +
      '<tr style="font-weight:bold;"><td style="padding:6px;border:1px solid #ddd;"><strong>Net Salary</strong></td><td style="padding:6px;border:1px solid #ddd;color:#27ae60;">Rs. ' + payroll.netSalary + '</td></tr>' +
      '</table></div></div>';

    return this.sendEmail(recipientEmail, subject, html);
  },

  // --- Send invoice email ---
  sendInvoiceEmail: function(invoice, recipientEmail) {
    var subject = 'Invoice ' + invoice.invoiceNumber + ' — ' + invoice.clientName;
    var html = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">' +
      '<div style="background:#1a1a2e;color:#fff;padding:20px;text-align:center;">' +
      '<h1 style="margin:0;">Invoice</h1></div>' +
      '<div style="padding:20px;">' +
      '<h2>Invoice: ' + invoice.invoiceNumber + '</h2>' +
      '<p><strong>Client:</strong> ' + invoice.clientName + '</p>' +
      '<p><strong>Billing Month:</strong> ' + invoice.billingMonth + '</p>' +
      '<table style="width:100%;border-collapse:collapse;">' +
      '<tr><td style="padding:6px;border:1px solid #ddd;"><strong>Subtotal</strong></td><td style="padding:6px;border:1px solid #ddd;">Rs. ' + invoice.subtotal + '</td></tr>' +
      '<tr><td style="padding:6px;border:1px solid #ddd;"><strong>GST (' + invoice.gstRate + '%)</strong></td><td style="padding:6px;border:1px solid #ddd;">Rs. ' + invoice.gstAmount + '</td></tr>' +
      '<tr style="font-weight:bold;"><td style="padding:6px;border:1px solid #ddd;"><strong>Grand Total</strong></td><td style="padding:6px;border:1px solid #ddd;">Rs. ' + invoice.grandTotal + '</td></tr>' +
      '</table>' +
      '<p style="margin-top:15px;"><strong>Due Date:</strong> ' + invoice.dueDate + '</p>' +
      '</div></div>';

    return this.sendEmail(recipientEmail, subject, html);
  },

  // --- Create in-app notification ---
  createNotification: function(db, data) {
    var notification = {
      id: UID(),
      userId: data.userId,
      type: data.type || 'info',
      title: data.title || '',
      message: data.message || '',
      link: data.link || null,
      isRead: false,
      metadata: data.metadata || {},
      createdAt: new Date().toISOString()
    };

    db.insert(notification);

    // Send via WebSocket if available
    if (typeof SEND_TO_USER === 'function') {
      SEND_TO_USER(data.userId, { type: 'notification', notification: notification });
    }

    return notification;
  },

  // --- Mark notification as read ---
  markRead: function(db, notificationId, userId) {
    return db.modify({
      isRead: true,
      readAt: new Date().toISOString()
    }).where('id', notificationId).where('userId', userId);
  },

  // --- Get unread count ---
  getUnreadCount: function(db, userId) {
    return db.count().where('userId', userId).where('isRead', false);
  }
};

NOTIFICATION_PLUGIN = NotificationPlugin;

NotificationPlugin.init();
F.logger.info('Notifications plugin loaded');
module.exports = NotificationPlugin;
