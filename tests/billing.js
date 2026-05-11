'use strict';

describe('Billing API', function() {
  var authToken = null;

  before(function(done) {
    var http = require('http');
    var postData = JSON.stringify({ email: 'admin@securityerp.com', password: 'Admin@123' });
    var options = { hostname: 'localhost', port: 3999, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': postData.length } };
    var req = http.request(options, function(res) {
      var body = '';
      res.on('data', function(chunk) { body += chunk; });
      res.on('end', function() { var data = JSON.parse(body); authToken = data.data ? data.data.token : null; done(); });
    });
    req.write(postData);
    req.end();
  });

  describe('GET /api/billing', function() {
    it('should list billing records', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/billing', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        require('assert').strictEqual(res.statusCode, 200);
        done();
      });
      req.end();
    });
  });

  describe('GET /api/billing/stats', function() {
    it('should return billing statistics', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/billing/stats', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        require('assert').strictEqual(res.statusCode, 200);
        done();
      });
      req.end();
    });
  });
});
