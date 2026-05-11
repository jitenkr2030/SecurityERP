'use strict';

describe('Payroll API', function() {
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

  describe('GET /api/payroll', function() {
    it('should list payroll records', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/payroll', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        require('assert').strictEqual(res.statusCode, 200);
        done();
      });
      req.end();
    });
  });

  describe('GET /api/payroll/summary', function() {
    it('should return payroll summary', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/payroll/summary', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        require('assert').strictEqual(res.statusCode, 200);
        done();
      });
      req.end();
    });
  });
});
