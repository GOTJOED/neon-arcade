'use strict';
const { rnd, pick, shuffle } = require('./util');

const W = 10, H = 20;
// base shapes (cells as [x,y]); rotations generated
const BASE = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]]
};
const SIZE = { I: 4, O: 4, T: 3, S: 3, Z: 3, J: 3, L: 3 };
const ROT = {};
for (const k in BASE) {
  const n = SIZE[k], rots = [BASE[k]];
  for (let r = 1; r < 4; r++) rots.push(rots[r - 1].map(([x, y]) => [n - 1 - y, x]));
  ROT[k] = k === 'O' ? [BASE.O] : rots;
}
const GARBAGE = [0, 0, 1, 2, 4];
const PACE = { easy: 1500, medium: 850, hard: 430 };
const NOISE = { easy: 1.2, medium: 0.35, hard: 0 };

const fits = (b, cells, px, py) => cells.every(([x, y]) => { const X = px + x, Y = py + y; return X >= 0 && X < W && Y < H && (Y < 0 || !b[Y * W + X]); });
function bag7(p) { if (!p.bag.length) p.bag = shuffle(Object.keys(BASE)); return p.bag.pop(); }
function clearLines(b) {
  let n = 0;
  for (let y = H - 1; y >= 0; y--) {
    let full = true; for (let x = 0; x < W; x++) if (!b[y * W + x]) { full = false; break; }
    if (full) { b.splice(y * W, W); b.unshift(...Array(W).fill(0)); n++; y++; }
  }
  return n;
}
function addGarbage(b, n, hole) {
  let overflow = false;
  for (let k = 0; k < n; k++) {
    for (let x = 0; x < W; x++) if (b[x]) overflow = true;
    b.splice(0, W);
    const row = Array(W).fill('G'); row[hole] = 0; b.push(...row);
  }
  return overflow;
}
function features(b) {
  const hts = []; let holes = 0;
  for (let x = 0; x < W; x++) {
    let h = 0, seen = false;
    for (let y = 0; y < H; y++) { if (b[y * W + x]) { if (!seen) { h = H - y; seen = true; } } else if (seen) holes++; }
    hts.push(h);
  }
  let bump = 0; for (let x = 0; x < W - 1; x++) bump += Math.abs(hts[x] - hts[x + 1]);
  return { agg: hts.reduce((a, c) => a + c, 0), holes, bump, max: Math.max(...hts) };
}
function bestPlacement(b, piece, noise) {
  let best = null, bs = -Infinity;
  ROT[piece].forEach((cells, r) => {
    for (let px = -2; px < W; px++) {
      if (!fits(b, cells, px, -2)) continue;
      let py = -2; while (fits(b, cells, px, py + 1)) py++;
      if (cells.some(([, y]) => py + y < 0)) continue;
      const t = b.slice(); for (const [x, y] of cells) t[(py + y) * W + px + x] = piece;
      const lines = clearLines(t), f = features(t);
      let sc = -0.51 * f.agg + 0.76 * lines - 0.36 * f.holes - 0.18 * f.bump - (f.max > 14 ? 2 : 0);
      sc += (Math.random() - 0.5) * noise * 4;
      if (sc > bs) { bs = sc; best = { r, px, py, cells }; }
    }
  });
  return best;
}
function log(s, t) { s.log.push(t); if (s.log.length > 12) s.log.shift(); }
const alive = s => s.ps.map((p, i) => i).filter(i => s.ps[i].alive);
function sendGarbage(s, from, n) {
  if (n <= 0) return;
  const opp = alive(s).filter(i => i !== from);
  if (!opp.length) return;
  const t = pick(opp), hole = rnd(W);
  s.ps[t].garbage.push({ n, hole });
  s.ps[from].sent += n;
  log(s, `${s.names[from]} sent ${n} line${n > 1 ? 's' : ''} to ${s.names[t]}.`);
}
function kill(s, i) {
  const p = s.ps[i]; if (!p.alive) return;
  p.alive = false; p.place = alive(s).length + 1; p.board = p.board.map(c => (c ? 'X' : 0));
  log(s, `${s.names[i]} topped out.`);
  checkEnd(s);
}
function checkEnd(s) {
  const al = alive(s);
  if (s.n === 1) { if (!al.length) s.over = { winners: [0], text: `Game over. ${s.ps[0].score} points, ${s.ps[0].lines} lines.` }; return; }
  if (al.length <= 1) {
    const w = al.length ? al[0] : s.ps.map((p, i) => i).sort((a, b) => s.ps[a].place - s.ps[b].place)[0];
    s.over = { winners: [w], text: `${s.names[w]} is the last one standing.` };
  }
}
function botStep(s, i) {
  const p = s.ps[i];
  if (p.garbagePending.length) { for (const g of p.garbagePending.splice(0)) if (addGarbage(p.board, g.n, g.hole)) { kill(s, i); return; } }
  const piece = p.next; p.next = bag7(p);
  if (!fits(p.board, ROT[piece][0], 3, -1)) { kill(s, i); return; }
  const m = bestPlacement(p.board, piece, NOISE[p.bot]);
  if (!m) { kill(s, i); return; }
  for (const [x, y] of m.cells) p.board[(m.py + y) * W + m.px + x] = piece;
  const n = clearLines(p.board);
  if (n) { p.lines += n; p.score += [0, 100, 300, 500, 800][n] * (1 + Math.floor(p.lines / 10)); sendGarbage(s, i, GARBAGE[n]); }
}

module.exports = {
  id: 'tetris', name: 'Tetris Battle', icon: '▦', min: 1, max: 4, tag: 'Action', rt: true, live: true, tickMs: 100,
  desc: 'Falling-block battle. Clear lines to bury rivals in garbage. Last one standing wins.',
  how: ['← → move, ↑ or X rotate, Z rotate back, ↓ soft drop, Space hard drop, C hold.', 'Clearing 2, 3 or 4 lines sends 1, 2 or 4 garbage lines to a rival.', 'After 2 minutes everyone gets pressure lines. Last one standing wins.'],
  setup(pl) {
    const s = { n: pl.length, names: pl.map(p => p.name), start: Date.now(), lastPressure: 0, log: [], over: null };
    s.ps = pl.map(p => ({ bot: p.bot ? p.diff || 'medium' : null, alive: true, board: Array(W * H).fill(0), score: 0, lines: 0, sent: 0, garbage: [], garbagePending: [], bag: [], next: null, nextAt: Date.now() + 1500, place: 0 }));
    s.ps.forEach(p => { p.next = bag7(p); });
    return s;
  },
  actors: s => (s.over ? [] : s.ps.map((p, i) => i).filter(i => s.ps[i].alive && !s.ps[i].bot)),
  botTakeover(s, i, diff) { const p = s.ps[i]; p.bot = diff; p.nextAt = Date.now() + 800; p.bag = []; p.next = bag7(p); p.garbagePending = []; p.gApplied = p.garbage.length; },
  move(s, seat, a) {
    const p = s.ps[seat];
    if (a.type === 'sync') {
      const b = String(a.board || '');
      if (b.length === W * H) p.board = b.split('').map(c => (c === '.' ? 0 : c));
      p.score = Math.max(0, a.score | 0); p.lines = Math.max(0, a.lines | 0);
      const n = a.cleared | 0;
      if (n >= 2 && n <= 4) sendGarbage(s, seat, GARBAGE[n]);
      return null;
    }
    if (a.type === 'dead') { kill(s, seat); return null; }
    return 'Unknown action.';
  },
  tick(s, now) {
    if (s.over) return false;
    let ch = false;
    const el = now - s.start;
    if (el > 120000 && now - s.lastPressure > 15000) {
      s.lastPressure = now; ch = true;
      for (const i of alive(s)) s.ps[i].garbage.push({ n: 1, hole: rnd(W) });
      log(s, 'Pressure rising. Everyone takes a line.');
    }
    for (let i = 0; i < s.n && !s.over; i++) {
      const p = s.ps[i];
      if (!p.alive || !p.bot) continue;
      if (p.garbage.length > (p.gApplied || 0)) { p.garbagePending.push(...p.garbage.slice(p.gApplied || 0)); p.gApplied = p.garbage.length; }
      if (now >= p.nextAt) { const pace = PACE[p.bot] * Math.max(0.55, 1 - el / 400000); p.nextAt = now + pace * (0.8 + Math.random() * 0.4); botStep(s, i); ch = true; }
    }
    return ch;
  },
  view(s, seat) {
    return {
      players: s.ps.map(p => ({ alive: p.alive, board: p.board.map(c => c || '.').join(''), score: p.score, lines: p.lines, sent: p.sent, place: p.place, bot: !!p.bot })),
      garbage: seat >= 0 ? s.ps[seat].garbage : [], elapsed: Date.now() - s.start, log: s.log.slice(-4), scores: s.ps.map(p => p.score), over: s.over
    };
  }
};
