'use strict';

// =================================================================
// Test Suite — Guards API
// =================================================================

var assert = require('assert');

describe('Guards API', function() {
  var authToken = null;
  var createdGuardId = null;

  before(function(done) {
    // Login to get token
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

  describe('POST /api/guards', function() {
    it('should create a new guard', function(done) {
      var http = require('http');
      var postData = JSON.stringify({
        firstName: 'Test',
        lastName: 'Guard',
        phone: '9876543210',
        dateOfJoining: '2024-01-15',
        designation: 'Security Guard',
        city: 'Delhi'
      });
      var options = { hostname: 'localhost', port: 3999, path: '/api/guards', method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken, 'Content-Length': postData.length } };
      var req = http.request(options, function(res) {
        assert.strictEqual(res.statusCode, 201);
        var body = '';
        res.on('data', function(chunk) { body += chunk; });
        res.on('end', function() {
          var data = JSON.parse(body);
          assert.strictEqual(data.success, true);
          assert.ok(data.data.id);
          assert.strictEqual(data.data.firstName, 'Test');
          createdGuardId = data.data.id;
          done();
        });
      });
      req.write(postData);
      req.end();
    });

    it('should reject guard without required fields', function(done) {
      var http = require('http');
      var postData = JSON.stringify({ firstName: 'Incomplete' });
      var options = { hostname: 'localhost', port: 3999, path: '/api/guards', method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken, 'Content-Length': postData.length } };
      var req = http.request(options, function(res) {
        assert.strictEqual(res.statusCode, 400);
        done();
      });
      req.write(postData);
      req.end();
    });
  });

  describe('GET /api/guards', function() {
    it('should list guards with pagination', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/guards?page=1&limit=10', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        assert.strictEqual(res.statusCode, 200);
        var body = '';
        res.on('data', function(chunk) { body += chunk; });
        res.on('end', function() {
          var data = JSON.parse(body);
          assert.strictEqual(data.success, true);
          assert.ok(Array.isArray(data.data));
          assert.ok(data.pagination);
          done();
        });
      });
      req.end();
    });
  });

  describe('GET /api/guards/:id', function() {
    it('should get guard by ID', function(done) {
      if (!createdGuardId) return done();
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/guards/' + createdGuardId, method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        assert.strictEqual(res.statusCode, 200);
        var body = '';
        res.on('data', function(chunk) { body += chunk; });
        res.on('end', function() {
          var data = JSON.parse(body);
          assert.strictEqual(data.success, true);
          assert.strictEqual(data.data.id, createdGuardId);
          done();
        });
      });
      req.end();
    });

    it('should return 404 for non-existent guard', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/guards/nonexistent', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        assert.strictEqual(res.statusCode, 404);
        done();
      });
      req.end();
    });
  });

  describe('PUT /api/guards/:id', function() {
    it('should update guard', function(done) {
      if (!createdGuardId) return done();
      var http = require('http');
      var postData = JSON.stringify({ firstName: 'Updated', city: 'Mumbai' });
      var options = { hostname: 'localhost', port: 3999, path: '/api/guards/' + createdGuardId, method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken, 'Content-Length': postData.length } };
      var req = http.request(options, function(res) {
        assert.strictEqual(res.statusCode, 200);
        done();
      });
      req.write(postData);
      req.end();
    });
  });

  describe('GET /api/guards/stats', function() {
    it('should return guard statistics', function(done) {
      var http = require('http');
      var options = { hostname: 'localhost', port: 3999, path: '/api/guards/stats', method: 'GET', headers: { 'Authorization': 'Bearer ' + authToken } };
      var req = http.request(options, function(res) {
        assert.strictEqual(res.statusCode, 200);
        var body = '';
        res.on('data', function(chunk) { body += chunk; });
        res.on('end', function() {
          var data = JSON.parse(body);
          assert.strictEqual(data.success, true);
          assert.ok(data.data.total !== undefined);
          done();
        });
      });
      req.end();
    });
  });
});
