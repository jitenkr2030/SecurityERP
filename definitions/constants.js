'use strict';

// =================================================================
// Application-wide Constants
// =================================================================

CONSTANTS = {

  // --- Roles ---
  ROLES: {
    ADMIN: 'admin',
    MANAGER: 'manager',
    SUPERVISOR: 'supervisor',
    GUARD: 'guard',
    CLIENT: 'client',
    CONTROL_ROOM: 'controlroom'
  },

  // --- Guard Status ---
  GUARD_STATUS: {
    ACTIVE: 'active',
    INACTIVE: 'inactive',
    ON_DUTY: 'on_duty',
    OFF_DUTY: 'off_duty',
    ON_LEAVE: 'on_leave',
    SUSPENDED: 'suspended',
    TERMINATED: 'terminated'
  },

  // --- Attendance ---
  ATTENDANCE_STATUS: {
    PRESENT: 'present',
    ABSENT: 'absent',
    HALF_DAY: 'half_day',
    LATE: 'late',
    ON_LEAVE: 'on_leave',
    HOLIDAY: 'holiday',
    WEEK_OFF: 'week_off'
  },

  CHECK_TYPE: {
    CHECK_IN: 'check_in',
    CHECK_OUT: 'check_out'
  },

  // --- Shifts ---
  SHIFT_TYPES: {
    MORNING: 'morning',
    AFTERNOON: 'afternoon',
    EVENING: 'evening',
    NIGHT: 'night',
    FULL_DAY: 'full_day',
    ROTATIONAL: 'rotational'
  },

  // --- Incident Severity ---
  INCIDENT_SEVERITY: {
    LOW: 'low',
    MEDIUM: 'medium',
    HIGH: 'high',
    CRITICAL: 'critical'
  },

  INCIDENT_STATUS: {
    OPEN: 'open',
    IN_PROGRESS: 'in_progress',
    RESOLVED: 'resolved',
    CLOSED: 'closed',
    ESCALATED: 'escalated'
  },

  // --- Patrol ---
  PATROL_STATUS: {
    SCHEDULED: 'scheduled',
    IN_PROGRESS: 'in_progress',
    COMPLETED: 'completed',
    MISSED: 'missed',
    PARTIAL: 'partial'
  },

  CHECKPOINT_STATUS: {
    PENDING: 'pending',
    VISITED: 'visited',
    SKIPPED: 'skipped',
    ALERT: 'alert'
  },

  // --- Visitors ---
  VISITOR_STATUS: {
    EXPECTED: 'expected',
    CHECKED_IN: 'checked_in',
    CHECKED_OUT: 'checked_out',
    CANCELLED: 'cancelled',
    BLACKLISTED: 'blacklisted'
  },

  // --- Billing ---
  BILLING_STATUS: {
    DRAFT: 'draft',
    GENERATED: 'generated',
    SENT: 'sent',
    PAID: 'paid',
    PARTIALLY_PAID: 'partially_paid',
    OVERDUE: 'overdue',
    CANCELLED: 'cancelled'
  },

  PAYMENT_MODE: {
    CASH: 'cash',
    CHEQUE: 'cheque',
    NEFT: 'neft',
    RTGS: 'rtgs',
    UPI: 'upi',
    CARD: 'card',
    ONLINE: 'online'
  },

  // --- Payroll ---
  PAYROLL_STATUS: {
    DRAFT: 'draft',
    CALCULATED: 'calculated',
    APPROVED: 'approved',
    PAID: 'paid',
    REJECTED: 'rejected'
  },

  // --- Alert Types ---
  ALERT_TYPES: {
    SOS: 'sos',
    PANIC: 'panic',
    GEOFENCE: 'geofence',
    PATROL_MISSED: 'patrol_missed',
    CHECKPOINT_MISSED: 'checkpoint_missed',
    SHIFT_ABSENT: 'shift_absent',
    LOW_BATTERY: 'low_battery',
    INACTIVITY: 'inactivity',
    SYSTEM: 'system'
  },

  ALERT_PRIORITY: {
    LOW: 'low',
    MEDIUM: 'medium',
    HIGH: 'high',
    CRITICAL: 'critical'
  },

  // --- Document Types ---
  DOCUMENT_TYPES: {
    AADHAR: 'aadhar',
    PAN: 'pan',
    PASSPORT: 'passport',
    DRIVING_LICENSE: 'driving_license',
    POLICE_VERIFICATION: 'police_verification',
    TRAINING_CERTIFICATE: 'training_certificate',
    MEDICAL_CERTIFICATE: 'medical_certificate',
    CONTRACT: 'contract',
    INSURANCE: 'insurance',
    OTHER: 'other'
  },

  // --- User Status ---
  USER_STATUS: {
    ACTIVE: 'active',
    INACTIVE: 'inactive',
    LOCKED: 'locked',
    PENDING: 'pending'
  },

  // --- Pagination ---
  DEFAULT_PAGE_SIZE: 25,
  MAX_PAGE_SIZE: 100,

  // --- File Upload ---
  MAX_FILE_SIZE_MB: 10,
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  ALLOWED_DOCUMENT_TYPES: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],

  // --- Date Formats ---
  DATE_FORMAT: 'YYYY-MM-DD',
  DATETIME_FORMAT: 'YYYY-MM-DD HH:mm:ss',
  TIME_FORMAT: 'HH:mm',

  // --- Salary Components ---
  SALARY_COMPONENTS: {
    BASIC: 'basic',
    HRA: 'hra',
    DA: 'da',
    CONVEYANCE: 'conveyance',
    MEDICAL: 'medical',
    SPECIAL_ALLOWANCE: 'special_allowance',
    OVERTIME: 'overtime',
    BONUS: 'bonus',
    PF: 'pf',
    ESI: 'esi',
    PROFESSIONAL_TAX: 'professional_tax',
    TDS: 'tds',
    ADVANCE_DEDUCTION: 'advance_deduction',
    LOAN_DEDUCTION: 'loan_deduction',
    PENALTY: 'penalty'
  },

  // --- GST ---
  GST_RATES: {
    NONE: 0,
    GST_5: 5,
    GST_12: 12,
    GST_18: 18,
    GST_28: 28
  },

  // --- Maintenance Messages ---
  MAINTENANCE_MODE: false,
  MAINTENANCE_MESSAGE: 'System is under maintenance. Please try again later.'
};

FREEZE(CONSTANTS);
