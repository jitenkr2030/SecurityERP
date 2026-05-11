'use strict';

describe('Attendance API', function() {
  var authToken = null;

  before(function(done) {
    var http = require('http');
    var postData = JSON.stringify({ email: 'admin@securityerp.com', password: 'Admin@123' });
    var options = { hostname: 'localhost', port: 3999, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': postData.length } };
    var req = http.request(options, function(res) {
      var body = '';
      res.on('data', function(chunk) { body += chunk; });
      res.on('end', function() {
        var data = JSON.parse(body);
        authToken = data.data ? data.data.token : null;
        done();
      });
    });
    req.write(postData);
    req.end();
  });

  describe('GET /api/attendance', function() {
    it('should list attendance records', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/attendance?page=1&limit=10', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        var body = '';
        res.on('data', function(chunk) { body += chunk; });
        res.on('end', function() {
          var data = JSON.parse(body);
          if (data.success !== undefined) {
            require('assert').strictEqual(data.success, true);
          }
          done();
        });
      });
      req.end();
    });
  });

  describe('GET /api/attendance/today', function() {
    it('should return today attendance summary', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/attendance/today', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        require('assert').strictEqual(res.statusCode, 200);
        done();
      });
      req.end();
    });
  });

  describe('GET /api/attendance/summary', function() {
    it('should return monthly attendance summary', function(done) {
      var http = require('http');
      var month = new Date().toISOString().substring(0, 7);
      var options = { hostname: 'localhost', port: 3999, path: '/api/attendance/summary?month=' + month, method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        require('assert').strictEqual(res.statusCode, 200);
        done();
      });
      req.end();
    });
  });
});
