'use strict';

// =================================================================
// Billing API — Invoice Generation & Payment Tracking
// =================================================================

exports.install = function() {
  F.route('/api/billing', api_list, ['authorize']);
  F.route('/api/billing/generate', api_generate, ['authorize', 'post']);
  F.route('/api/billing/{id}', api_get, ['authorize']);
  F.route('/api/billing/{id}', api_update, ['authorize', 'put']);
  F.route('/api/billing/{id}/send', api_send, ['authorize', 'put']);
  F.route('/api/billing/{id}/payment', api_record_payment, ['authorize', 'post']);
  F.route('/api/billing/{id}/cancel', api_cancel, ['authorize', 'put']);
  F.route('/api/billing/{id}/invoice', api_invoice_data, ['authorize']);
  F.route('/api/billing/overdue', api_overdue, ['authorize']);
  F.route('/api/billing/summary', api_summary, ['authorize']);
  F.route('/api/billing/stats', api_stats, ['authorize']);
};

function api_list() {
  var self = this;
  var pagination = PAGINATE(self.query);
  var findQuery = NOSQL('billing').find();

  if (self.query.clientId) findQuery.where('clientId', self.query.clientId);
  if (self.query.status) findQuery.where('status', self.query.status);
  if (self.query.month) findQuery.where('billingMonth', self.query.month);

  findQuery.sort('createdAt', true);

  findQuery.callback(function(err, bills) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch billing', 500);
    var total = bills.length;
    var paginated = bills.slice(pagination.skip, pagination.skip + pagination.limit);
    PAGINATED_RESPONSE(self.res, paginated, total, pagination.page, pagination.limit);
  });
}

function api_generate() {
  var self = this;
  var body = self.body;

  if (!body.clientId || !body.billingMonth) {
    return ERROR_RESPONSE(self.res, 'Client ID and billing month are required', 400);
  }

  NOSQL('clients').one().where('id', body.clientId).callback(function(err, client) {
    if (err || !client) return ERROR_RESPONSE(self.res, 'Client not found', 404);

    // Get all sites for this client
    NOSQL('sites').find().where('clientId', body.clientId).where('status', 'active').callback(function(err, sites) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch sites', 500);

      var billingMonth = body.billingMonth;
      var monthStart = billingMonth + '-01';
      var monthEnd = billingMonth + '-31';
      var lineItems = [];
      var totalAmount = 0;
      var sitesProcessed = 0;

      if (sites.length === 0) {
        return ERROR_RESPONSE(self.res, 'No active sites found for this client', 400);
      }

      sites.forEach(function(site) {
        // Count guard days worked at this site
        NOSQL('attendance').find().where('siteId', site.id).where('date', '>=', monthStart).where('date', '<=', monthEnd).callback(function(err, attendance) {
          var guardDays = attendance ? attendance.filter(function(a) {
            return a.status === 'present' || a.status === 'late';
          }).length : 0;

          var ratePerGuardPerDay = client.ratePerGuard || site.ratePerGuard || 500;
          var lineTotal = guardDays * ratePerGuardPerDay;
          totalAmount += lineTotal;

          lineItems.push({
            siteId: site.id,
            siteName: site.name,
            guardDays: guardDays,
            ratePerGuardPerDay: ratePerGuardPerDay,
            lineTotal: lineTotal
          });

          sitesProcessed++;
          if (sitesProcessed === sites.length) {
            finalizeBilling(self, client, billingMonth, lineItems, totalAmount, body);
          }
        });
      });
    });
  });
}

function finalizeBilling(self, client, billingMonth, lineItems, totalAmount, body) {
  var gstRate = client.gstRate || 18;
  var gstAmount = Math.round(totalAmount * gstRate / 100);
  var grandTotal = totalAmount + gstAmount;

  var now = new Date();
  var dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + (client.paymentTerms === 'net_15' ? 15 : client.paymentTerms === 'net_60' ? 60 : 30));

  var billing = {
    id: UID(),
    invoiceNumber: 'INV-' + billingMonth.replace('-', '') + '-' + Date.now().toString(36).toUpperCase(),
    clientId: client.id,
    clientName: client.name,
    clientGST: client.gstNumber,
    clientAddress: client.billingAddress || client.address,
    billingMonth: billingMonth,
    lineItems: lineItems,
    subtotal: totalAmount,
    gstRate: gstRate,
    cgst: Math.round(gstAmount / 2),
    sgst: Math.round(gstAmount / 2),
    igst: 0,
    gstAmount: gstAmount,
    discount: body.discount || 0,
    adjustment: body.adjustment || 0,
    grandTotal: grandTotal,
    amountPaid: 0,
    balance: grandTotal,
    currency: 'INR',
    status: CONSTANTS.BILLING_STATUS.GENERATED,
    dueDate: dueDate.toISOString().split('T')[0],
    payments: [],
    notes: body.notes || '',
    terms: body.terms || 'Payment due within 30 days of invoice date.',
    generatedBy: self.req.user.id,
    generatedByName: self.req.user.name,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  };

  NOSQL('billing').insert(billing).callback(function(err) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to generate billing', 500);

    // Update client billing totals
    NOSQL('clients').update(function(doc) {
      doc.totalBilled = (doc.totalBilled || 0) + grandTotal;
      doc.outstandingAmount = (doc.outstandingAmount || 0) + grandTotal;
      doc.updatedAt = new Date().toISOString();
      return doc;
    }).where('id', client.id).callback(function() {});

    F.logger.info('Invoice generated: ' + billing.invoiceNumber + ' for ' + client.name + ' | Amount: ' + grandTotal);
    SUCCESS_RESPONSE(self.res, billing, 'Invoice generated', 201);
  });
}

function api_get(id) {
  var self = this;
  NOSQL('billing').one().where('id', id).callback(function(err, bill) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch invoice', 500);
    if (!bill) return ERROR_RESPONSE(self.res, 'Invoice not found', 404);
    SUCCESS_RESPONSE(self.res, bill);
  });
}

function api_update(id) {
  var self = this;
  var body = self.body;

  var allowedFields = ['notes', 'terms', 'discount', 'adjustment'];
  var update = { updatedAt: new Date().toISOString() };

  allowedFields.forEach(function(field) {
    if (body[field] !== undefined) update[field] = body[field];
  });

  NOSQL('billing').modify(update).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Invoice not found', 404);
    SUCCESS_RESPONSE(self.res, update, 'Invoice updated');
  });
}

function api_send(id) {
  var self = this;
  NOSQL('billing').modify({
    status: CONSTANTS.BILLING_STATUS.SENT,
    sentAt: new Date().toISOString(),
    sentBy: self.req.user.id,
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Invoice not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Invoice marked as sent');
  });
}

function api_record_payment(id) {
  var self = this;
  var body = self.body;

  if (!body.amount || !body.paymentMode) {
    return ERROR_RESPONSE(self.res, 'Amount and payment mode are required', 400);
  }

  NOSQL('billing').one().where('id', id).callback(function(err, bill) {
    if (err || !bill) return ERROR_RESPONSE(self.res, 'Invoice not found', 404);

    var payment = {
      id: UID(),
      amount: parseFloat(body.amount),
      paymentMode: body.paymentMode,
      reference: body.reference || '',
      date: body.date || new Date().toISOString().split('T')[0],
      notes: body.notes || '',
      recordedBy: self.req.user.id,
      recordedAt: new Date().toISOString()
    };

    var payments = bill.payments || [];
    payments.push(payment);

    var totalPaid = payments.reduce(function(sum, p) { return sum + p.amount; }, 0);
    var balance = bill.grandTotal - totalPaid;
    var status = balance <= 0 ? CONSTANTS.BILLING_STATUS.PAID :
                 totalPaid > 0 ? CONSTANTS.BILLING_STATUS.PARTIALLY_PAID : bill.status;

    NOSQL('billing').modify({
      payments: payments,
      amountPaid: totalPaid,
      balance: Math.max(0, balance),
      status: status,
      updatedAt: new Date().toISOString()
    }).where('id', id).callback(function(err) {
      if (err) return ERROR_RESPONSE(self.res, 'Failed to record payment', 500);

      // Update client totals
      NOSQL('clients').update(function(doc) {
        doc.totalPaid = (doc.totalPaid || 0) + payment.amount;
        doc.outstandingAmount = Math.max(0, (doc.outstandingAmount || 0) - payment.amount);
        doc.updatedAt = new Date().toISOString();
        return doc;
      }).where('id', bill.clientId).callback(function() {});

      SUCCESS_RESPONSE(self.res, { payment: payment, totalPaid: totalPaid, balance: Math.max(0, balance), status: status }, 'Payment recorded');
    });
  });
}

function api_cancel(id) {
  var self = this;
  NOSQL('billing').modify({
    status: CONSTANTS.BILLING_STATUS.CANCELLED,
    cancelledBy: self.req.user.id,
    cancelledAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }).where('id', id).callback(function(err, count) {
    if (err || !count) return ERROR_RESPONSE(self.res, 'Invoice not found', 404);
    SUCCESS_RESPONSE(self.res, null, 'Invoice cancelled');
  });
}

function api_invoice_data(id) {
  var self = this;
  NOSQL('billing').one().where('id', id).callback(function(err, bill) {
    if (err || !bill) return ERROR_RESPONSE(self.res, 'Invoice not found', 404);

    SUCCESS_RESPONSE(self.res, {
      company: {
        name: CONF('company-name'),
        address: CONF('company-address'),
        gstin: CONF('company-gstin'),
        phone: CONF('company-phone'),
        email: CONF('company-email')
      },
      invoice: bill
    });
  });
}

function api_overdue() {
  var self = this;
  var today = new Date().toISOString().split('T')[0];

  NOSQL('billing').find().or(function(q) {
    q.where('status', CONSTANTS.BILLING_STATUS.SENT);
    q.where('status', CONSTANTS.BILLING_STATUS.PARTIALLY_PAID);
  }).where('dueDate', '<', today).callback(function(err, bills) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch overdue bills', 500);

    // Mark as overdue
    bills.forEach(function(bill) {
      NOSQL('billing').modify({
        status: CONSTANTS.BILLING_STATUS.OVERDUE,
        updatedAt: new Date().toISOString()
      }).where('id', bill.id).callback(function() {});
    });

    SUCCESS_RESPONSE(self.res, {
      total: bills.length,
      totalAmount: bills.reduce(function(s, b) { return s + (b.balance || 0); }, 0),
      invoices: bills
    });
  });
}

function api_summary() {
  var self = this;
  var month = self.query.month || new Date().toISOString().substring(0, 7);

  NOSQL('billing').find().where('billingMonth', month).callback(function(err, bills) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch summary', 500);

    var summary = {
      month: month,
      totalInvoices: bills.length,
      totalBilled: bills.reduce(function(s, b) { return s + (b.grandTotal || 0); }, 0),
      totalCollected: bills.reduce(function(s, b) { return s + (b.amountPaid || 0); }, 0),
      totalOutstanding: bills.reduce(function(s, b) { return s + (b.balance || 0); }, 0),
      byStatus: {
        generated: bills.filter(function(b) { return b.status === 'generated'; }).length,
        sent: bills.filter(function(b) { return b.status === 'sent'; }).length,
        paid: bills.filter(function(b) { return b.status === 'paid'; }).length,
        partial: bills.filter(function(b) { return b.status === 'partially_paid'; }).length,
        overdue: bills.filter(function(b) { return b.status === 'overdue'; }).length,
        cancelled: bills.filter(function(b) { return b.status === 'cancelled'; }).length
      }
    };

    SUCCESS_RESPONSE(self.res, summary);
  });
}

function api_stats() {
  var self = this;

  NOSQL('billing').find().callback(function(err, bills) {
    if (err) return ERROR_RESPONSE(self.res, 'Failed to fetch stats', 500);

    var stats = {
      totalInvoices: bills.length,
      totalBilled: bills.reduce(function(s, b) { return s + (b.grandTotal || 0); }, 0),
      totalCollected: bills.reduce(function(s, b) { return s + (b.amountPaid || 0); }, 0),
      totalOutstanding: bills.reduce(function(s, b) { return s + (b.balance || 0); }, 0),
      collectionRate: 0,
      overdueInvoices: bills.filter(function(b) { return b.status === 'overdue'; }).length,
      overdueAmount: bills.filter(function(b) { return b.status === 'overdue'; }).reduce(function(s, b) { return s + (b.balance || 0); }, 0)
    };

    if (stats.totalBilled > 0) {
      stats.collectionRate = Math.round((stats.totalCollected / stats.totalBilled) * 100);
    }

    SUCCESS_RESPONSE(self.res, stats);
  });
}
