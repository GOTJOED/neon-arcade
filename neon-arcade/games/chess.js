'use strict';
const { pick, rnd } = require('./util');

const KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KG = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const DI = [[-1,-1],[-1,1],[1,-1],[1,1]];
const OR = [[-1,0],[1,0],[0,-1],[0,1]];
const inb = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const col = p => (p ? (p < 'a' ? 'w' : 'b') : null);
const opp = s => (s === 'w' ? 'b' : 'w');

function initBoard() {
  const back = 'rnbqkbnr', b = Array(64).fill(null);
  for (let c = 0; c < 8; c++) { b[c] = back[c]; b[8 + c] = 'p'; b[48 + c] = 'P'; b[56 + c] = back[c].toUpperCase(); }
  return b;
}

function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7, w = by === 'w';
  const pr = w ? r + 1 : r - 1, P = w ? 'P' : 'p';
  for (const dc of [-1, 1]) if (inb(pr, c + dc) && b[pr * 8 + c + dc] === P) return true;
  const N = w ? 'N' : 'n', K = w ? 'K' : 'k', B = w ? 'B' : 'b', R = w ? 'R' : 'r', Q = w ? 'Q' : 'q';
  for (const [dr, dc] of KN) { const rr = r + dr, cc = c + dc; if (inb(rr, cc) && b[rr * 8 + cc] === N) return true; }
  for (const [dr, dc] of KG) { const rr = r + dr, cc = c + dc; if (inb(rr, cc) && b[rr * 8 + cc] === K) return true; }
  for (const [dr, dc] of DI) { let rr = r + dr, cc = c + dc; while (inb(rr, cc)) { const p = b[rr * 8 + cc]; if (p) { if (p === B || p === Q) return true; break; } rr += dr; cc += dc; } }
  for (const [dr, dc] of OR) { let rr = r + dr, cc = c + dc; while (inb(rr, cc)) { const p = b[rr * 8 + cc]; if (p) { if (p === R || p === Q) return true; break; } rr += dr; cc += dc; } }
  return false;
}

function gen(pos) {
  const b = pos.board, side = pos.turn, mv = [];
  const add = (f, t, x) => mv.push(Object.assign({ f, t }, x || {}));
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p || col(p) !== side) continue;
    const r = sq >> 3, c = sq & 7, t = p.toLowerCase();
    if (t === 'p') {
      const d = side === 'w' ? -1 : 1, start = side === 'w' ? 6 : 1, last = side === 'w' ? 0 : 7;
      const pushP = (to, x) => { if ((to >> 3) === last) { for (const pr of 'qrbn') add(sq, to, Object.assign({ promo: pr }, x)); } else add(sq, to, x); };
      const r1 = r + d;
      if (inb(r1, c) && !b[r1 * 8 + c]) {
        pushP(r1 * 8 + c);
        if (r === start && !b[(r + 2 * d) * 8 + c]) add(sq, (r + 2 * d) * 8 + c);
      }
      for (const dc of [-1, 1]) {
        const cc = c + dc; if (!inb(r1, cc)) continue;
        const to = r1 * 8 + cc;
        if (b[to] && col(b[to]) !== side) pushP(to);
        else if (to === pos.ep) add(sq, to, { ep: true });
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, dc] of (t === 'n' ? KN : KG)) {
        const rr = r + dr, cc = c + dc; if (!inb(rr, cc)) continue;
        const to = rr * 8 + cc; if (!b[to] || col(b[to]) !== side) add(sq, to);
      }
      if (t === 'k') {
        const o = opp(side), cs = pos.castle;
        if (side === 'w' && sq === 60) {
          if (cs.K && !b[61] && !b[62] && b[63] === 'R' && !attacked(b, 60, o) && !attacked(b, 61, o) && !attacked(b, 62, o)) add(60, 62, { castle: 'K' });
          if (cs.Q && !b[59] && !b[58] && !b[57] && b[56] === 'R' && !attacked(b, 60, o) && !attacked(b, 59, o) && !attacked(b, 58, o)) add(60, 58, { castle: 'Q' });
        }
        if (side === 'b' && sq === 4) {
          if (cs.k && !b[5] && !b[6] && b[7] === 'r' && !attacked(b, 4, o) && !attacked(b, 5, o) && !attacked(b, 6, o)) add(4, 6, { castle: 'k' });
          if (cs.q && !b[3] && !b[2] && !b[1] && b[0] === 'r' && !attacked(b, 4, o) && !attacked(b, 3, o) && !attacked(b, 2, o)) add(4, 2, { castle: 'q' });
        }
      }
    } else {
      const dirs = t === 'b' ? DI : t === 'r' ? OR : DI.concat(OR);
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (inb(rr, cc)) {
          const to = rr * 8 + cc;
          if (b[to]) { if (col(b[to]) !== side) add(sq, to); break; }
          add(sq, to); rr += dr; cc += dc;
        }
      }
    }
  }
  return mv;
}

const ROOK = { K: [63, 61], Q: [56, 59], k: [7, 5], q: [0, 3] };
function make(pos, m) {
  const b = pos.board.slice(), side = pos.turn, p = b[m.f];
  let cap = b[m.t];
  b[m.t] = p; b[m.f] = null;
  if (m.ep) { const cs = m.t + (side === 'w' ? 8 : -8); cap = b[cs]; b[cs] = null; }
  if (m.promo) b[m.t] = side === 'w' ? m.promo.toUpperCase() : m.promo;
  if (m.castle) { const [a, z] = ROOK[m.castle]; b[z] = b[a]; b[a] = null; }
  const c = { K: pos.castle.K, Q: pos.castle.Q, k: pos.castle.k, q: pos.castle.q };
  if (p === 'K') { c.K = c.Q = false; } else if (p === 'k') { c.k = c.q = false; }
  if (m.f === 63 || m.t === 63) c.K = false;
  if (m.f === 56 || m.t === 56) c.Q = false;
  if (m.f === 7 || m.t === 7) c.k = false;
  if (m.f === 0 || m.t === 0) c.q = false;
  const pawn = p === 'P' || p === 'p';
  return { board: b, turn: opp(side), castle: c, ep: pawn && Math.abs(m.t - m.f) === 16 ? (m.f + m.t) / 2 : -1, half: pawn || cap ? 0 : pos.half + 1 };
}
const kingSq = (b, s) => b.indexOf(s === 'w' ? 'K' : 'k');
function legal(pos) {
  const out = [];
  for (const m of gen(pos)) { const n = make(pos, m); if (!attacked(n.board, kingSq(n.board, pos.turn), n.turn)) out.push(m); }
  return out;
}
const inCheck = pos => attacked(pos.board, kingSq(pos.board, pos.turn), opp(pos.turn));

// ---------- evaluation
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PST = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
};
function evaluate(b) {
  let s = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq]; if (!p) continue;
    const t = p.toLowerCase();
    if (p < 'a') s += VAL[t] + PST[t][sq]; else s -= VAL[t] + PST[t][sq ^ 56];
  }
  return s;
}
const evalSide = pos => (pos.turn === 'w' ? evaluate(pos.board) : -evaluate(pos.board));
function order(ms, b) {
  for (const m of ms) { const v = b[m.t]; m.o = (v ? VAL[v.toLowerCase()] * 10 - VAL[b[m.f].toLowerCase()] : 0) + (m.promo === 'q' ? 900 : 0) + (m.ep ? 900 : 0); }
  return ms.sort((a, c) => c.o - a.o);
}
function quiesce(pos, a, beta, d, ctx) {
  ctx.nodes++;
  const stand = evalSide(pos);
  if (stand >= beta) return stand;
  if (stand > a) a = stand;
  if (d >= 4 || ctx.nodes > ctx.max) return a;
  const caps = order(gen(pos).filter(m => pos.board[m.t] || m.ep || m.promo === 'q'), pos.board);
  for (const m of caps) {
    const n = make(pos, m);
    if (attacked(n.board, kingSq(n.board, pos.turn), n.turn)) continue;
    const sc = -quiesce(n, -beta, -a, d + 1, ctx);
    if (sc >= beta) return sc;
    if (sc > a) a = sc;
  }
  return a;
}
function search(pos, depth, a, beta, ply, ctx) {
  if (depth <= 0) return ctx.q ? quiesce(pos, a, beta, 0, ctx) : evalSide(pos);
  ctx.nodes++;
  if (ctx.nodes > ctx.max) return evalSide(pos);
  const ms = legal(pos);
  if (!ms.length) return inCheck(pos) ? -100000 + ply : 0;
  order(ms, pos.board);
  let best = -Infinity;
  for (const m of ms) {
    const sc = -search(make(pos, m), depth - 1, -beta, -a, ply + 1, ctx);
    if (sc > best) best = sc;
    if (sc > a) a = sc;
    if (a >= beta) break;
  }
  return best;
}
function bestMove(pos, depth, q, noise, max) {
  const ms = order(legal(pos), pos.board), ctx = { nodes: 0, q, max };
  let best = ms[0], bs = -Infinity, a = -Infinity;
  for (const m of ms) {
    let sc = -search(make(pos, m), depth - 1, -Infinity, -(a - noise), 1, ctx);
    if (sc > a) a = sc;
    sc += Math.random() * noise;
    if (sc > bs) { bs = sc; best = m; }
  }
  return best;
}

function insufficient(b) {
  const rest = b.filter(p => p && p.toLowerCase() !== 'k');
  return rest.length === 0 || (rest.length === 1 && 'nb'.includes(rest[0].toLowerCase()));
}
const sqName = sq => 'abcdefgh'[sq & 7] + (8 - (sq >> 3));
function note(pos, m) {
  if (m.castle) return m.castle.toLowerCase() === 'k' ? 'O-O' : 'O-O-O';
  const p = pos.board[m.f].toLowerCase();
  return (p === 'p' ? '' : p.toUpperCase()) + sqName(m.f) + (pos.board[m.t] || m.ep ? 'x' : '-') + sqName(m.t) + (m.promo ? '=' + m.promo.toUpperCase() : '');
}
function captured(b) {
  const start = { q: 1, r: 2, b: 2, n: 2, p: 8 }, out = { w: [], b: [] };
  for (const side of ['w', 'b']) for (const t in start) {
    const have = b.filter(x => x && col(x) === side && x.toLowerCase() === t).length;
    for (let k = have; k < start[t]; k++) out[side].push(t);
  }
  return out;
}

function apply(s, m) {
  const pos = s.pos, n = make(pos, m), mover = s.turn;
  let txt = note(pos, m);
  s.pos = n; s.last = { f: m.f, t: m.t };
  const key = n.board.map(x => x || '.').join('') + n.turn + (n.castle.K ? 'K' : '') + (n.castle.Q ? 'Q' : '') + (n.castle.k ? 'k' : '') + (n.castle.q ? 'q' : '') + n.ep;
  s.reps[key] = (s.reps[key] || 0) + 1;
  const ms = legal(n), chk = inCheck(n);
  if (!ms.length) {
    if (chk) { txt += '#'; s.over = { winners: [mover], text: `Checkmate. ${s.names[mover]} wins.` }; }
    else s.over = { winners: [], text: 'Stalemate. The game is drawn.' };
  } else {
    if (chk) txt += '+';
    if (n.half >= 100) s.over = { winners: [], text: 'Draw by the 50-move rule.' };
    else if (s.reps[key] >= 3) s.over = { winners: [], text: 'Draw by threefold repetition.' };
    else if (insufficient(n.board)) s.over = { winners: [], text: 'Draw by insufficient material.' };
  }
  s.hist.push(txt);
  s.turn = 1 - mover;
}

module.exports = {
  id: 'chess', name: 'Chess', icon: '♛', min: 2, max: 2, tag: 'Strategy',
  desc: 'Full-rules chess. Castling, en passant, promotion, draws by repetition and the 50-move rule.',
  how: ['Tap one of your pieces, then a highlighted square.', 'You play white as seat 1, black as seat 2.', 'Checkmate wins. Stalemate, repetition and dead positions draw.'],
  setup(pl) {
    return { pos: { board: initBoard(), turn: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0 }, turn: 0, last: null, hist: [], reps: {}, over: null, names: pl.map(p => p.name) };
  },
  actors: s => (s.over ? [] : [s.turn]),
  move(s, seat, a) {
    const f = a.f | 0, t = a.t | 0;
    const ms = legal(s.pos).filter(m => m.f === f && m.t === t);
    if (!ms.length) return 'That move is not legal.';
    const promo = 'qrbn'.includes(a.promo) && a.promo ? a.promo : 'q';
    apply(s, ms.find(m => !m.promo || m.promo === promo) || ms[0]);
    return null;
  },
  botAct(s, seat, diff) {
    const pos = s.pos; let m;
    if (diff === 'easy') m = Math.random() < 0.45 ? pick(legal(pos)) : bestMove(pos, 1, false, 60, 1e9);
    else if (diff === 'medium') m = bestMove(pos, 2, true, 20, 40000);
    else m = bestMove(pos, 3, true, 6, 160000);
    return { f: m.f, t: m.t, promo: m.promo };
  },
  botDelay: () => 350 + rnd(500),
  view(s, seat) {
    const mine = !s.over && s.turn === seat;
    return {
      board: s.pos.board, turn: s.turn, color: seat === 0 ? 'w' : seat === 1 ? 'b' : null,
      legal: mine ? legal(s.pos).map(m => [m.f, m.t, m.promo || '']) : [],
      last: s.last, check: inCheck(s.pos) ? kingSq(s.pos.board, s.pos.turn) : -1,
      hist: s.hist, captured: captured(s.pos.board), over: s.over
    };
  },
  _test: { legal, make, initBoard }
};
