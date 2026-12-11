'use strict';
const { rnd, pick, shuffle, winnersByScore } = require('./util');

/* ============================== QUICK DRAW ============================== */
const QD_ROUNDS = 7;
const QD_REACT = { easy: [430, 700], medium: [290, 430], hard: [200, 290] };
const QD_FALSE = { easy: 0.12, medium: 0.05, hard: 0.02 };
function qdRound(s, now) {
  s.round++; s.phase = 'wait'; s.goShown = 0; s.hits = {}; s.fouls = []; s.winner = -1;
  s.goAt = now + 1800 + rnd(3500);
  s.decoy = Math.random() < 0.45 ? now + 900 + rnd(Math.max(300, s.goAt - now - 1500)) : 0;
  s.bots = {};
  s.ps.forEach((p, i) => {
    if (!p.bot) return;
    const [a, b] = QD_REACT[p.bot];
    s.bots[i] = Math.random() < QD_FALSE[p.bot] ? { at: now + 900 + rnd(1500), foul: true } : { at: s.goAt + a + rnd(b - a) };
  });
}
function qdResolve(s, now) {
  s.phase = 'result'; s.phaseEnd = now + 2600;
  const order = Object.keys(s.hits).map(Number).sort((a, b) => s.hits[a] - s.hits[b]);
  if (order.length) { s.winner = order[0]; s.scores[s.winner] += 1; s.log.push(`Round ${s.round}: ${s.names[s.winner]} drew first in ${s.hits[s.winner]} ms.`); }
  else s.log.push(`Round ${s.round}: nobody fired.`);
  if (s.log.length > 8) s.log.shift();
}
const quickdraw = {
  id: 'quickdraw', name: 'Quick Draw', icon: '⚡', min: 1, max: 4, tag: 'Party', rt: true, tickMs: 20,
  desc: 'Pure reflexes. Wait for the signal, then hit first. Jump early and you are out of the round.',
  how: ['Watch the panel. When it flashes GO, tap it or press Space.', 'Tapping before GO, including on the orange fake-out, fouls you out of the round.', 'Seven rounds. Most rounds won takes the match.'],
  setup(pl) {
    const s = { n: pl.length, names: pl.map(p => p.name), ps: pl.map(p => ({ bot: p.bot ? p.diff || 'medium' : null })), scores: pl.map(() => 0), best: pl.map(() => null), round: 0, hits: {}, fouls: [], winner: -1, goAt: Infinity, log: [], over: null, phase: 'intro', phaseEnd: Date.now() + 2500 };
    return s;
  },
  actors: s => (s.over || s.phase === 'result' || s.phase === 'intro' ? [] : s.ps.map((p, i) => i).filter(i => !s.ps[i].bot && !s.fouls.includes(i) && s.hits[i] == null)),
  botTakeover(s, i, diff) { s.ps[i].bot = diff; },
  move(s, seat, a) {
    if (a.type !== 'hit') return 'Unknown action.';
    const now = Date.now();
    if (s.phase !== 'go') { s.fouls.push(seat); s.log.push(`${s.names[seat]} jumped the gun.`); return null; }
    s.hits[seat] = now - (s.goShown || s.goAt);
    if (s.best[seat] == null || s.hits[seat] < s.best[seat]) s.best[seat] = s.hits[seat];
    return null;
  },
  tick(s, now) {
    if (s.over) return false;
    if (s.phase === 'intro') { if (now >= s.phaseEnd) { qdRound(s, now); return true; } return false; }
    if (s.phase === 'result') {
      if (now < s.phaseEnd) return false;
      if (s.round >= QD_ROUNDS) { const w = winnersByScore(s.scores); s.over = { winners: s.n === 1 ? [0] : w, text: s.n === 1 ? `Best reaction ${s.best[0] == null ? 'none' : s.best[0] + ' ms'}.` : w.length > 1 ? `Tie at ${s.scores[w[0]]} rounds.` : `${s.names[w[0]]} is the fastest hand on the network.` }; return true; }
      qdRound(s, now); return true;
    }
    let ch = false;
    for (const k in s.bots) {
      const b = s.bots[k], i = +k;
      if (b.done || now < b.at) continue;
      b.done = true; ch = true;
      if (b.foul) { if (now < s.goAt) { s.fouls.push(i); s.log.push(`${s.names[i]} jumped the gun.`); } }
      else if (s.hits[i] == null) { s.hits[i] = Math.max(1, b.at - s.goAt); if (s.best[i] == null || s.hits[i] < s.best[i]) s.best[i] = s.hits[i]; }
    }
    const prevPhase = s.phase;
    if (now >= s.goAt && !s.goShown) s.goShown = now;
    s.phase = now >= s.goAt ? 'go' : s.decoy && now >= s.decoy && now < s.decoy + 550 ? 'decoy' : 'wait';
    if (s.phase !== prevPhase) ch = true;
    const done = s.ps.every((p, i) => s.fouls.includes(i) || s.hits[i] != null);
    if (s.phase === 'go' && (Object.keys(s.hits).length && now - s.goAt > Math.min(...Object.values(s.hits)) + 350 || done || now - s.goAt > 2500)) { qdResolve(s, now); ch = true; }
    else if (done && s.phase !== 'go' && s.fouls.length === s.n) { qdResolve(s, now); ch = true; }
    return ch;
  },
  view: s => ({ phase: s.phase, round: s.round, total: QD_ROUNDS, hits: s.hits, fouls: s.fouls, winner: s.winner, best: s.best, scores: s.scores, log: s.log.slice(-4), over: s.over })
};

/* ============================== MINESWEEPER RACE ============================== */
const MW = 16, MH = 16, MINES = 40;
const MN = i => { const x = i % MW, y = (i - x) / MW, o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < MW && ny >= 0 && ny < MH) o.push(ny * MW + nx); } return o; };
const NB = Array.from({ length: MW * MH }, (_, i) => MN(i));
const MS_PACE = { easy: 1500, medium: 850, hard: 480 };
function msBoard() {
  const sx = 3 + rnd(MW - 6), sy = 3 + rnd(MH - 6), start = sy * MW + sx, safe = new Set([start, ...NB[start]]);
  const cells = shuffle([...Array(MW * MH).keys()].filter(i => !safe.has(i))).slice(0, MINES);
  const mine = Array(MW * MH).fill(false); cells.forEach(i => { mine[i] = true; });
  const num = mine.map((m, i) => NB[i].filter(j => mine[j]).length);
  return { mine, num, start };
}
function flood(s, P, i) {
  const st = [i];
  while (st.length) {
    const c = st.pop(); if (P.open[c]) continue;
    P.open[c] = 1; P.flag[c] = 0; P.opened++;
    if (s.num[c] === 0) for (const j of NB[c]) if (!P.open[j] && !s.mine[j]) st.push(j);
  }
}
function msReveal(s, seat, i) {
  const P = s.ps[seat];
  if (P.open[i] || P.flag[i]) return;
  if (s.mine[i]) { P.boom = i; P.alive = false; s.log.push(`${s.names[seat]} hit a mine.`); return; }
  flood(s, P, i);
  if (P.opened === MW * MH - MINES) { P.done = true; P.alive = false; P.at = Date.now(); }
}
function msEnd(s) {
  const done = s.ps.map((p, i) => i).filter(i => s.ps[i].done);
  if (done.length) { const w = done[0]; s.over = { winners: [w], text: s.n === 1 ? `Cleared in ${Math.round((s.ps[w].at - s.start) / 1000)} seconds.` : `${s.names[w]} cleared the field first.` }; return true; }
  if (s.ps.every(p => !p.alive)) {
    const sc = s.ps.map(p => p.opened), w = winnersByScore(sc);
    s.over = { winners: s.n === 1 ? [] : w, text: s.n === 1 ? `Boom. You uncovered ${sc[0]} of ${MW * MH - MINES} safe cells.` : `Everyone hit a mine. ${s.names[w[0]]} uncovered the most.` };
    return true;
  }
  return false;
}
function msBotMove(s, i) {
  const P = s.ps[i], diff = P.bot;
  const hidden = j => !P.open[j] && !P.flag[j];
  for (let c = 0; c < MW * MH; c++) {
    if (!P.open[c] || !s.num[c]) continue;
    const h = NB[c].filter(hidden), f = NB[c].filter(j => P.flag[j]).length;
    if (!h.length) continue;
    if (f === s.num[c]) return { type: 'reveal', i: h[0] };
    if (f + h.length === s.num[c]) return { type: 'flag', i: h[0] };
  }
  const hid = [...Array(MW * MH).keys()].filter(hidden);
  if (!hid.length) return null;
  if (diff === 'easy') return { type: 'reveal', i: pick(hid) };
  // estimate risk per hidden cell from adjacent numbers
  const risk = {};
  const flagged = P.flag.reduce((a, b) => a + b, 0);
  const base = (MINES - flagged) / hid.length;
  for (const j of hid) risk[j] = base;
  for (let c = 0; c < MW * MH; c++) {
    if (!P.open[c] || !s.num[c]) continue;
    const h = NB[c].filter(hidden), f = NB[c].filter(j => P.flag[j]).length;
    if (!h.length) continue;
    const r = (s.num[c] - f) / h.length;
    for (const j of h) risk[j] = Math.max(risk[j] === base ? 0 : risk[j], r);
  }
  const sorted = hid.sort((a, b) => risk[a] - risk[b]);
  return { type: 'reveal', i: diff === 'hard' ? sorted[0] : pick(sorted.slice(0, 4)) };
}
const minesweeper = {
  id: 'mines', name: 'Minesweeper Race', icon: '✸', min: 1, max: 4, tag: 'Brain', rt: true,
  desc: 'Everyone sweeps the exact same minefield. First to clear it wins. One wrong click and you are out.',
  how: ['Tap to reveal. Right-click, long-press or use Flag mode to mark a mine.', 'Tap a number whose flags are all placed to open its neighbours.', 'Clear every safe cell first to win. If everyone blows up, most cells cleared wins.'],
  setup(pl) {
    const b = msBoard();
    const s = { n: pl.length, names: pl.map(p => p.name), mine: b.mine, num: b.num, start: Date.now(), log: [], over: null };
    s.ps = pl.map(p => ({ bot: p.bot ? p.diff || 'medium' : null, open: Array(MW * MH).fill(0), flag: Array(MW * MH).fill(0), opened: 0, alive: true, done: false, boom: -1, nextAt: Date.now() + 1500 }));
    s.ps.forEach(P => flood(s, P, b.start));
    return s;
  },
  actors: s => (s.over ? [] : s.ps.map((p, i) => i).filter(i => !s.ps[i].bot && s.ps[i].alive)),
  botTakeover(s, i, diff) { s.ps[i].bot = diff; s.ps[i].nextAt = Date.now() + 800; },
  move(s, seat, a) {
    const P = s.ps[seat], i = a.i | 0;
    if (i < 0 || i >= MW * MH) return 'Pick a cell.';
    if (a.type === 'flag') { if (!P.open[i]) P.flag[i] = P.flag[i] ? 0 : 1; return null; }
    if (a.type === 'reveal') { msReveal(s, seat, i); msEnd(s); return null; }
    if (a.type === 'chord') {
      if (!P.open[i] || !s.num[i]) return null;
      const f = NB[i].filter(j => P.flag[j]).length;
      if (f !== s.num[i]) return 'Place all the flags around that number first.';
      for (const j of NB[i]) if (P.alive && !P.open[j] && !P.flag[j]) msReveal(s, seat, j);
      msEnd(s); return null;
    }
    return 'Unknown action.';
  },
  tick(s, now) {
    if (s.over) return false;
    let ch = false;
    s.ps.forEach((P, i) => {
      if (!P.bot || !P.alive || now < P.nextAt || s.over) return;
      P.nextAt = now + MS_PACE[P.bot] * (0.7 + Math.random() * 0.6);
      const m = msBotMove(s, i); if (!m) return;
      if (m.type === 'flag') P.flag[m.i] = 1; else msReveal(s, i, m.i);
      msEnd(s); ch = true;
    });
    return ch;
  },
  view(s, seat) {
    const P = s.ps[seat >= 0 ? seat : 0], showAll = !!s.over || !P.alive;
    const cells = [];
    for (let i = 0; i < MW * MH; i++) cells.push(P.open[i] ? s.num[i] : P.flag[i] ? 'f' : showAll && s.mine[i] ? 'm' : '');
    return {
      W: MW, H: MH, mines: MINES, cells: cells.join(','), boom: P.boom, alive: P.alive, done: P.done, readonly: seat < 0,
      flags: P.flag.reduce((a, b) => a + b, 0), elapsed: Date.now() - s.start,
      others: s.ps.map((p, i) => ({ i, opened: p.opened, alive: p.alive, done: p.done })), total: MW * MH - MINES,
      scores: s.ps.map(p => p.opened), log: s.log.slice(-3), over: s.over
    };
  }
};

module.exports = [quickdraw, minesweeper];
