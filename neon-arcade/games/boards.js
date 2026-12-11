'use strict';
const { rnd, pick, winnersByScore, turnActors } = require('./util');
const D8 = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const D4 = [[0,1],[1,0],[1,1],[1,-1]];

/* ======================= CONNECT FOUR ======================= */
function c4drop(g, c) { for (let r = 5; r >= 0; r--) if (g[r * 7 + c] < 0) return r; return -1; }
function c4line(g, r, c, p) {
  for (const [dr, dc] of D4) {
    const cells = [r * 7 + c];
    for (const s of [1, -1]) { let rr = r + dr * s, cc = c + dc * s; while (rr >= 0 && rr < 6 && cc >= 0 && cc < 7 && g[rr * 7 + cc] === p) { cells.push(rr * 7 + cc); rr += dr * s; cc += dc * s; } }
    if (cells.length >= 4) return cells;
  }
  return null;
}
const C4W = [];
for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const [dr, dc] of D4) {
  const w = []; for (let k = 0; k < 4; k++) { const rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr > 5 || cc < 0 || cc > 6) break; w.push(rr * 7 + cc); }
  if (w.length === 4) C4W.push(w);
}
function c4eval(g, p) {
  let s = 0;
  for (let r = 0; r < 6; r++) { const v = g[r * 7 + 3]; if (v === p) s += 4; else if (v === 1 - p) s -= 4; }
  for (const w of C4W) {
    let m = 0, o = 0;
    for (const i of w) { if (g[i] === p) m++; else if (g[i] === 1 - p) o++; }
    if (m && o) continue;
    if (m === 3) s += 9; else if (m === 2) s += 3;
    if (o === 3) s -= 10; else if (o === 2) s -= 3;
  }
  return s;
}
const C4O = [3, 2, 4, 1, 5, 0, 6];
function c4search(g, d, a, b, p) {
  let best = -Infinity, any = false;
  for (const c of C4O) {
    const r = c4drop(g, c); if (r < 0) continue;
    any = true; g[r * 7 + c] = p;
    let sc;
    if (c4line(g, r, c, p)) sc = 100000 + d;
    else if (d <= 1) sc = c4eval(g, p);
    else sc = -c4search(g, d - 1, -b, -a, 1 - p);
    g[r * 7 + c] = -1;
    if (sc > best) best = sc;
    if (best > a) a = best;
    if (a >= b) break;
  }
  return any ? best : 0;
}
function c4bot(g, p, diff) {
  const moves = C4O.filter(c => g[c] < 0);
  const test = (c, q) => { const r = c4drop(g, c); g[r * 7 + c] = q; const w = !!c4line(g, r, c, q); g[r * 7 + c] = -1; return w; };
  if (diff === 'easy') {
    if (Math.random() < 0.6) { const w = moves.find(c => test(c, p)); if (w != null) return w; const bl = moves.find(c => test(c, 1 - p)); if (bl != null) return bl; }
    return pick(moves);
  }
  const depth = diff === 'medium' ? 4 : 7;
  let best = [], bs = -Infinity;
  for (const c of moves) {
    const r = c4drop(g, c); g[r * 7 + c] = p;
    let sc = c4line(g, r, c, p) ? 1e7 : -c4search(g, depth - 1, -Infinity, diff === 'hard' ? -(bs - 1) : Infinity, 1 - p);
    g[r * 7 + c] = -1;
    if (diff === 'medium') sc += rnd(6);
    if (sc > bs) { bs = sc; best = [c]; } else if (sc === bs) best.push(c);
  }
  return pick(best);
}
const connect4 = {
  id: 'connect4', name: 'Connect 4', icon: '◉', min: 2, max: 2, tag: 'Strategy',
  desc: 'The classic vertical four-in-a-row on a plasma grid. Drop discs and line up four before they do.',
  how: ['Tap a column to drop a disc.', 'Four in a row (any direction) wins.', 'A full grid is a draw.'],
  setup: pl => ({ g: Array(42).fill(-1), turn: 0, last: -1, line: null, over: null, names: pl.map(p => p.name) }),
  actors: turnActors,
  move(s, seat, a) {
    const c = a.col | 0; if (c < 0 || c > 6) return 'Pick a column.';
    const r = c4drop(s.g, c); if (r < 0) return 'That column is full.';
    s.g[r * 7 + c] = seat; s.last = r * 7 + c;
    const l = c4line(s.g, r, c, seat);
    if (l) { s.line = l; s.over = { winners: [seat], text: `${s.names[seat]} connected four.` }; }
    else if (s.g.every(x => x >= 0)) s.over = { winners: [], text: 'The grid is full. Draw.' };
    else s.turn = 1 - seat;
    return null;
  },
  botAct: (s, seat, d) => ({ col: c4bot(s.g.slice(), seat, d) }),
  view: s => ({ g: s.g, turn: s.turn, last: s.last, line: s.line, over: s.over })
};

/* ======================= REVERSI ======================= */
const RW = [100,-20,10,5,5,10,-20,100, -20,-50,-2,-2,-2,-2,-50,-20, 10,-2,-1,-1,-1,-1,-2,10, 5,-2,-1,-1,-1,-1,-2,5, 5,-2,-1,-1,-1,-1,-2,5, 10,-2,-1,-1,-1,-1,-2,10, -20,-50,-2,-2,-2,-2,-50,-20, 100,-20,10,5,5,10,-20,100];
function rvFlips(g, i, p) {
  if (g[i] >= 0) return [];
  const r = i >> 3, c = i & 7, out = [];
  for (const [dr, dc] of D8) {
    let rr = r + dr, cc = c + dc; const line = [];
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && g[rr * 8 + cc] === 1 - p) { line.push(rr * 8 + cc); rr += dr; cc += dc; }
    if (line.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && g[rr * 8 + cc] === p) out.push(...line);
  }
  return out;
}
function rvMoves(g, p) { const m = []; for (let i = 0; i < 64; i++) if (g[i] < 0 && rvFlips(g, i, p).length) m.push(i); return m; }
function rvEval(g, p) {
  let s = 0;
  for (let i = 0; i < 64; i++) { if (g[i] === p) s += RW[i]; else if (g[i] === 1 - p) s -= RW[i]; }
  return s + (rvMoves(g, p).length - rvMoves(g, 1 - p).length) * 5;
}
function rvSearch(g, d, a, b, p) {
  const ms = rvMoves(g, p);
  if (!ms.length) {
    if (!rvMoves(g, 1 - p).length) { let df = 0; for (const x of g) { if (x === p) df++; else if (x === 1 - p) df--; } return df * 1000; }
    return -rvSearch(g, d, -b, -a, 1 - p);
  }
  if (d === 0) return rvEval(g, p);
  let best = -Infinity;
  for (const i of ms) {
    const h = g.slice(); h[i] = p; for (const x of rvFlips(g, i, p)) h[x] = p;
    const sc = -rvSearch(h, d - 1, -b, -a, 1 - p);
    if (sc > best) best = sc; if (best > a) a = best; if (a >= b) break;
  }
  return best;
}
function rvBot(g, p, diff) {
  const ms = rvMoves(g, p);
  if (diff === 'easy') return Math.random() < 0.3 ? ms.slice().sort((x, y) => RW[y] - RW[x])[0] : pick(ms);
  let best = [], bs = -Infinity;
  for (const i of ms) {
    const h = g.slice(); h[i] = p; for (const x of rvFlips(g, i, p)) h[x] = p;
    const sc = diff === 'medium' ? RW[i] * 2 + rvFlips(g, i, p).length + rnd(8) : -rvSearch(h, 4, -Infinity, Infinity, 1 - p);
    if (sc > bs) { bs = sc; best = [i]; } else if (sc === bs) best.push(i);
  }
  return pick(best);
}
function rvCount(g) { let a = 0, b = 0; for (const x of g) { if (x === 0) a++; else if (x === 1) b++; } return [a, b]; }
const reversi = {
  id: 'reversi', name: 'Reversi', icon: '◐', min: 2, max: 2, tag: 'Strategy',
  desc: 'Flip the grid to your color. Corners are everything.',
  how: ['Place a disc so it brackets enemy discs in a line.', 'Every bracketed disc flips to your color.', 'No legal move means you pass. Most discs at the end wins.'],
  setup(pl) { const g = Array(64).fill(-1); g[27] = 1; g[28] = 0; g[35] = 0; g[36] = 1; return { g, turn: 0, last: -1, flipped: [], msg: '', over: null, names: pl.map(p => p.name) }; },
  actors: turnActors,
  move(s, seat, a) {
    const i = a.i | 0; if (i < 0 || i > 63) return 'Pick a square.';
    const f = rvFlips(s.g, i, seat); if (!f.length) return 'That square flips nothing.';
    s.g[i] = seat; for (const x of f) s.g[x] = seat;
    s.last = i; s.flipped = f; s.msg = '';
    const o = 1 - seat;
    if (rvMoves(s.g, o).length) s.turn = o;
    else if (rvMoves(s.g, seat).length) s.msg = `${s.names[o]} has no legal move and passes.`;
    else {
      const [x, y] = rvCount(s.g);
      s.over = x === y ? { winners: [], text: `Draw, ${x} to ${y}.` } : { winners: [x > y ? 0 : 1], text: `${s.names[x > y ? 0 : 1]} wins ${Math.max(x, y)} to ${Math.min(x, y)}.` };
    }
    return null;
  },
  botAct: (s, seat, d) => ({ i: rvBot(s.g, seat, d) }),
  view: (s, seat) => ({ g: s.g, turn: s.turn, last: s.last, flipped: s.flipped, msg: s.msg, scores: rvCount(s.g), moves: !s.over && s.turn === seat ? rvMoves(s.g, seat) : [], over: s.over })
};

/* ======================= ULTIMATE TIC-TAC-TOE ======================= */
const L3 = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const utWin = (arr, p) => L3.some(l => arr[l[0]] === p && arr[l[1]] === p && arr[l[2]] === p);
function utBoards(s) { return s.next >= 0 && s.big[s.next] === -1 ? [s.next] : [0,1,2,3,4,5,6,7,8].filter(b => s.big[b] === -1); }
function utMoves(s) { const m = []; for (const b of utBoards(s)) for (let i = 0; i < 9; i++) if (s.cells[b * 9 + i] < 0) m.push(b * 9 + i); return m; }
function utPlay(s, k, p) {
  s.cells[k] = p;
  const b = Math.floor(k / 9), i = k % 9, sub = s.cells.slice(b * 9, b * 9 + 9);
  if (utWin(sub, p)) s.big[b] = p; else if (sub.every(x => x >= 0)) s.big[b] = 2;
  s.next = s.big[i] === -1 ? i : -1;
  if (utWin(s.big, p)) s.win = p;
  else if (s.big.every(x => x !== -1)) { const c0 = s.big.filter(x => x === 0).length, c1 = s.big.filter(x => x === 1).length; s.win = c0 > c1 ? 0 : c1 > c0 ? 1 : 2; }
}
const utClone = s => ({ cells: s.cells.slice(), big: s.big.slice(), next: s.next, win: s.win });
function utPlayout(st, p) { const s = utClone(st); let q = p; while (s.win < 0) { const ms = utMoves(s); if (!ms.length) return 2; utPlay(s, pick(ms), q); q = 1 - q; } return s.win; }
function utBot(st, p, diff) {
  const ms = utMoves(st);
  for (const k of ms) { const s = utClone(st); utPlay(s, k, p); if (s.win === p) return k; }
  if (diff === 'easy') {
    if (Math.random() < 0.5) for (const k of ms) { const b = Math.floor(k / 9), sub = st.cells.slice(b * 9, b * 9 + 9); sub[k % 9] = p; if (utWin(sub, p)) return k; }
    return pick(ms);
  }
  const per = Math.max(6, Math.floor((diff === 'hard' ? 9000 : 1500) / ms.length));
  let best = ms[0], bs = -1;
  for (const k of ms) {
    const s = utClone(st); utPlay(s, k, p);
    let sc = 0;
    if (s.win >= 0) sc = s.win === p ? per : s.win === 2 ? per / 2 : 0;
    else for (let t = 0; t < per; t++) { const w = utPlayout(s, 1 - p); sc += w === p ? 1 : w === 2 ? 0.5 : 0; }
    sc += Math.random() * 0.5;
    if (sc > bs) { bs = sc; best = k; }
  }
  return best;
}
const uttt = {
  id: 'uttt', name: 'Ultimate Tic-Tac-Toe', icon: '#', min: 2, max: 2, tag: 'Brain',
  desc: 'Nine boards inside one. Where you play decides where your rival must play next.',
  how: ['Win a small board to claim that square of the big board.', 'The cell you pick sends your opponent to the matching board.', 'Sent to a finished board? Play anywhere. Three big squares in a row wins.'],
  setup: pl => ({ cells: Array(81).fill(-1), big: Array(9).fill(-1), next: -1, win: -1, turn: 0, last: -1, over: null, names: pl.map(p => p.name) }),
  actors: turnActors,
  move(s, seat, a) {
    const k = a.k | 0;
    if (!utMoves(s).includes(k)) return 'You cannot play there.';
    utPlay(s, k, seat); s.last = k;
    if (s.win >= 0) {
      s.over = s.win === 2 ? { winners: [], text: 'Every board is settled. Draw.' } : { winners: [s.win], text: `${s.names[s.win]} takes the grid.` };
    } else s.turn = 1 - seat;
    return null;
  },
  botAct: (s, seat, d) => ({ k: utBot(s, seat, d) }),
  view: (s, seat) => ({ cells: s.cells, big: s.big, turn: s.turn, last: s.last, allow: s.over ? [] : utBoards(s), mine: !s.over && s.turn === seat, over: s.over })
};

/* ======================= DOTS & BOXES ======================= */
const DR = 5, DC = 5;
const DB_ALL = [];
for (let r = 0; r <= DR; r++) for (let c = 0; c < DC; c++) DB_ALL.push(`h:${r}:${c}`);
for (let r = 0; r < DR; r++) for (let c = 0; c <= DC; c++) DB_ALL.push(`v:${r}:${c}`);
const DB_SET = new Set(DB_ALL);
const boxSides = (r, c) => [`h:${r}:${c}`, `h:${r + 1}:${c}`, `v:${r}:${c}`, `v:${r}:${c + 1}`];
const EB = {};
for (const id of DB_ALL) {
  const [t, rs, cs] = id.split(':'), r = +rs, c = +cs, out = [];
  if (t === 'h') { if (r > 0) out.push([r - 1, c]); if (r < DR) out.push([r, c]); }
  else { if (c > 0) out.push([r, c - 1]); if (c < DC) out.push([r, c]); }
  EB[id] = out;
}
const sidesOf = (E, r, c) => boxSides(r, c).filter(x => E[x] !== undefined).length;
function dbBot(s, p, diff) {
  const free = DB_ALL.filter(x => s.e[x] === undefined);
  const completes = free.filter(x => EB[x].some(([r, c]) => sidesOf(s.e, r, c) === 3));
  const safe = free.filter(x => EB[x].every(([r, c]) => sidesOf(s.e, r, c) < 2));
  if (diff === 'easy') {
    if (completes.length && Math.random() < 0.7) return pick(completes);
    if (safe.length && Math.random() < 0.5) return pick(safe);
    return pick(free);
  }
  if (completes.length) return pick(completes);
  if (safe.length) return pick(safe);
  if (diff === 'medium') return pick(free);
  let best = [], bs = Infinity;
  for (const x of free) {
    const E = Object.assign({}, s.e); E[x] = p;
    let given = 0;
    for (;;) {
      const c = DB_ALL.find(y => E[y] === undefined && EB[y].some(([r, cc]) => sidesOf(E, r, cc) === 3));
      if (!c) break;
      E[c] = 1; given += EB[c].filter(([r, cc]) => sidesOf(E, r, cc) === 4).length;
    }
    if (given < bs) { bs = given; best = [x]; } else if (given === bs) best.push(x);
  }
  return pick(best);
}
const dots = {
  id: 'dots', name: 'Dots & Boxes', icon: '⬚', min: 2, max: 4, tag: 'Brain',
  desc: 'Draw lines, close boxes, avoid handing over chains.',
  how: ['Tap the gap between two dots to draw a line.', 'Close the fourth side of a box to claim it and move again.', 'Most boxes when the grid is full wins.'],
  setup: pl => ({ e: {}, boxes: Array(DR * DC).fill(-1), scores: pl.map(() => 0), n: pl.length, turn: 0, lastE: null, over: null, names: pl.map(p => p.name) }),
  actors: turnActors,
  move(s, seat, a) {
    const id = String(a.e || '');
    if (!DB_SET.has(id) || s.e[id] !== undefined) return 'That line is already drawn.';
    s.e[id] = seat; s.lastE = id;
    let made = 0;
    for (const [r, c] of EB[id]) if (sidesOf(s.e, r, c) === 4 && s.boxes[r * DC + c] < 0) { s.boxes[r * DC + c] = seat; made++; }
    s.scores[seat] += made;
    if (s.boxes.every(x => x >= 0)) {
      const w = winnersByScore(s.scores);
      s.over = { winners: w, text: w.length > 1 ? `Tie at ${s.scores[w[0]]} boxes.` : `${s.names[w[0]]} wins with ${s.scores[w[0]]} boxes.` };
    } else if (!made) s.turn = (s.turn + 1) % s.n;
    return null;
  },
  botAct: (s, seat, d) => ({ e: dbBot(s, seat, d) }),
  view: s => ({ R: DR, C: DC, e: s.e, boxes: s.boxes, scores: s.scores, turn: s.turn, lastE: s.lastE, over: s.over })
};

module.exports = [connect4, reversi, uttt, dots];
