// FriendChat server
// A tiny WebSocket server that handles:
//  - usernames (no passwords, just "claim a name")
//  - fixed text channels (#general, #random) — add more in CHANNELS below
//  - direct messages between two users
//
// Run with: npm install && npm start

const { WebSocketServer } = require('ws');

// Render (and most hosts) assign a port via the PORT env var — fall back
// to 8080 for local testing.
const PORT = process.env.PORT || 8080;
const CHANNELS = ['general', 'random'];

const wss = new WebSocketServer({ port: PORT });

// username -> { ws, username }
const clients = new Map();

function send(ws, obj) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

function broadcastUserList() {
  const users = [...clients.keys()];
  for (const { ws } of clients.values()) {
    send(ws, { type: 'user_list', users, channels: CHANNELS });
  }
}

function broadcastToChannel(channel, payload) {
  for (const { ws } of clients.values()) {
    send(ws, payload);
  }
}

wss.on('connection', (ws) => {
  let username = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return; // ignore malformed messages
    }

    // --- Join / claim a username ---
    if (msg.type === 'join') {
      const wanted = String(msg.username || '').trim().slice(0, 24);
      if (!wanted) {
        return send(ws, { type: 'error', text: 'Username cannot be empty.' });
      }
      if (clients.has(wanted)) {
        return send(ws, { type: 'error', text: 'That username is already taken.' });
      }
      username = wanted;
      clients.set(username, { ws, username });

      send(ws, { type: 'joined', username, channels: CHANNELS });
      broadcastUserList();
      broadcastToChannel('general', {
        type: 'system',
        channel: 'general',
        text: `${username} joined.`,
        timestamp: Date.now(),
      });
      return;
    }

    // Everything below requires being joined first
    if (!username) {
      return send(ws, { type: 'error', text: 'You must join with a username first.' });
    }

    // --- Channel message ---
    if (msg.type === 'channel_message') {
      const channel = CHANNELS.includes(msg.channel) ? msg.channel : 'general';
      const text = String(msg.text || '').slice(0, 2000);
      if (!text) return;
      broadcastToChannel(channel, {
        type: 'channel_message',
        channel,
        from: username,
        text,
        timestamp: Date.now(),
      });
      return;
    }

    // --- Direct message ---
    if (msg.type === 'dm') {
      const to = String(msg.to || '');
      const text = String(msg.text || '').slice(0, 2000);
      if (!text || !clients.has(to)) {
        return send(ws, { type: 'error', text: `User "${to}" is not online.` });
      }
      const payload = {
        type: 'dm',
        from: username,
        to,
        text,
        timestamp: Date.now(),
      };
      send(clients.get(to).ws, payload);
      send(ws, payload); // echo back to sender so their own UI updates
      return;
    }
  });

  ws.on('close', () => {
    if (username && clients.has(username)) {
      clients.delete(username);
      broadcastUserList();
      broadcastToChannel('general', {
        type: 'system',
        channel: 'general',
        text: `${username} left.`,
        timestamp: Date.now(),
      });
    }
  });
});

console.log(`FriendChat server listening on port ${PORT}`);
