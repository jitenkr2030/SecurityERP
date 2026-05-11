'use strict';

// =================================================================
// Security ERP — WebSocket Client Manager
// =================================================================

var WS = {
  connection: null,
  reconnectAttempts: 0,
  maxReconnectAttempts: 10,
  reconnectDelay: 3000,
  listeners: {},
  isConnected: false,

  connect: function() {
    var self = this;
    var token = localStorage.getItem('auth_token');
    if (!token) return;

    var protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    var url = protocol + '//' + window.location.host;

    try {
      self.connection = new WebSocket(url);

      self.connection.onopen = function() {
        console.log('[WS] Connected');
        self.isConnected = true;
        self.reconnectAttempts = 0;
        self.send({ type: 'auth', token: token });
        self.emit('connected');
      };

      self.connection.onmessage = function(event) {
        try {
          var data = JSON.parse(event.data);
          self.handleMessage(data);
        } catch (e) {
          console.error('[WS] Message parse error:', e);
        }
      };

      self.connection.onclose = function(event) {
        console.log('[WS] Disconnected:', event.code, event.reason);
        self.isConnected = false;
        self.emit('disconnected');
        self.attemptReconnect();
      };

      self.connection.onerror = function(error) {
        console.error('[WS] Error:', error);
        self.emit('error', error);
      };
    } catch (e) {
      console.error('[WS] Connection failed:', e);
    }
  },

  send: function(data) {
    if (this.connection && this.connection.readyState === WebSocket.OPEN) {
      this.connection.send(JSON.stringify(data));
      return true;
    }
    return false;
  },

  handleMessage: function(data) {
    this.emit(data.type, data);
    this.emit('message', data);

    // Handle specific message types
    switch (data.type) {
      case 'auth_success':
        console.log('[WS] Authenticated as', data.role);
        break;
      case 'auth_failed':
        console.warn('[WS] Auth failed:', data.message);
        break;
      case 'subscribed':
        console.log('[WS] Subscribed to room:', data.room);
        break;
      case 'pong':
        // Connection alive
        break;
    }
  },

  on: function(event, callback) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  },

  off: function(event, callback) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(function(cb) { return cb !== callback; });
  },

  emit: function(event, data) {
    var callbacks = this.listeners[event];
    if (!callbacks) return;
    callbacks.forEach(function(callback) {
      try { callback(data); } catch (e) { console.error('[WS] Listener error:', e); }
    });
  },

  subscribe: function(room) {
    return this.send({ type: 'subscribe', room: room });
  },

  unsubscribe: function(room) {
    return this.send({ type: 'unsubscribe', room: room });
  },

  sendLocation: function(latitude, longitude, accuracy, battery) {
    return this.send({
      type: 'guard_location',
      latitude: latitude,
      longitude: longitude,
      accuracy: accuracy,
      battery: battery
    });
  },

  sendSOS: function(latitude, longitude, message) {
    return this.send({
      type: 'sos',
      latitude: latitude,
      longitude: longitude,
      message: message || 'Emergency SOS'
    });
  },

  sendPatrolUpdate: function(patrolId, checkpointId, status) {
    return this.send({
      type: 'patrol_update',
      patrolId: patrolId,
      checkpointId: checkpointId,
      status: status
    });
  },

  ping: function() {
    return this.send({ type: 'ping' });
  },

  attemptReconnect: function() {
    var self = this;
    if (self.reconnectAttempts >= self.maxReconnectAttempts) {
      console.log('[WS] Max reconnect attempts reached');
      self.emit('reconnect_failed');
      return;
    }

    self.reconnectAttempts++;
    var delay = self.reconnectDelay * Math.min(self.reconnectAttempts, 5);

    console.log('[WS] Reconnecting in ' + delay + 'ms (attempt ' + self.reconnectAttempts + ')');

    setTimeout(function() {
      self.connect();
    }, delay);
  },

  disconnect: function() {
    this.maxReconnectAttempts = 0;
    if (this.connection) {
      this.connection.close();
    }
  }
};

// Start keepalive ping
setInterval(function() {
  if (WS.isConnected) WS.ping();
}, 30000);
