'use strict';

// =================================================================
// Billing Model — Billing & Invoice Business Logic
// =================================================================

const BillingModel = {

  TABLE: 'billing',
  STATUS: CONSTANTS.BILLING_STATUS,
  PAYMENT_MODE: CONSTANTS.PAYMENT_MODE,

  validate: function(data) {
    var errors = [];

    if (!data.clientId) errors.push({ field: 'clientId', message: 'Client ID is required' });
    if (!data.billingMonth || !/^\d{4}-\d{2}$/.test(data.billingMonth)) {
      errors.push({ field: 'billingMonth', message: 'Billing month is required (YYYY-MM)' });
    }

    return errors.length > 0 ? errors : null;
  },

  generateInvoice: function(client, lineItems, options) {
    var subtotal = lineItems.reduce(function(sum, item) { return sum + item.lineTotal; }, 0);
    var gstRate = client.gstRate || 18;
    var gstAmount = Math.round(subtotal * gstRate / 100);
    var discount = parseFloat(options.discount) || 0;
    var adjustment = parseFloat(options.adjustment) || 0;
    var grandTotal = subtotal + gstAmount - discount + adjustment;

    var now = new Date();
    var dueDays = client.paymentTerms === 'net_15' ? 15 : client.paymentTerms === 'net_60' ? 60 : client.paymentTerms === 'net_45' ? 45 : 30;
    var dueDate = new Date(now);
    dueDate.setDate(dueDate.getDate() + dueDays);

    return {
      id: UID(),
      invoiceNumber: 'INV-' + options.billingMonth.replace('-', '') + '-' + Date.now().toString(36).toUpperCase(),
      clientId: client.id,
      clientName: client.name,
      clientGST: client.gstNumber,
      clientAddress: client.billingAddress || client.address,
      billingMonth: options.billingMonth,
      lineItems: lineItems,
      subtotal: Math.round(subtotal),
      gstRate: gstRate,
      cgst: Math.round(gstAmount / 2),
      sgst: Math.round(gstAmount / 2),
      igst: 0,
      gstAmount: Math.round(gstAmount),
      discount: Math.round(discount),
      adjustment: Math.round(adjustment),
      grandTotal: Math.round(grandTotal),
      amountPaid: 0,
      balance: Math.round(grandTotal),
      currency: 'INR',
      status: this.STATUS.GENERATED,
      dueDate: dueDate.toISOString().split('T')[0],
      payments: [],
      notes: options.notes || '',
      terms: options.terms || 'Payment due within ' + dueDays + ' days of invoice date.',
      generatedBy: options.userId,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
  },

  recordPayment: function(bill, paymentData) {
    var payment = {
      id: UID(),
      amount: parseFloat(paymentData.amount),
      paymentMode: paymentData.paymentMode,
      reference: paymentData.reference || '',
      date: paymentData.date || new Date().toISOString().split('T')[0],
      notes: paymentData.notes || '',
      recordedBy: paymentData.userId,
      recordedAt: new Date().toISOString()
    };

    if (!bill.payments) bill.payments = [];
    bill.payments.push(payment);

    bill.amountPaid = bill.payments.reduce(function(sum, p) { return sum + p.amount; }, 0);
    bill.balance = Math.max(0, bill.grandTotal - bill.amountPaid);

    if (bill.balance <= 0) {
      bill.status = this.STATUS.PAID;
    } else if (bill.amountPaid > 0) {
      bill.status = this.STATUS.PARTIALLY_PAID;
    }

    bill.updatedAt = new Date().toISOString();
    return { bill: bill, payment: payment };
  },

  isOverdue: function(bill) {
    if (bill.status === this.STATUS.PAID || bill.status === this.STATUS.CANCELLED) return false;
    if (!bill.dueDate) return false;
    return new Date(bill.dueDate) < new Date();
  },

  getDaysOverdue: function(bill) {
    if (!this.isOverdue(bill)) return 0;
    var diff = new Date() - new Date(bill.dueDate);
    return Math.ceil(diff / (24 * 60 * 60 * 1000));
  },

  getCollectionRate: function(bills) {
    var totalBilled = bills.reduce(function(s, b) { return s + (b.grandTotal || 0); }, 0);
    var totalPaid = bills.reduce(function(s, b) { return s + (b.amountPaid || 0); }, 0);
    return totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;
  },

  getAgingReport: function(bills) {
    var today = new Date();
    var aging = {
      current: 0,
      days30: 0,
      days60: 0,
      days90: 0,
      over90: 0
    };

    bills.forEach(function(bill) {
      if (bill.status === BillingModel.STATUS.PAID || bill.status === BillingModel.STATUS.CANCELLED) return;
      if (!bill.dueDate) { aging.current += bill.balance || 0; return; }

      var daysOverdue = Math.ceil((today - new Date(bill.dueDate)) / (24 * 60 * 60 * 1000));
      var balance = bill.balance || 0;

      if (daysOverdue <= 0) aging.current += balance;
      else if (daysOverdue <= 30) aging.days30 += balance;
      else if (daysOverdue <= 60) aging.days60 += balance;
      else if (daysOverdue <= 90) aging.days90 += balance;
      else aging.over90 += balance;
    });

    return aging;
  }
};

module.exports = BillingModel;
