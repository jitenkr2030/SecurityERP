'use strict';

// =================================================================
// WebSocket — Real-Time Communication Layer
// =================================================================

const jwt = require('jsonwebtoken');

const connectedClients = new Map();
const roomSubscriptions = new Map();

// --- Initialize WebSocket ---
WEBSOCKET_INIT = function() {

  F.on('websocket', function(client) {

    client.on('open', function() {
      F.logger.info(`WebSocket client connected: ${client.id}`);
    });

    client.on('message', function(msg) {
      try {
        const data = JSON.parse(msg);
        handleWebSocketMessage(client, data);
      } catch (e) {
        client.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }));
      }
    });

    client.on('close', function() {
      handleClientDisconnect(client);
      F.logger.info(`WebSocket client disconnected: ${client.id}`);
    });

    client.on('error', function(err) {
      F.logger.error(`WebSocket error for ${client.id}: ${err.message}`);
    });
  });
};

function handleWebSocketMessage(client, data) {
  switch (data.type) {

    case 'auth':
      authenticateWebSocketClient(client, data.token);
      break;

    case 'subscribe':
      subscribeToRoom(client, data.room);
      break;

    case 'unsubscribe':
      unsubscribeFromRoom(client, data.room);
      break;

    case 'guard_location':
      handleGuardLocationUpdate(client, data);
      break;

    case 'sos':
      handleSOSAlert(client, data);
      break;

    case 'patrol_update':
      handlePatrolUpdate(client, data);
      break;

    case 'ping':
      client.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      break;

    default:
      client.send(JSON.stringify({ type: 'error', message: 'Unknown message type: ' + data.type }));
  }
}

function authenticateWebSocketClient(client, token) {
  try {
    const decoded = jwt.verify(token, CONF('jwt-secret'));
    client.user = decoded;
    connectedClients.set(client.id, {
      userId: decoded.id,
      role: decoded.role,
      name: decoded.name,
      connectedAt: Date.now()
    });

    // Auto-subscribe to role-based rooms
    subscribeToRoom(client, 'global');
    subscribeToRoom(client, 'role_' + decoded.role);

    if (decoded.role === 'guard') {
      subscribeToRoom(client, 'guards');
      if (decoded.siteId) {
        subscribeToRoom(client, 'site_' + decoded.siteId);
      }
    }

    client.send(JSON.stringify({
      type: 'auth_success',
      userId: decoded.id,
      role: decoded.role
    }));

  } catch (err) {
    client.send(JSON.stringify({ type: 'auth_failed', message: 'Invalid or expired token' }));
    client.close();
  }
}

function subscribeToRoom(client, room) {
  if (!roomSubscriptions.has(room)) {
    roomSubscriptions.set(room, new Set());
  }
  roomSubscriptions.get(room).add(client.id);

  if (!client.rooms) client.rooms = new Set();
  client.rooms.add(room);

  client.send(JSON.stringify({ type: 'subscribed', room: room }));
}

function unsubscribeFromRoom(client, room) {
  if (roomSubscriptions.has(room)) {
    roomSubscriptions.get(room).delete(client.id);
  }
  if (client.rooms) {
    client.rooms.delete(room);
  }
  client.send(JSON.stringify({ type: 'unsubscribed', room: room }));
}

function handleClientDisconnect(client) {
  connectedClients.delete(client.id);
  if (client.rooms) {
    client.rooms.forEach(function(room) {
      if (roomSubscriptions.has(room)) {
        roomSubscriptions.get(room).delete(client.id);
      }
    });
  }
}

function handleGuardLocationUpdate(client, data) {
  if (!client.user || client.user.role !== 'guard') return;

  const locationData = {
    type: 'guard_location',
    guardId: client.user.id,
    guardName: client.user.name,
    latitude: data.latitude,
    longitude: data.longitude,
    accuracy: data.accuracy,
    battery: data.battery,
    timestamp: Date.now()
  };

  broadcastToRoom('controlroom', locationData);
  if (client.user.siteId) {
    broadcastToRoom('site_' + client.user.siteId, locationData);
  }
  broadcastToRoom('role_manager', locationData);
}

function handleSOSAlert(client, data) {
  if (!client.user) return;

  const sosData = {
    type: 'sos_alert',
    alertType: CONSTANTS.ALERT_TYPES.SOS,
    priority: CONSTANTS.ALERT_PRIORITY.CRITICAL,
    guardId: client.user.id,
    guardName: client.user.name,
    siteId: data.siteId || client.user.siteId,
    latitude: data.latitude,
    longitude: data.longitude,
    message: data.message || 'SOS Alert - Immediate assistance required',
    timestamp: Date.now()
  };

  broadcastToRoom('global', sosData);
}

function handlePatrolUpdate(client, data) {
  if (!client.user) return;

  broadcastToRoom('controlroom', {
    type: 'patrol_update',
    guardId: client.user.id,
    patrolId: data.patrolId,
    checkpointId: data.checkpointId,
    status: data.status,
    timestamp: Date.now()
  });
}

// --- Broadcast to a room ---
BROADCAST = function(room, data) {
  broadcastToRoom(room, data);
};

function broadcastToRoom(room, data) {
  const subscribers = roomSubscriptions.get(room);
  if (!subscribers) return;

  const message = JSON.stringify(data);
  const framework = F;

  subscribers.forEach(function(clientId) {
    const wsClient = framework.websocket.find(function(c) { return c.id === clientId; });
    if (wsClient) {
      try {
        wsClient.send(message);
      } catch (e) {
        subscribers.delete(clientId);
      }
    }
  });
}

// --- Send to specific user ---
SEND_TO_USER = function(userId, data) {
  connectedClients.forEach(function(info, clientId) {
    if (info.userId === userId) {
      const wsClient = F.websocket.find(function(c) { return c.id === clientId; });
      if (wsClient) {
        try {
          wsClient.send(JSON.stringify(data));
        } catch (e) {
          // Client disconnected
        }
      }
    }
  });
};

// --- Get connected clients count ---
GET_CONNECTED_COUNT = function() {
  return connectedClients.size;
};

// --- Get room subscribers count ---
GET_ROOM_COUNT = function(room) {
  const subs = roomSubscriptions.get(room);
  return subs ? subs.size : 0;
};
