/* Impostor 3D game server: rooms, login with Game ID + name + password, live updates,
   and the signalling that lets voice chat connect players' browsers directly.
   Start with: node server.js   (needs: npm install) */
'use strict';
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const { Game, GameError } = require('./public/game.js');

const PORT = process.env.PORT || 3000;
// Comma-separated list of sites allowed to connect, e.g. https://your-site.netlify.app
const ORIGINS = (process.env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean);
const IDLE_MS = 6 * 60 * 60 * 1000;

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_q, r) => r.type('text').send('ok'));
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ORIGINS.includes('*') ? true : ORIGINS },
  pingInterval: 20000, pingTimeout: 25000
});

const env = {
  hash: (pw, salt) => crypto.scryptSync(String(pw), String(salt), 32).toString('hex'),
  rand: (n) => crypto.randomBytes(n).toString('hex'),
  now: () => Date.now()
};
const games = new Map();
const ID_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newId() {
  for (;;) {
    let id = '';
    for (const b of crypto.randomBytes(6)) id += ID_CHARS[b % ID_CHARS.length];
    if (!games.has(id)) return id;
  }
}

/* send every player their own view of the game, at most once per tick */
const dirty = new Set();
function push(game) {
  dirty.add(game.id);
  if (dirty.size === 1) setImmediate(flush);
}
function flush() {
  for (const id of dirty) {
    const game = games.get(id);
    if (!game) continue;
    const fx = game.fx.splice(0);
    for (const s of io.sockets.adapter.rooms.get(id) || []) {
      const sock = io.sockets.sockets.get(s);
      if (!sock) continue;
      sock.emit('state', game.view(sock.data.pid));
      if (fx.length) sock.emit('fx', fx);
    }
  }
  dirty.clear();
}

function socketsOf(gameId, pid) {
  const out = [];
  for (const s of io.sockets.adapter.rooms.get(gameId) || []) {
    const sock = io.sockets.sockets.get(s);
    if (sock && sock.data.pid === pid) out.push(sock);
  }
  return out;
}
function refreshPresence(game, p) {
  const n = socketsOf(game.id, p.id).length;
  p.online = n > 0;
  if (!p.online) { p.lastSeen = Date.now(); if (p.voice) p.voice.on = false; }
}

io.on('connection', (socket) => {
  const safe = (ack, fn) => {
    try { const r = fn(); if (typeof ack === 'function') ack({ ok: true, ...(r || {}) }); }
    catch (e) {
      if (!(e instanceof GameError)) console.error(e);
      if (typeof ack === 'function') ack({ ok: false, error: e instanceof GameError ? e.message : 'Something went wrong on the server.' });
    }
  };
  const current = () => {
    const game = games.get(socket.data.gid);
    const p = game && game.byId(socket.data.pid);
    if (!game || !p) throw new GameError('You are not in a game. Join again.');
    return { game, p };
  };
  const bind = (game, p) => {
    if (socket.data.gid && socket.data.gid !== game.id) {
      const old = games.get(socket.data.gid); socket.leave(socket.data.gid);
      const op = old && old.byId(socket.data.pid); if (op) { refreshPresence(old, op); push(old); }
    }
    socket.data.gid = game.id; socket.data.pid = p.id; socket.join(game.id);
    p.online = true; p.left = false; game.touch();
    return { gameId: game.id, token: p.token, playerId: p.id, name: p.name };
  };

  socket.on('create', (d, ack) => safe(ack, () => {
    const game = new Game(newId(), env);
    const { player } = game.login(d || {});
    games.set(game.id, game);
    const r = bind(game, player); push(game); return r;
  }));

  socket.on('join', (d, ack) => safe(ack, () => {
    const id = String((d && d.gameId) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const game = games.get(id);
    if (!game) throw new GameError('No game with that ID. Check the code, or create a new game.');
    const { player, rejoined } = game.login(d || {});
    const r = bind(game, player); push(game); return { ...r, rejoined };
  }));

  socket.on('resume', (d, ack) => safe(ack, () => {
    const game = games.get(String((d && d.gameId) || '').toUpperCase());
    const p = game && game.byToken(d && d.token);
    if (!p) throw new GameError('That game has ended or your session expired. Log in again.');
    const r = bind(game, p); push(game); return { ...r, rejoined: true };
  }));

  socket.on('act', (d, ack) => safe(ack, () => { const { game, p } = current(); game.act(p, d || {}); push(game); }));
  socket.on('chat', (d, ack) => safe(ack, () => { const { game, p } = current(); game.say(p, d && d.text, d && d.emoji); push(game); }));
  socket.on('leave', (_d, ack) => safe(ack, () => {
    const { game, p } = current();
    socket.leave(game.id); socket.data.gid = null; socket.data.pid = null;
    if (!socketsOf(game.id, p.id).length) game.leave(p);
    push(game);
  }));

  /* voice chat: the server only passes connection messages between two players' browsers */
  socket.on('voice', (d, ack) => safe(ack, () => {
    const { game, p } = current();
    p.voice = { on: !!(d && d.on), muted: !!(d && d.muted) };
    push(game);
  }));
  socket.on('signal', (d) => {
    try {
      const { game, p } = current();
      const to = game.byId(d && d.to);
      if (!to || !p.voice || !p.voice.on) return;
      for (const s of socketsOf(game.id, to.id)) s.emit('signal', { from: p.id, data: d.data });
    } catch {}
  });

  socket.on('disconnect', () => {
    const game = games.get(socket.data.gid);
    const p = game && game.byId(socket.data.pid);
    if (!p) return;
    setTimeout(() => { refreshPresence(game, p); push(game); }, 50);
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [id, game] of games) {
    if (game.tick(now)) push(game);
    const anyone = game.players.some((p) => p.online && !p.bot);
    if (!anyone && now - game.touched > IDLE_MS) games.delete(id);
  }
}, 500);

server.listen(PORT, () => console.log(`Impostor server on http://localhost:${PORT} (allowed sites: ${ORIGINS.join(', ')})`));
