
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const crypto = require('crypto');

function parsePort(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : 10000;
}

const PORT = parsePort(process.env.PORT);
const MAX_PLAYERS = 8;
const MAX_CONNECTIONS = 200;
const MAX_ROOMS = 100;
const MAX_SCORES = 32;
const RATE_LIMIT_MAX = 40;
const RATE_LIMIT_WINDOW_MS = 1000;
const HEARTBEAT_INTERVAL_MS = 30000;

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? new Set(process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean))
  : null;

const SCORE_KEY_RE = /^[a-z0-9_]{1,24}$/;
const UNSAFE_NAME_CHARS = /[<>]|[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "connect-src 'self' ws: wss:",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'"
  ].join('; ')
};

const staticRoutes = new Map([
  ['/', {file: 'index.html', type: 'text/html; charset=utf-8'}],
  ['/index.html', {file: 'index.html', type: 'text/html; charset=utf-8'}],
  ['/rally.html', {file: 'rally.html', type: 'text/html; charset=utf-8'}],
  ['/three.r169.min.js', {file: 'three.r169.min.js', type: 'application/javascript; charset=utf-8'}],
  ['/ds3d.js', {file: 'ds3d.js', type: 'application/javascript; charset=utf-8'}],
  ['/manifest.webmanifest', {file: 'manifest.webmanifest', type: 'application/manifest+json; charset=utf-8'}],
  ['/sw.js', {file: 'sw.js', type: 'application/javascript; charset=utf-8'}],
  ['/icon.svg', {file: 'icon.svg', type: 'image/svg+xml; charset=utf-8'}]
]);

const staticCache = new Map();
for (const route of staticRoutes.values()) {
  if (staticCache.has(route.file)) continue;
  try {
    staticCache.set(route.file, fs.readFileSync(path.join(__dirname, route.file)));
  } catch (err) {
    console.error(`Failed to preload ${route.file}:`, err.message);
  }
}

const rooms = new Map();
const peers = new Map();

function writeResponse(res, status, headers, body, isHead) {
  const merged = {...SECURITY_HEADERS, ...headers};
  if (body !== undefined && body !== null && !('Content-Length' in merged)) {
    merged['Content-Length'] = Buffer.byteLength(body);
  }
  res.writeHead(status, merged);
  res.end(isHead ? undefined : body);
}

const server = http.createServer((req, res) => {
  const isHead = req.method === 'HEAD';
  if (req.method !== 'GET' && !isHead) {
    return writeResponse(
      res,
      405,
      {'Allow': 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8'},
      'Method not allowed',
      false
    );
  }

  let pathname;
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    return writeResponse(res, 400, {'Content-Type': 'text/plain; charset=utf-8'}, 'Bad request', isHead);
  }

  if (pathname === '/health') {
    const body = JSON.stringify({ok: true, rooms: rooms.size});
    return writeResponse(res, 200, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}, body, isHead);
  }

  const route = staticRoutes.get(pathname);
  if (!route) {
    return writeResponse(res, 404, {'Content-Type': 'text/plain; charset=utf-8'}, 'Not found', isHead);
  }

  const cached = staticCache.get(route.file);
  if (cached) {
    return writeResponse(res, 200, {'Content-Type': route.type, 'Cache-Control': 'no-cache'}, cached, isHead);
  }

  const file = path.join(__dirname, route.file);
  fs.readFile(file, (err, data) => {
    if (err) {
      return writeResponse(
        res,
        500,
        {'Content-Type': 'text/plain; charset=utf-8'},
        route.file + ' could not be loaded',
        isHead
      );
    }

    staticCache.set(route.file, data);
    writeResponse(res, 200, {'Content-Type': route.type, 'Cache-Control': 'no-cache'}, data, isHead);
  });
});

server.on('error', err => {
  console.error('HTTP server error:', err);
});

function send(ws, obj) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      // Ignore send errors on closing sockets.
    }
  }
}

function sanitizeScores(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= MAX_SCORES) break;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) continue;
    if (!SCORE_KEY_RE.test(k)) continue;
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = Math.min(v, 1e9);
    count += 1;
  }
  return out;
}

function snapshot(room) {
  return [...room.values()].map(p => ({
    peer: p.id,
    presence: p.presence || {name: p.name, s: {}}
  }));
}

function broadcastPeers(room) {
  const peersList = snapshot(room);
  for (const p of room.values()) {
    send(p.ws, {type: 'peers', peers: peersList});
  }
}

function leaveRoom(p) {
  const code = p.room;
  if (!code) return;
  const room = rooms.get(code);
  p.room = null;
  if (room) {
    room.delete(p.id);
    if (room.size) broadcastPeers(room);
    else rooms.delete(code);
  }
}

function remove(ws) {
  const p = peers.get(ws);
  if (!p) return;
  peers.delete(ws);
  leaveRoom(p);
}

const wss = new WebSocket.Server({
  server,
  maxPayload: 256 * 1024,
  verifyClient: (info, cb) => {
    if (peers.size >= MAX_CONNECTIONS) {
      return cb(false, 503, 'Server busy');
    }
    if (ALLOWED_ORIGINS && ALLOWED_ORIGINS.size > 0 && info.origin) {
      if (!ALLOWED_ORIGINS.has(info.origin)) {
        return cb(false, 403, 'Origin not allowed');
      }
    }
    cb(true);
  }
});

wss.on('error', err => {
  console.error('WebSocket server error:', err);
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      remove(ws);
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      remove(ws);
      ws.terminate();
    }
  }
}, HEARTBEAT_INTERVAL_MS);

wss.on('close', () => {
  clearInterval(heartbeat);
});

wss.on('connection', ws => {
  if (peers.size >= MAX_CONNECTIONS) {
    ws.close(1013, 'Server busy');
    return;
  }

  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  const p = {
    id: crypto.randomBytes(8).toString('hex'),
    ws,
    room: null,
    name: 'Player',
    presence: null,
    rateStart: Date.now(),
    rateCount: 0
  };

  peers.set(ws, p);
  send(ws, {type: 'welcome', peer: p.id});

  ws.on('message', raw => {
    const now = Date.now();
    if (now - p.rateStart >= RATE_LIMIT_WINDOW_MS) {
      p.rateStart = now;
      p.rateCount = 0;
    }
    p.rateCount += 1;
    if (p.rateCount > RATE_LIMIT_MAX) {
      if (p.rateCount === RATE_LIMIT_MAX + 1) {
        send(ws, {type: 'error', message: 'Rate limit exceeded. Slow down.'});
      }
      return;
    }

    let m;
    try {
      m = JSON.parse(raw.toString());
    } catch {
      return send(ws, {type: 'error', message: 'Invalid message format.'});
    }

    if (!m || typeof m !== 'object' || Array.isArray(m)) {
      return send(ws, {type: 'error', message: 'Invalid message format.'});
    }

    if (m.type === 'join') {
      if (typeof m.room !== 'string') {
        return send(ws, {type: 'error', message: 'Invalid room code.'});
      }
      const rawCode = m.room.trim().toUpperCase();
      const code = rawCode.replace(/[^A-Z0-9_-]/g, '');

      if (!code || code !== rawCode || code.length > 32) {
        return send(ws, {type: 'error', message: 'Invalid room code. Use only letters, numbers, - or _.'});
      }

      const targetRoom = rooms.get(code);
      if (!targetRoom && rooms.size >= MAX_ROOMS) {
        return send(ws, {type: 'error', message: 'Maximum room limit reached. Try again later.'});
      }
      if (targetRoom && targetRoom.size >= MAX_PLAYERS && p.room !== code) {
        return send(ws, {type: 'error', message: 'Room is full (maximum 8 players).'});
      }

      if (p.room && p.room !== code) leaveRoom(p);

      let room = rooms.get(code);
      if (!room) {
        room = new Map();
        rooms.set(code, room);
      }

      const sameRoom = p.room === code;
      p.room = code;
      const rawName = typeof m.name === 'string' ? m.name : 'Player';
      p.name = rawName.replace(UNSAFE_NAME_CHARS, '').trim().slice(0, 24) || 'Player';
      p.presence = {name: p.name, s: sameRoom && p.presence ? sanitizeScores(p.presence.s) : {}};
      room.set(p.id, p);
      broadcastPeers(room);
      return;
    }

    if (!p.room) {
      return send(ws, {type: 'error', message: 'Join a room first.'});
    }

    const room = rooms.get(p.room);
    if (!room) return;

    if (m.type === 'presence') {
      const incoming = m.presence && typeof m.presence === 'object' && !Array.isArray(m.presence)
        ? m.presence
        : {};
      const scores = sanitizeScores(incoming.s);
      p.presence = {name: p.name, s: scores};
      broadcastPeers(room);
      return;
    }

    if (m.type === 'event') {
      if (typeof m.name !== 'string') return;
      const eventName = m.name.slice(0, 40);
      if (!eventName) return;

      const payload = {
        type: 'event',
        peer: p.id,
        name: eventName,
        data: m.data
      };

      if (eventName === 'rtc') {
        if (m.data && typeof m.data === 'object' && typeof m.data.to === 'string') {
          const target = room.get(m.data.to);
          if (target && target.id !== p.id) {
            send(target.ws, payload);
          }
          return;
        }
        for (const other of room.values()) {
          if (other.id !== p.id) send(other.ws, payload);
        }
        return;
      }

      for (const other of room.values()) {
        send(other.ws, payload);
      }
    }
  });

  ws.on('close', () => remove(ws));
  ws.on('error', () => remove(ws));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Digital Swami website running on port ${PORT}`);
});
