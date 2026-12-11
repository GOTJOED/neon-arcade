#!/usr/bin/env node
'use strict';
/*
 * NEON//ARCADE - LAN multiplayer mini-game server
 * Zero dependencies. Requires Node.js 16+.
 *
 *   node server.js            -> asks for a port (Enter = 7500)
 *   node server.js 8080       -> runs on 8080
 *   PORT=9000 node server.js  -> runs on 9000
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');
const crypto = require('crypto');
const GAMES = require('./games');

const DEFAULT_PORT = 7500;
const INDEX_FILE = path.join(__dirname, 'public', 'index.html');
const DISCONNECT_GRACE_MS = 45000;
const MAX_ROOMS = 60;

const clients = new Map(); // cid -> client
const rooms = new Map();   // id  -> room

const BOT_NAMES = ['NULL_PTR', 'GHOST.exe', 'NEON_RAT', 'CHROME_JAW', 'V1RUS', 'BYTE_ME', 'DAEMON', 'ZER0_DAY', 'GLITCH', 'KERNEL', 'SPECTRE', 'HEXA', 'R00TKIT', 'SYNTH', 'CIPHER', 'OVERCLOCK'];
const DIFFS = ['easy', 'medium', 'hard'];
const newId = n => crypto.randomBytes(n).toString('hex');
const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const META = GAMES.list.map(g => ({ id: g.id, name: g.name, icon: g.icon, min: g.min, max: g.max, tag: g.tag, desc: g.desc, how: g.how, rt: !!g.rt }));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/* --------------------------------------------------------------- clients */
function getClient(cid, name) {
  cid = String(cid || '');
  if (!/^[a-z0-9]{6,40}$/i.test(cid)) cid = newId(8);
  let c = clients.get(cid);
  if (!c) {
    c = { cid, name: clean(name, 18) || 'Runner-' + newId(2), res: null, roomId: null, dc: null };
    clients.set(cid, c);
  } else if (name) {
    const n = clean(name, 18); if (n) c.name = n;
  }
  return c;
}
function send(c, obj) {
  if (c && c.res) { try { c.res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { /* ignore */ } }
}
function dropClient(c) {
  leaveRoom(c, true);
  clients.delete(c.cid);
}

/* --------------------------------------------------------------- lobby */
function lobbyList() {
  return [...rooms.values()].map(r => {
    const g = GAMES.map[r.game], host = clients.get(r.host);
    return { id: r.id, name: r.name, game: r.game, gameName: g.name, icon: g.icon, status: r.status, players: r.seats.length, humans: r.seats.filter(s => s.kind === 'human').length, max: g.max, host: host ? host.name : '?', watchers: r.spect.size };
  }).sort((a, b) => (a.status === 'lobby' ? 0 : 1) - (b.status === 'lobby' ? 0 : 1));
}
function pushLobby() {
  const rs = lobbyList();
  for (const c of clients.values()) if (!c.roomId) send(c, { type: 'lobby', rooms: rs });
}

/* --------------------------------------------------------------- rooms */
function sys(r, text) { r.chat.push({ k: 's', t: text, at: Date.now() }); if (r.chat.length > 120) r.chat.shift(); }
function seatOf(r, cid) { return r.seats.findIndex(s => s.kind === 'human' && s.cid === cid); }
function botName(r) {
  const used = new Set(r.seats.map(s => s.name));
  const free = BOT_NAMES.filter(n => !used.has(n));
  return free.length ? free[Math.floor(Math.random() * free.length)] : 'BOT-' + newId(1).toUpperCase();
}
function snapshot(r, cid, withChat) {
  const g = GAMES.map[r.game], you = seatOf(r, cid);
  let view = null, actors = [];
  if (r.state) {
    try { view = g.view(r.state, you); } catch (e) { log('view error', r.game, e); }
    try { actors = r.status === 'playing' ? g.actors(r.state) : []; } catch (e) { /* ignore */ }
  }
  return {
    id: r.id, name: r.name, game: r.game, status: r.status, gid: r.gid, host: r.host === cid, you,
    seats: r.seats.map(s => ({ name: s.name, kind: s.kind, diff: s.diff, host: s.cid === r.host, on: s.kind === 'bot' || !!(clients.get(s.cid) || {}).res })),
    spectators: [...r.spect].map(id => (clients.get(id) || {}).name).filter(Boolean),
    chat: withChat ? r.chat.slice(-60) : null, view, actors
  };
}
function pushRoom(r) {
  if (!r) return;
  const targets = new Set(r.seats.filter(s => s.kind === 'human').map(s => s.cid).concat([...r.spect]));
  const last = r.chat[r.chat.length - 1], ck = r.id + ':' + r.chat.length + ':' + (last ? last.at : 0);
  for (const id of targets) {
    const c = clients.get(id);
    if (!c || !c.res) continue;
    const withChat = c.chatKey !== ck; c.chatKey = ck;
    send(c, { type: 'room', room: snapshot(r, id, withChat) });
  }
}
function stopGame(r) {
  if (r.tickH) { clearInterval(r.tickH); r.tickH = null; }
  for (const k in r.timers) clearTimeout(r.timers[k].h);
  r.timers = {};
}
function deleteRoom(r) { stopGame(r); rooms.delete(r.id); log(`room "${r.name}" closed`); }

function after(r) {
  r.version++;
  let changed = false;
  if (r.state && r.state.over && r.status === 'playing') {
    r.status = 'ended'; stopGame(r); sys(r, 'Game over. ' + r.state.over.text); changed = true;
  }
  pushRoom(r);
  scheduleBots(r);
  if (changed) pushLobby();
}

function scheduleBots(r) {
  if (r.status !== 'playing' || !r.state) return;
  const g = GAMES.map[r.game];
  let actors;
  try { actors = new Set(g.actors(r.state)); } catch (e) { log('actors error', e); return; }
  r.seats.forEach((s, i) => {
    const t = r.timers[i];
    if (s.kind !== 'bot' || !actors.has(i)) { if (t) { clearTimeout(t.h); delete r.timers[i]; } return; }
    const key = g.botKey ? g.botKey(r.state, i) : 'v' + r.version;
    if (t && t.key === key) return;
    if (t) clearTimeout(t.h);
    const delay = g.botDelay ? g.botDelay(r.state, i, s.diff) : 500 + Math.random() * 700;
    r.timers[i] = { key, h: setTimeout(() => { delete r.timers[i]; runBot(r, i); }, delay) };
  });
}
function runBot(r, i) {
  if (r.status !== 'playing' || !rooms.has(r.id)) return;
  const g = GAMES.map[r.game], s = r.seats[i];
  if (!s || s.kind !== 'bot') return;
  try {
    if (!g.actors(r.state).includes(i)) return;
    const a = g.botAct(r.state, i, s.diff);
    const err = g.move(r.state, i, a);
    if (err) log(`bot ${s.name} (${r.game}) rejected: ${err}`, JSON.stringify(a));
  } catch (e) { log('bot error', r.game, e); }
  after(r);
}
function startGame(r) {
  const g = GAMES.map[r.game];
  stopGame(r);
  const players = r.seats.map(s => ({ name: s.name, bot: s.kind === 'bot', diff: s.diff }));
  r.state = g.setup(players);
  r.status = 'playing'; r.gid++;
  sys(r, `${g.name} started with ${players.length} player${players.length > 1 ? 's' : ''}.`);
  if (g.tick) {
    r.tickH = setInterval(() => {
      if (r.status !== 'playing') return;
      let ch = false;
      try { ch = g.tick(r.state, Date.now()); } catch (e) { log('tick error', r.game, e); }
      if (ch) after(r);
    }, g.tickMs || 200);
  }
  log(`room "${r.name}" started ${g.name}`);
  after(r); pushLobby();
}
function leaveRoom(c, silent) {
  const r = rooms.get(c.roomId);
  c.roomId = null;
  if (!r) return;
  r.spect.delete(c.cid);
  const i = seatOf(r, c.cid);
  if (i >= 0) {
    const s = r.seats[i];
    if (r.status === 'lobby') { r.seats.splice(i, 1); sys(r, `${s.name} left.`); }
    else {
      r.seats[i] = { kind: 'bot', diff: 'medium', name: s.name + '·AI' };
      const g = GAMES.map[r.game];
      if (r.state && g.botTakeover) { try { g.botTakeover(r.state, i, 'medium'); } catch (e) { log('takeover error', e); } }
      sys(r, `${s.name} left. An AI took over their seat.`);
    }
  } else if (!silent) sys(r, `${c.name} stopped watching.`);
  const humans = r.seats.filter(s => s.kind === 'human');
  if (r.host === c.cid) {
    const nh = humans[0] ? humans[0].cid : [...r.spect][0];
    if (nh) { r.host = nh; const hc = clients.get(nh); sys(r, `${hc ? hc.name : 'Someone'} is now the host.`); }
  }
  if (!humans.length && !r.spect.size) deleteRoom(r);
  else after(r);
  pushLobby();
}

/* --------------------------------------------------------------- API */
function api(body) {
  const type = body.type;
  if (type === 'hello') {
    const c = getClient(body.cid, body.name);
    if (c.roomId) { const r = rooms.get(c.roomId); const i = r ? seatOf(r, c.cid) : -1; if (r && i >= 0 && r.seats[i].name !== c.name) { r.seats[i].name = c.name; pushRoom(r); } }
    return { ok: true, cid: c.cid, name: c.name, games: META };
  }
  const c = clients.get(String(body.cid || ''));
  if (!c) return { error: 'Session expired. Reload the page.', expired: true };
  const r = c.roomId ? rooms.get(c.roomId) : null;
  const isHost = r && r.host === c.cid;

  switch (type) {
    case 'name': {
      const n = clean(body.name, 18); if (!n) return { error: 'Enter a callsign.' };
      c.name = n;
      if (r) { const i = seatOf(r, c.cid); if (i >= 0) r.seats[i].name = n; pushRoom(r); }
      pushLobby(); return { ok: true, name: n };
    }
    case 'create': {
      if (rooms.size >= MAX_ROOMS) return { error: 'The server is full of rooms. Join one instead.' };
      if (r) leaveRoom(c);
      const g = GAMES.map[body.game] || GAMES.list[0];
      const room = { id: newId(3), name: clean(body.name, 28) || `${c.name}'s room`, host: c.cid, game: g.id, status: 'lobby', seats: [{ kind: 'human', cid: c.cid, name: c.name }], spect: new Set(), state: null, chat: [], timers: {}, tickH: null, version: 0, gid: 0 };
      rooms.set(room.id, room); c.roomId = room.id;
      sys(room, `${c.name} opened the room.`);
      log(`${c.name} created room "${room.name}"`);
      pushRoom(room); pushLobby(); return { ok: true };
    }
    case 'join': {
      const t = rooms.get(String(body.room || ''));
      if (!t) return { error: 'That room no longer exists.' };
      if (r && r.id === t.id) { pushRoom(t); return { ok: true }; }
      if (r) leaveRoom(c);
      const g = GAMES.map[t.game];
      c.roomId = t.id;
      if (!body.watch && t.status === 'lobby' && t.seats.length < g.max) { t.seats.push({ kind: 'human', cid: c.cid, name: c.name }); sys(t, `${c.name} joined.`); }
      else { t.spect.add(c.cid); sys(t, `${c.name} is watching.`); }
      after(t); pushLobby(); return { ok: true };
    }
    case 'sit': {
      if (!r || r.status !== 'lobby') return { error: 'You can take a seat while the room is in setup.' };
      if (seatOf(r, c.cid) >= 0) return { ok: true };
      const g = GAMES.map[r.game];
      if (r.seats.length >= g.max) return { error: 'All seats are taken.' };
      r.spect.delete(c.cid); r.seats.push({ kind: 'human', cid: c.cid, name: c.name });
      sys(r, `${c.name} took a seat.`);
      after(r); pushLobby(); return { ok: true };
    }
    case 'leave': {
      leaveRoom(c);
      send(c, { type: 'left' }); send(c, { type: 'lobby', rooms: lobbyList() });
      return { ok: true };
    }
    case 'game': {
      if (!isHost || r.status === 'playing') return { error: 'Only the host can change the game.' };
      const g = GAMES.map[body.game]; if (!g) return { error: 'Unknown game.' };
      const humans = r.seats.filter(s => s.kind === 'human').length;
      if (humans > g.max) return { error: `${g.name} allows ${g.max} players. Remove someone first.` };
      while (r.seats.length > g.max) { const k = r.seats.map(s => s.kind).lastIndexOf('bot'); r.seats.splice(k, 1); }
      r.game = g.id; r.status = 'lobby'; r.state = null;
      sys(r, `Game set to ${g.name}.`);
      after(r); pushLobby(); return { ok: true };
    }
    case 'bot': {
      if (!isHost || r.status === 'playing') return { error: 'Only the host can add AI players.' };
      const g = GAMES.map[r.game];
      if (r.seats.length >= g.max) return { error: 'All seats are taken.' };
      const diff = DIFFS.includes(body.diff) ? body.diff : 'medium';
      const name = botName(r);
      r.seats.push({ kind: 'bot', diff, name });
      sys(r, `${name} (${diff} AI) plugged in.`);
      after(r); pushLobby(); return { ok: true };
    }
    case 'botdiff': {
      if (!isHost || r.status === 'playing') return { error: 'Only the host can change AI levels.' };
      const s = r.seats[body.i | 0];
      if (!s || s.kind !== 'bot' || !DIFFS.includes(body.diff)) return { error: 'That seat is not an AI.' };
      s.diff = body.diff; after(r); return { ok: true };
    }
    case 'kick': {
      if (!isHost || r.status === 'playing') return { error: 'Only the host can remove players.' };
      const i = body.i | 0, s = r.seats[i];
      if (!s) return { error: 'Seat not found.' };
      if (s.kind === 'human' && s.cid === c.cid) return { error: 'Use Leave to exit your own room.' };
      r.seats.splice(i, 1);
      if (s.kind === 'human') { const k = clients.get(s.cid); if (k) { k.roomId = null; send(k, { type: 'kicked' }); send(k, { type: 'lobby', rooms: lobbyList() }); } sys(r, `${s.name} was removed.`); }
      else sys(r, `${s.name} unplugged.`);
      after(r); pushLobby(); return { ok: true };
    }
    case 'start': {
      if (!isHost) return { error: 'Only the host can start.' };
      if (r.status === 'playing') return { error: 'A game is already running.' };
      const g = GAMES.map[r.game];
      if (r.seats.length < g.min) return { error: `${g.name} needs at least ${g.min} players. Add an AI.` };
      if (r.seats.length > g.max) return { error: `${g.name} allows at most ${g.max} players.` };
      startGame(r); return { ok: true };
    }
    case 'reset': {
      if (!isHost) return { error: 'Only the host can do that.' };
      stopGame(r); r.status = 'lobby'; r.state = null;
      // seats taken over by AI stay; humans who left are gone
      sys(r, 'Back to setup.');
      after(r); pushLobby(); return { ok: true };
    }
    case 'move': {
      if (!r || r.status !== 'playing') return { error: 'No game is running.' };
      const i = seatOf(r, c.cid);
      if (i < 0) return { error: 'You are spectating.' };
      const g = GAMES.map[r.game];
      const a = body.a && typeof body.a === 'object' ? body.a : {};
      if (!g.actors(r.state).includes(i) && !(g.anytime && g.anytime(r.state, i, a))) return { error: g.rt ? 'You are out of this round.' : 'Wait for your turn.' };
      let err;
      try { err = g.move(r.state, i, a); }
      catch (e) { log('move error', r.game, e); return { error: 'That move broke something. Try again.' }; }
      if (err) return { error: err };
      if (!(g.quiet && g.quiet(a))) after(r);
      return { ok: true };
    }
    case 'chat': {
      if (!r) return { error: 'Join a room to chat.' };
      const t = clean(body.text, 200); if (!t) return { ok: true };
      r.chat.push({ k: 'u', n: c.name, s: seatOf(r, c.cid), t, at: Date.now() });
      if (r.chat.length > 120) r.chat.shift();
      pushRoom(r); return { ok: true };
    }
    default: return { error: 'Unknown request.' };
  }
}

/* --------------------------------------------------------------- HTTP */
function openStream(req, res, q) {
  const c = getClient(q.get('cid'), q.get('name'));
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\n');
  if (c.res && c.res !== res) { try { c.res.end(); } catch (e) { /* ignore */ } }
  c.res = res; c.chatKey = null;
  if (c.dc) { clearTimeout(c.dc); c.dc = null; }
  send(c, { type: 'hello', cid: c.cid, name: c.name, games: META });
  const r = c.roomId && rooms.get(c.roomId);
  if (r) pushRoom(r); else { c.roomId = null; send(c, { type: 'lobby', rooms: lobbyList() }); }
  req.on('close', () => {
    if (c.res !== res) return;
    c.res = null;
    c.dc = setTimeout(() => { if (!c.res) dropClient(c); }, DISCONNECT_GRACE_MS);
    if (c.roomId) pushRoom(rooms.get(c.roomId));
  });
}
setInterval(() => { for (const c of clients.values()) if (c.res) { try { c.res.write(': ping\n\n'); } catch (e) { /* ignore */ } } }, 20000);

let indexCache = null;
function serveIndex(res) {
  try { if (!indexCache || process.env.NA_DEV) indexCache = fs.readFileSync(INDEX_FILE); }
  catch (e) { res.writeHead(500); return res.end('public/index.html is missing.'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.end(indexCache);
}
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) return serveIndex(res);
  if (req.method === 'GET' && u.pathname === '/events') return openStream(req, res, u.searchParams);
  if (req.method === 'GET' && u.pathname === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients: clients.size })); }
  if (req.method === 'POST' && u.pathname === '/api') {
    let data = '';
    req.on('data', ch => { data += ch; if (data.length > 20000) req.destroy(); });
    req.on('end', () => {
      let out;
      try { out = api(JSON.parse(data || '{}')); } catch (e) { log('api error', e); out = { error: 'Bad request.' }; }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(out));
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
});
server.keepAliveTimeout = 0;
server.requestTimeout = 0;

/* --------------------------------------------------------------- startup */
function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push(a.address);
  return out;
}
function argPort() {
  const a = process.argv.slice(2).find(x => /^(--port=)?\d+$/.test(x));
  if (a) return +a.replace('--port=', '');
  if (process.env.PORT && /^\d+$/.test(process.env.PORT)) return +process.env.PORT;
  return null;
}
function askPort() {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(`Port to run NEON//ARCADE on [${DEFAULT_PORT}]: `, ans => { rl.close(); resolve(ans.trim()); });
  });
}
(async () => {
  let port = argPort();
  if (port == null && process.stdin.isTTY) { const a = await askPort(); port = /^\d+$/.test(a) ? +a : DEFAULT_PORT; }
  if (port == null || port < 1 || port > 65535) port = DEFAULT_PORT;
  server.on('error', e => {
    if (e.code === 'EADDRINUSE') console.error(`\n  Port ${port} is already in use. Pick another one, e.g.  node server.js ${port + 1}\n`);
    else if (e.code === 'EACCES') console.error(`\n  No permission to use port ${port}. Try a port above 1024.\n`);
    else console.error(e);
    process.exit(1);
  });
  server.listen(port, '0.0.0.0', () => {
    const ips = lanAddresses();
    console.log('\n  ███ NEON//ARCADE online ███');
    console.log(`  ${GAMES.list.length} games loaded: ${GAMES.list.map(g => g.name).join(', ')}\n`);
    console.log(`  This machine:   http://localhost:${port}`);
    for (const ip of ips) console.log(`  On the network: http://${ip}:${port}`);
    console.log('\n  Share a network address with players on the same LAN. Ctrl+C to stop.\n');
  });
})();
