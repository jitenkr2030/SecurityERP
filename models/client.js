'use strict';

// =================================================================
// Client Model — Client Business Logic & Validation
// =================================================================

const ClientModel = {

  TABLE: 'clients',

  BILLING_CYCLES: ['weekly', 'biweekly', 'monthly', 'quarterly'],
  PAYMENT_TERMS: ['net_15', 'net_30', 'net_45', 'net_60', 'due_on_receipt'],

  validate: function(data, isUpdate) {
    var errors = [];

    if (!isUpdate || data.name !== undefined) {
      if (!data.name || data.name.trim().length < 2) {
        errors.push({ field: 'name', message: 'Client name is required (min 2 characters)' });
      }
    }

    if (!isUpdate || data.contactPerson !== undefined) {
      if (!data.contactPerson || data.contactPerson.trim().length < 2) {
        errors.push({ field: 'contactPerson', message: 'Contact person name is required' });
      }
    }

    if (!isUpdate || data.phone !== undefined) {
      if (!data.phone || !/^[+]?[0-9\s\-()]{10,15}$/.test(data.phone.trim())) {
        errors.push({ field: 'phone', message: 'Valid phone number is required' });
      }
    }

    if (data.email && data.email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
        errors.push({ field: 'email', message: 'Invalid email format' });
      }
    }

    if (data.gstNumber && data.gstNumber.trim()) {
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(data.gstNumber.toUpperCase())) {
        errors.push({ field: 'gstNumber', message: 'Invalid GST number format' });
      }
    }

    if (data.billingCycle && this.BILLING_CYCLES.indexOf(data.billingCycle) === -1) {
      errors.push({ field: 'billingCycle', message: 'Invalid billing cycle' });
    }

    if (data.paymentTerms && this.PAYMENT_TERMS.indexOf(data.paymentTerms) === -1) {
      errors.push({ field: 'paymentTerms', message: 'Invalid payment terms' });
    }

    if (data.gstRate !== undefined) {
      var rate = parseFloat(data.gstRate);
      if (isNaN(rate) || rate < 0 || rate > 28) {
        errors.push({ field: 'gstRate', message: 'GST rate must be between 0 and 28' });
      }
    }

    return errors.length > 0 ? errors : null;
  },

  create: function(data, userId) {
    return {
      id: UID(),
      clientCode: 'CLI-' + Date.now().toString(36).toUpperCase(),
      name: data.name.trim(),
      contactPerson: data.contactPerson.trim(),
      phone: data.phone.trim(),
      phone2: (data.phone2 || '').trim(),
      email: (data.email || '').trim().toLowerCase(),
      website: (data.website || '').trim(),
      address: data.address || '',
      city: data.city || '',
      state: data.state || '',
      pincode: data.pincode || '',
      gstNumber: (data.gstNumber || '').toUpperCase(),
      panNumber: (data.panNumber || '').toUpperCase(),
      billingAddress: data.billingAddress || data.address || '',
      billingCycle: data.billingCycle || 'monthly',
      paymentTerms: data.paymentTerms || 'net_30',
      contractStartDate: data.contractStartDate || null,
      contractEndDate: data.contractEndDate || null,
      ratePerGuard: parseFloat(data.ratePerGuard) || 0,
      gstRate: parseFloat(data.gstRate) || 18,
      discount: parseFloat(data.discount) || 0,
      notes: data.notes || '',
      status: 'active',
      sites: [],
      totalBilled: 0,
      totalPaid: 0,
      outstandingAmount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: userId
    };
  },

  isContractActive: function(client) {
    if (!client.contractEndDate) return true;
    return new Date(client.contractEndDate) >= new Date();
  },

  getDaysUntilExpiry: function(client) {
    if (!client.contractEndDate) return null;
    var diff = new Date(client.contractEndDate) - new Date();
    return Math.ceil(diff / (24 * 60 * 60 * 1000));
  },

  calculateGST: function(client, amount) {
    var rate = client.gstRate || 18;
    return {
      cgst: Math.round((amount * rate / 200) * 100) / 100,
      sgst: Math.round((amount * rate / 200) * 100) / 100,
      total: Math.round((amount * rate / 100) * 100) / 100
    };
  }
};

module.exports = ClientModel;
