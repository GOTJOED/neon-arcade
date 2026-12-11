'use strict';
const { rnd, pick, shuffle, winnersByScore } = require('./util');

/* ======================= BATTLESHIP ======================= */
const FLEET = [5, 4, 3, 3, 2], FLEET_NAMES = ['Dreadnought', 'Cruiser', 'Frigate', 'Stealth Sub', 'Drone'];
function placeFleet() {
  const ships = [], occ = Array(100).fill(-1);
  FLEET.forEach((L, k) => {
    for (;;) {
      const h = Math.random() < 0.5, r = rnd(h ? 10 : 11 - L), c = rnd(h ? 11 - L : 10), cells = [];
      for (let t = 0; t < L; t++) cells.push(h ? r * 10 + c + t : (r + t) * 10 + c);
      if (cells.every(x => occ[x] < 0)) { cells.forEach(x => (occ[x] = k)); ships.push({ cells, hits: 0, len: L, name: FLEET_NAMES[k] }); break; }
    }
  });
  return { ships, occ };
}
function bsBot(shots, F, diff) {
  const unknown = []; for (let i = 0; i < 100; i++) if (shots[i] === 0) unknown.push(i);
  if (diff === 'easy') return pick(unknown);
  if (diff === 'medium') {
    const cand = [];
    for (let h = 0; h < 100; h++) {
      if (shots[h] !== 2) continue;
      const r = Math.floor(h / 10), c = h % 10;
      for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const rr = r + dr, cc = c + dc; if (rr < 0 || rr > 9 || cc < 0 || cc > 9) continue;
        const j = rr * 10 + cc; if (shots[j] !== 0) continue;
        const br = r - dr, bc = c - dc, line = br >= 0 && br <= 9 && bc >= 0 && bc <= 9 && shots[br * 10 + bc] === 2;
        cand.push({ j, w: line ? 3 : 1 });
      }
    }
    if (cand.length) { const mx = Math.max(...cand.map(x => x.w)); return pick(cand.filter(x => x.w === mx)).j; }
    const par = unknown.filter(i => (Math.floor(i / 10) + (i % 10)) % 2 === 0);
    return pick(par.length ? par : unknown);
  }
  const score = Array(100).fill(0);
  for (const ship of F.ships) {
    if (ship.hits >= ship.len) continue;
    const L = ship.len;
    for (const h of [0, 1]) for (let r = 0; r < (h ? 10 : 11 - L); r++) for (let c = 0; c < (h ? 11 - L : 10); c++) {
      const cells = []; let ok = true, hc = 0;
      for (let t = 0; t < L; t++) { const j = h ? r * 10 + c + t : (r + t) * 10 + c; const v = shots[j]; if (v === 1 || v === 3) { ok = false; break; } if (v === 2) hc++; cells.push(j); }
      if (!ok) continue;
      const w = hc ? 1 + hc * 40 : 1;
      for (const j of cells) if (shots[j] === 0) score[j] += w;
    }
  }
  let best = [], bs = -1;
  for (const i of unknown) { if (score[i] > bs) { bs = score[i]; best = [i]; } else if (score[i] === bs) best.push(i); }
  return pick(best);
}
const battleship = {
  id: 'battleship', name: 'Net Strike', icon: '⌖', min: 2, max: 2, tag: 'Strategy',
  desc: 'Battleship on a hostile network. Hunt down five hidden ships.',
  how: ['Shuffle your fleet until you like it, then lock in.', 'Take turns firing at the enemy grid.', 'Sink all five enemy ships to win.'],
  setup: pl => ({ names: pl.map(p => p.name), fleets: [placeFleet(), placeFleet()], shots: [Array(100).fill(0), Array(100).fill(0)], ready: [false, false], phase: 'setup', turn: 0, last: [-1, -1], log: [], over: null }),
  actors: s => (s.over ? [] : s.phase === 'setup' ? [0, 1].filter(i => !s.ready[i]) : [s.turn]),
  move(s, seat, a) {
    if (s.phase === 'setup') {
      if (s.ready[seat]) return 'You are already locked in.';
      if (a.type === 'shuffle') { s.fleets[seat] = placeFleet(); return null; }
      if (a.type === 'ready') { s.ready[seat] = true; if (s.ready[0] && s.ready[1]) { s.phase = 'battle'; s.log.push('Both fleets locked. Open fire.'); } return null; }
      return 'Lock in your fleet first.';
    }
    if (a.type !== 'fire') return 'Unknown action.';
    const i = a.i | 0; if (i < 0 || i > 99 || s.shots[seat][i]) return 'You already fired there.';
    const o = 1 - seat, F = s.fleets[o], k = F.occ[i];
    s.last[seat] = i;
    if (k >= 0) {
      s.shots[seat][i] = 2; const ship = F.ships[k]; ship.hits++;
      if (ship.hits === ship.len) {
        ship.cells.forEach(x => (s.shots[seat][x] = 3));
        s.log.push(`${s.names[seat]} sank the ${ship.name}.`);
        if (F.ships.every(x => x.hits === x.len)) { s.over = { winners: [seat], text: `${s.names[seat]} wiped out the enemy fleet.` }; return null; }
      } else s.log.push(`${s.names[seat]} scored a hit.`);
    } else { s.shots[seat][i] = 1; s.log.push(`${s.names[seat]} missed.`); }
    if (s.log.length > 12) s.log.shift();
    s.turn = o;
    return null;
  },
  botAct(s, seat, diff) { if (s.phase === 'setup') return { type: 'ready' }; return { type: 'fire', i: bsBot(s.shots[seat], s.fleets[1 - seat], diff) }; },
  botDelay: (s) => (s.phase === 'setup' ? 300 : 700 + rnd(600)),
  view(s, seat) {
    const me = seat >= 0 ? seat : 0, o = 1 - me, F = s.fleets[me], E = s.fleets[o];
    return {
      phase: s.phase, ready: s.ready, turn: s.turn, mine: F.occ, inc: s.shots[o], out: s.shots[me], lastIn: s.last[o], lastOut: s.last[me],
      myShips: F.ships.map(x => ({ name: x.name, len: x.len, sunk: x.hits === x.len })),
      enemyShips: E.ships.map(x => ({ name: x.name, len: x.len, sunk: x.hits === x.len })),
      log: s.log.slice(-6), over: s.over
    };
  }
};

/* ======================= MEMORY MATRIX ======================= */
const SYM = ['🤖', '👾', '🛸', '💾', '🧠', '⚡', '🔮', '🕹️', '🧬', '🔋', '📡', '🛰️', '💀', '🦾', '🌐', '🔥', '🎧', '🧿'];
const MEM_P = { easy: 0.3, medium: 0.65, hard: 0.95 };
const memory = {
  id: 'memory', name: 'Memory Matrix', icon: '◫', min: 1, max: 4, tag: 'Brain',
  desc: 'Flip two tiles, find the pairs. The AI remembers what it sees, depending on its level.',
  how: ['On your turn, flip two tiles.', 'A match scores a point and you go again.', 'Most pairs when the grid is clear wins.'],
  setup(pl) {
    const cards = shuffle(SYM.concat(SYM).map(s => ({ s, o: -1 })));
    return { n: pl.length, names: pl.map(p => p.name), cards, flipped: [], turn: 0, scores: pl.map(() => 0), hideAt: 0, tries: 0, mem: pl.map(() => ({})), botP: pl.map(p => (p.bot ? MEM_P[p.diff] || 0.6 : 0)), over: null };
  },
  actors: s => (s.over || s.hideAt ? [] : [s.turn]),
  move(s, seat, a) {
    const i = a.i | 0, c = s.cards[i];
    if (!c || c.o >= 0 || s.flipped.includes(i) || s.flipped.length >= 2) return 'Pick a hidden tile.';
    s.flipped.push(i);
    s.mem.forEach((m, j) => { if (Math.random() < s.botP[j]) m[i] = c.s; });
    if (s.flipped.length === 2) {
      s.tries++;
      const [x, y] = s.flipped;
      if (s.cards[x].s === s.cards[y].s) {
        s.cards[x].o = s.cards[y].o = seat; s.scores[seat]++; s.flipped = [];
        if (s.cards.every(k => k.o >= 0)) {
          const w = winnersByScore(s.scores);
          s.over = s.n === 1 ? { winners: [0], text: `Grid cleared in ${s.tries} tries.` } : { winners: w, text: w.length > 1 ? `Tie at ${s.scores[w[0]]} pairs.` : `${s.names[w[0]]} wins with ${s.scores[w[0]]} pairs.` };
        }
      } else s.hideAt = Date.now() + 1100;
    }
    return null;
  },
  tick(s, now) { if (s.hideAt && now >= s.hideAt) { s.hideAt = 0; s.flipped = []; s.turn = (s.turn + 1) % s.n; return true; } return false; },
  botAct(s, seat) {
    const m = s.mem[seat], open = s.cards.map((c, i) => i).filter(i => s.cards[i].o < 0 && !s.flipped.includes(i));
    const unknown = open.filter(i => m[i] == null);
    if (!s.flipped.length) {
      const seen = {};
      for (const i of open) if (m[i] != null) { if (seen[m[i]] != null) return { i: seen[m[i]] }; seen[m[i]] = i; }
      return { i: pick(unknown.length ? unknown : open) };
    }
    const sym = s.cards[s.flipped[0]].s;
    const known = open.find(i => m[i] === sym);
    if (known != null) return { i: known };
    return { i: pick(unknown.length ? unknown : open) };
  },
  botDelay: () => 650 + rnd(500),
  view: s => ({ cards: s.cards.map((c, i) => ({ s: c.o >= 0 || s.flipped.includes(i) ? c.s : null, o: c.o })), flipped: s.flipped, turn: s.turn, scores: s.scores, tries: s.tries, over: s.over })
};

/* ======================= MATH BLITZ ======================= */
function genQ() {
  let text, ans;
  switch (rnd(8)) {
    case 0: { const a = 12 + rnd(88), b = 12 + rnd(88); text = `${a} + ${b}`; ans = a + b; break; }
    case 1: { const a = 40 + rnd(120), b = 11 + rnd(a - 15); text = `${a} − ${b}`; ans = a - b; break; }
    case 2: { const a = 3 + rnd(13), b = 3 + rnd(10); text = `${a} × ${b}`; ans = a * b; break; }
    case 3: { const b = 2 + rnd(11), q = 2 + rnd(14); text = `${b * q} ÷ ${b}`; ans = q; break; }
    case 4: {
      if (Math.random() < 0.6) { const s0 = 1 + rnd(20), d = 2 + rnd(8); text = [0, 1, 2, 3].map(k => s0 + d * k).join(', ') + ', ?'; ans = s0 + d * 4; }
      else { const s0 = 1 + rnd(4), r = 2 + rnd(2); text = [0, 1, 2, 3].map(k => s0 * r ** k).join(', ') + ', ?'; ans = s0 * r ** 4; }
      break;
    }
    case 5: { const x = 2 + rnd(15), a = 2 + rnd(8), c = 1 + rnd(30); text = `${a}x + ${c} = ${a * x + c}, x = ?`; ans = x; break; }
    case 6: { const p = pick([10, 20, 25, 50, 75]), base = pick([40, 60, 80, 120, 160, 200, 240, 300, 400]); text = `${p}% of ${base}`; ans = (base * p) / 100; break; }
    default: { const n = 4 + rnd(17); text = `${n}²`; ans = n * n; }
  }
  const opts = new Set([ans]); let g = 0;
  while (opts.size < 4 && g++ < 200) { const d = (1 + rnd(Math.max(4, Math.ceil(ans * 0.15)))) * (Math.random() < 0.5 ? -1 : 1); if (ans + d >= 0) opts.add(ans + d); }
  let k = 1; while (opts.size < 4) opts.add(ans + 7 * k++);
  const arr = shuffle([...opts]);
  return { text, opts: arr, a: arr.indexOf(ans) };
}
const QT = 12000, BLITZ_Q = 12, BLITZ_ACC = { easy: 0.6, medium: 0.8, hard: 0.95 };
function blitzNext(s, now) { s.qn++; s.q = genQ(); s.answers = {}; s.phase = 'q'; s.qStart = now; s.end = now + QT; }
function blitzReveal(s, now) { s.phase = 'reveal'; s.end = now + 2800; }
const blitz = {
  id: 'blitz', name: 'Math Blitz', icon: 'Σ', min: 1, max: 4, tag: 'Brain', rt: true,
  desc: 'Twelve rapid-fire questions. Faster correct answers score more.',
  how: ['Everyone sees the same question at once.', 'Correct answers score 500 plus up to 500 for speed. Wrong answers score 0.', 'Three correct in a row adds a streak bonus.'],
  setup: pl => ({ n: pl.length, names: pl.map(p => p.name), qn: 0, phase: 'count', end: Date.now() + 3500, q: null, answers: {}, scores: pl.map(() => 0), streak: pl.map(() => 0), over: null }),
  actors: s => (s.over || s.phase !== 'q' ? [] : s.scores.map((_, i) => i).filter(i => !s.answers[i])),
  move(s, seat, a) {
    if (s.phase !== 'q' || s.answers[seat]) return 'Hold on for the next question.';
    const i = a.i | 0, now = Date.now(), ok = i === s.q.a;
    let pts = ok ? 500 + Math.round(500 * Math.max(0, 1 - (now - s.qStart) / QT)) : 0;
    s.streak[seat] = ok ? s.streak[seat] + 1 : 0;
    if (ok && s.streak[seat] >= 3) pts += 150;
    s.answers[seat] = { i, ok, pts }; s.scores[seat] += pts;
    if (Object.keys(s.answers).length === s.n) blitzReveal(s, now);
    return null;
  },
  tick(s, now) {
    if (s.over || now < s.end) return false;
    if (s.phase === 'count') blitzNext(s, now);
    else if (s.phase === 'q') blitzReveal(s, now);
    else if (s.qn >= BLITZ_Q) {
      const w = winnersByScore(s.scores);
      s.over = s.n === 1 ? { winners: [0], text: `You scored ${s.scores[0]} points.` } : { winners: w, text: w.length > 1 ? `Tie at ${s.scores[w[0]]} points.` : `${s.names[w[0]]} wins with ${s.scores[w[0]]} points.` };
    } else blitzNext(s, now);
    return true;
  },
  botAct(s, seat, diff) { const ok = Math.random() < (BLITZ_ACC[diff] || 0.8); return { i: ok ? s.q.a : pick([0, 1, 2, 3].filter(x => x !== s.q.a)) }; },
  botKey: s => 'q' + s.qn,
  botDelay: (s, i, d) => (d === 'easy' ? 4000 + rnd(5000) : d === 'medium' ? 2500 + rnd(3500) : 1300 + rnd(2200)),
  view: (s, seat) => ({
    phase: s.phase, remain: Math.max(0, s.end - Date.now()), qt: QT, qn: s.qn, total: BLITZ_Q,
    q: s.q ? { text: s.q.text, opts: s.q.opts } : null, a: s.phase === 'reveal' ? s.q.a : -1,
    mine: s.answers[seat] || null, answered: Object.keys(s.answers).map(Number),
    picks: s.phase === 'reveal' ? s.answers : null, scores: s.scores, over: s.over
  })
};

/* ======================= CODEBREAKER ======================= */
const ALL = []; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) for (let c = 0; c < 6; c++) for (let d = 0; d < 6; d++) ALL.push([a, b, c, d]);
function fb(g, s) {
  let b = 0; const cg = [0, 0, 0, 0, 0, 0], cs = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 4; i++) { if (g[i] === s[i]) b++; else { cg[g[i]]++; cs[s[i]]++; } }
  let w = 0; for (let k = 0; k < 6; k++) w += Math.min(cg[k], cs[k]);
  return [b, w];
}
const CB_MAX = 10, CB_LIMIT = 6 * 60000, CB_CONS = { easy: 0.35, medium: 0.75, hard: 1 };
function cbEnd(s) {
  const solved = s.boards.map((b, i) => i).filter(i => s.boards[i].solved);
  if (!solved.length) { s.over = { winners: [], text: 'Nobody cracked the code.' }; return; }
  solved.sort((x, y) => s.boards[x].guesses.length - s.boards[y].guesses.length || s.boards[x].at - s.boards[y].at);
  const w = solved[0];
  s.over = { winners: [w], text: s.n === 1 ? `Cracked in ${s.boards[w].guesses.length} guesses.` : `${s.names[w]} cracked it in ${s.boards[w].guesses.length} guesses.` };
}
const codebreaker = {
  id: 'codebreaker', name: 'Codebreaker', icon: '◈', min: 1, max: 4, tag: 'Brain', rt: true,
  desc: 'Mastermind race. Everyone attacks the same 4-symbol code. Fewest guesses wins.',
  how: ['Build a 4-symbol guess from 6 colors. Repeats are allowed.', '● means right symbol, right slot. ○ means right symbol, wrong slot.', '10 guesses each. Fewest guesses wins; ties go to the faster player.'],
  setup: pl => ({ n: pl.length, names: pl.map(p => p.name), secret: [rnd(6), rnd(6), rnd(6), rnd(6)], boards: pl.map(() => ({ guesses: [], done: false, solved: false, at: 0 })), start: Date.now(), over: null }),
  actors: s => (s.over ? [] : s.boards.map((b, i) => i).filter(i => !s.boards[i].done)),
  move(s, seat, a) {
    const B = s.boards[seat], code = Array.isArray(a.code) ? a.code.map(x => x | 0) : [];
    if (code.length !== 4 || code.some(x => x < 0 || x > 5)) return 'Fill all four slots.';
    const [b, w] = fb(code, s.secret);
    B.guesses.push({ code, b, w });
    if (b === 4) { B.solved = true; B.done = true; B.at = Date.now(); }
    else if (B.guesses.length >= CB_MAX) B.done = true;
    if (s.boards.every(x => x.done)) cbEnd(s);
    return null;
  },
  tick(s, now) { if (!s.over && now - s.start > CB_LIMIT) { s.boards.forEach(b => (b.done = true)); cbEnd(s); return true; } return false; },
  botAct(s, seat, diff) {
    const G = s.boards[seat].guesses;
    if (!G.length) return { code: [0, 0, 1, 1] };
    if (Math.random() < (CB_CONS[diff] || 0.75)) {
      const cons = ALL.filter(c => G.every(g => { const [b, w] = fb(g.code, c); return b === g.b && w === g.w; }));
      if (cons.length) return { code: pick(cons).slice() };
    }
    return { code: pick(ALL).slice() };
  },
  botKey: (s, i) => 'cb' + s.boards[i].guesses.length,
  botDelay: (s, i, d) => (d === 'easy' ? 6000 : d === 'medium' ? 4500 : 3200) + rnd(2500),
  view: (s, seat) => ({
    mine: seat >= 0 ? s.boards[seat] : null, max: CB_MAX, secret: s.over ? s.secret : null,
    others: s.boards.map((b, i) => ({ i, fb: b.guesses.map(g => [g.b, g.w]), solved: b.solved, done: b.done })),
    remain: Math.max(0, CB_LIMIT - (Date.now() - s.start)), scores: s.boards.map(b => b.guesses.length), over: s.over
  })
};

module.exports = [battleship, memory, blitz, codebreaker];
