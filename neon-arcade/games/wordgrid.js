'use strict';
const fs = require('fs');
const path = require('path');
const { rnd, pick, shuffle, winnersByScore } = require('./util');

/* ---------------------------------------------------------------- dictionary */
const DICT = new Set();
const TRIE = {};
(function loadWords() {
  for (const f of ['words.txt', 'custom-words.txt']) {
    let txt;
    try { txt = fs.readFileSync(path.join(__dirname, f), 'utf8'); } catch (e) { continue; }
    for (let w of txt.split(/\r?\n/)) {
      w = w.trim().toUpperCase();
      if (!/^[A-Z]{2,15}$/.test(w) || DICT.has(w)) continue;
      DICT.add(w);
      let n = TRIE;
      for (const ch of w) n = n[ch] || (n[ch] = {});
      n.$ = 1;
    }
  }
})();

/* ---------------------------------------------------------------- board */
const N = 15, CENTER = 112;
const HALF = ['T..d...T...d..T', '.D...t...t...D.', '..D...d.d...D..', 'd..D...d...D..d', '....D.....D....', '.t...t...t...t.', '..d...d.d...d..', 'T..d...D...d..T'];
const PREM = HALF.concat(HALF.slice(0, 7).reverse()).join('').split('');
const DIST = { A: [9, 1], B: [2, 3], C: [2, 3], D: [4, 2], E: [12, 1], F: [2, 4], G: [3, 2], H: [2, 4], I: [9, 1], J: [1, 8], K: [1, 5], L: [4, 1], M: [2, 3], N: [6, 1], O: [8, 1], P: [2, 3], Q: [1, 10], R: [6, 1], S: [4, 1], T: [6, 1], U: [4, 1], V: [2, 4], W: [2, 4], X: [1, 8], Y: [2, 4], Z: [1, 10], '?': [2, 0] };
const VAL = {}; for (const k in DIST) VAL[k] = DIST[k][1];
const VOWELS = new Set('AEIOU');
function makeBag() {
  const bag = []; let id = 0;
  for (const l in DIST) for (let k = 0; k < DIST[l][0]; k++) bag.push({ id: id++, l, v: DIST[l][1] });
  return shuffle(bag);
}
const nbrs = i => { const r = Math.floor(i / N), c = i % N, o = []; if (r > 0) o.push(i - N); if (r < N - 1) o.push(i + N); if (c > 0) o.push(i - 1); if (c < N - 1) o.push(i + 1); return o; };

// cells of the word through i in direction d ('h' | 'v') on board b
function wordAt(b, i, d) {
  const r = Math.floor(i / N), c = i % N, out = [];
  if (d === 'h') { let s = c; while (s > 0 && b[r * N + s - 1]) s--; for (let k = s; k < N && b[r * N + k]; k++) out.push(r * N + k); }
  else { let s = r; while (s > 0 && b[(s - 1) * N + c]) s--; for (let k = s; k < N && b[k * N + c]; k++) out.push(k * N + c); }
  return out;
}

// placed: [{i, l, v, b}] -> {err} | {score, words:[str], wordCells:[[i]]}
function evaluate(board, placed, first) {
  if (!placed.length) return { err: 'Place at least one tile.' };
  const idx = placed.map(p => p.i);
  if (new Set(idx).size !== idx.length) return { err: 'Two tiles on one square.' };
  if (idx.some(i => i < 0 || i >= N * N || board[i])) return { err: 'That square is already taken.' };
  const rows = new Set(idx.map(i => Math.floor(i / N))), cols = new Set(idx.map(i => i % N));
  let dir = null;
  if (placed.length > 1) { if (rows.size === 1) dir = 'h'; else if (cols.size === 1) dir = 'v'; else return { err: 'Tiles must sit in one row or one column.' }; }
  const tmp = board.slice();
  for (const p of placed) tmp[p.i] = { l: p.l, v: p.v, b: p.b, fresh: true };
  if (dir) {
    const step = dir === 'h' ? 1 : N, s = Math.min(...idx), e = Math.max(...idx);
    for (let i = s; i <= e; i += step) if (!tmp[i]) return { err: 'Your tiles must form one unbroken line.' };
  }
  if (first) {
    if (!idx.includes(CENTER)) return { err: 'The first word must cover the center star.' };
    if (placed.length < 2) return { err: 'The first word needs at least two letters.' };
  } else if (!placed.some(p => nbrs(p.i).some(j => board[j]))) return { err: 'Connect your word to tiles already on the board.' };
  if (!dir) dir = wordAt(tmp, idx[0], 'h').length > 1 ? 'h' : 'v';
  const other = dir === 'h' ? 'v' : 'h', wordCells = [];
  const main = wordAt(tmp, idx[0], dir); if (main.length > 1) wordCells.push(main);
  for (const i of idx) { const w = wordAt(tmp, i, other); if (w.length > 1) wordCells.push(w); }
  if (!wordCells.length) return { err: 'Words need at least two letters.' };
  const words = wordCells.map(cs => cs.map(i => tmp[i].l).join(''));
  const bad = words.filter(w => !DICT.has(w));
  if (bad.length) return { err: `${[...new Set(bad)].join(', ')} ${bad.length > 1 ? 'are' : 'is'} not in the dictionary.`, bad };
  let score = 0;
  for (const cs of wordCells) {
    let sum = 0, mult = 1;
    for (const i of cs) {
      let v = tmp[i].v;
      if (tmp[i].fresh) { const p = PREM[i]; if (p === 'd') v *= 2; else if (p === 't') v *= 3; else if (p === 'D') mult *= 2; else if (p === 'T') mult *= 3; }
      sum += v;
    }
    score += sum * mult;
  }
  if (placed.length === 7) score += 50;
  return { score, words, wordCells, bingo: placed.length === 7 };
}

/* ---------------------------------------------------------------- AI move generation (Appel–Jacobson) */
function crossSet(board, i, perp) {
  const step = perp === 'v' ? N : 1, r = Math.floor(i / N), c = i % N;
  const inLine = j => perp === 'v' ? j >= 0 && j < N * N : Math.floor(j / N) === r;
  let up = '', down = '';
  for (let j = i - step; inLine(j) && j >= 0 && board[j]; j -= step) up = board[j].l + up;
  for (let j = i + step; inLine(j) && j < N * N && board[j]; j += step) down += board[j].l;
  if (!up && !down) return null;
  const s = new Set();
  for (let k = 65; k <= 90; k++) { const ch = String.fromCharCode(k); if (DICT.has(up + ch + down)) s.add(ch); }
  void c;
  return s;
}
function genMoves(board, rackTiles, first, cap) {
  const rack = {}; for (const t of rackTiles) rack[t.l] = (rack[t.l] || 0) + 1;
  const out = []; let stop = false;
  const anchorAll = Array(N * N).fill(false);
  if (first) anchorAll[CENTER] = true;
  else for (let i = 0; i < N * N; i++) if (!board[i] && nbrs(i).some(j => board[j])) anchorAll[i] = true;
  for (const d of ['h', 'v']) {
    for (let line = 0; line < N; line++) {
      const cells = []; for (let k = 0; k < N; k++) cells.push(d === 'h' ? line * N + k : k * N + line);
      const L = cells.map(i => (board[i] ? board[i].l : null));
      const anchor = cells.map(i => anchorAll[i]);
      if (!anchor.some(Boolean)) continue;
      const cross = cells.map(i => (board[i] ? null : crossSet(board, i, d === 'h' ? 'v' : 'h')));
      for (let a = 0; a < N && !stop; a++) {
        if (!anchor[a]) continue;
        const extend = (node, pos, placed) => {
          if (stop) return;
          if (pos >= N || !L[pos]) {
            if (node.$ && pos > a) { out.push({ d, tiles: placed.map(p => ({ i: cells[p.pos], l: p.l, b: p.b })) }); if (out.length >= cap) { stop = true; return; } }
            if (pos >= N) return;
            for (const ch in node) {
              if (ch === '$') continue;
              if (cross[pos] && !cross[pos].has(ch)) continue;
              if (rack[ch] > 0) { rack[ch]--; placed.push({ pos, l: ch, b: false }); extend(node[ch], pos + 1, placed); placed.pop(); rack[ch]++; }
              if (rack['?'] > 0) { rack['?']--; placed.push({ pos, l: ch, b: true }); extend(node[ch], pos + 1, placed); placed.pop(); rack['?']++; }
            }
          } else { const ch = L[pos]; if (node[ch]) extend(node[ch], pos + 1, placed); }
        };
        if (a > 0 && L[a - 1]) {
          let s = a - 1; while (s > 0 && L[s - 1]) s--;
          let node = TRIE; for (let k = s; k < a && node; k++) node = node[L[k]];
          if (node) extend(node, a, []);
        } else {
          let limit = 0; for (let k = a - 1; k >= 0 && !L[k] && !anchor[k]; k--) limit++;
          const left = (part, node, lim) => {
            if (stop) return;
            extend(node, a, part.map((p, k) => ({ pos: a - part.length + k, l: p.l, b: p.b })));
            if (lim <= 0) return;
            for (const ch in node) {
              if (ch === '$') continue;
              if (rack[ch] > 0) { rack[ch]--; part.push({ l: ch, b: false }); left(part, node[ch], lim - 1); part.pop(); rack[ch]++; }
              if (rack['?'] > 0) { rack['?']--; part.push({ l: ch, b: true }); left(part, node[ch], lim - 1); part.pop(); rack['?']++; }
            }
          };
          left([], TRIE, limit);
        }
      }
    }
  }
  return out;
}
function leaveValue(rackTiles, used) {
  const left = rackTiles.filter(t => !used.has(t.id)).map(t => t.l);
  let v = 0; const cnt = {};
  for (const l of left) { cnt[l] = (cnt[l] || 0) + 1; if (l === '?') v += 22; else if (l === 'S') v += 7; else if (l === 'Q') v -= 7; else if ('JXZ'.includes(l)) v -= 2; }
  for (const l in cnt) if (cnt[l] > 1 && l !== '?') v -= 4 * (cnt[l] - 1);
  const vow = left.filter(l => VOWELS.has(l)).length, con = left.filter(l => l !== '?' && !VOWELS.has(l)).length;
  if (left.length) v -= 3 * Math.abs(vow - con);
  if (cnt.Q && !cnt.U) v -= 5;
  return v;
}
function assignIds(rackTiles, tiles) {
  const pool = rackTiles.slice(), out = [];
  for (const t of tiles) {
    const k = pool.findIndex(x => (t.b ? x.l === '?' : x.l === t.l));
    const tile = pool.splice(k, 1)[0];
    out.push({ id: tile.id, i: t.i, l: t.l });
  }
  return out;
}
function botAct(s, seat, diff) {
  const rack = s.racks[seat];
  const raw = genMoves(s.board, rack, s.first, diff === 'easy' ? 4000 : 12000);
  const scored = [];
  for (const m of raw) {
    const ev = evaluate(s.board, m.tiles.map(t => ({ i: t.i, l: t.l, v: t.b ? 0 : VAL[t.l], b: t.b })), s.first);
    if (!ev.err) scored.push({ m, score: ev.score, len: m.tiles.length, blanks: m.tiles.filter(t => t.b).length });
  }
  const swapBad = () => {
    const bad = rack.filter(t => t.l === 'Q' || 'VWKJXZ'.includes(t.l) || rack.filter(x => x.l === t.l).length > 1).map(t => t.id);
    return { type: 'exchange', ids: (bad.length ? bad : rack.map(t => t.id)).slice(0, 5) };
  };
  if (!scored.length) return s.bag.length >= 7 ? swapBad() : { type: 'pass' };
  let choice;
  if (diff === 'easy') {
    scored.sort((a, b) => a.score - b.score);
    const pool = scored.filter(x => x.len <= 4 && !x.blanks);
    const p = pool.length ? pool : scored;
    choice = p[Math.floor(p.length * (0.2 + Math.random() * 0.4))];
  } else if (diff === 'medium') {
    const best = Math.max(...scored.map(x => x.score));
    const pool = scored.filter(x => x.score >= best * 0.6 && (x.blanks === 0 || x.score >= 30));
    choice = pick(pool.length ? pool : scored);
  } else {
    for (const x of scored) { const used = new Set(assignIds(rack, x.m.tiles).map(t => t.id)); x.val = x.score + (s.bag.length ? leaveValue(rack, used) : -x.len * 0); }
    scored.sort((a, b) => b.val - a.val);
    choice = scored[0];
    if (choice.score < 8 && s.bag.length >= 7) return swapBad();
  }
  return { type: 'place', tiles: assignIds(rack, choice.m.tiles) };
}

/* ---------------------------------------------------------------- game module */
function draw(s, seat) { while (s.racks[seat].length < 7 && s.bag.length) s.racks[seat].push(s.bag.pop()); }
function log(s, t) { s.log.push(t); if (s.log.length > 20) s.log.shift(); }
function finish(s, outSeat) {
  const rem = s.racks.map(r => r.reduce((a, t) => a + t.v, 0));
  s.racks.forEach((r, i) => { s.scores[i] -= rem[i]; });
  if (outSeat >= 0) s.scores[outSeat] += rem.reduce((a, b) => a + b, 0);
  const w = winnersByScore(s.scores);
  const lead = outSeat >= 0 ? `${s.names[outSeat]} played out. ` : 'Too many turns without a score. ';
  if (s.n === 1) { s.over = { winners: [0], text: `${outSeat >= 0 ? 'You played out the bag. ' : ''}Final score ${s.scores[0]}.` }; return; }
  s.over = { winners: w, text: lead + (w.length > 1 ? `Tie at ${s.scores[w[0]]} points.` : `${s.names[w[0]]} wins with ${s.scores[w[0]]} points.`) };
}
function nextTurn(s) { s.turn = (s.turn + 1) % s.n; }

module.exports = {
  id: 'wordgrid', name: 'Scrabble', icon: 'Ⓢ', min: 1, max: 4, tag: 'Brain',
  desc: 'Crossword tile game on a 15×15 grid with premium squares and a 111,000-word dictionary.',
  how: ['Tap a tile, then a square. Or tap a square and type. Enter plays, Backspace takes back.', 'Every new word must connect to the board. The first one covers the star.', 'DL/TL multiply a letter, DW/TW the whole word. Use all 7 tiles for +50.'],
  dictionarySize: DICT.size,
  setup(pl) {
    const s = { n: pl.length, names: pl.map(p => p.name), board: Array(N * N).fill(null), bag: makeBag(), racks: pl.map(() => []), scores: pl.map(() => 0), turn: 0, first: true, scoreless: 0, last: null, log: [], over: null };
    for (let i = 0; i < s.n; i++) draw(s, i);
    return s;
  },
  actors: s => (s.over ? [] : [s.turn]),
  move(s, seat, a) {
    const rack = s.racks[seat];
    if (a.type === 'place') {
      const tiles = Array.isArray(a.tiles) ? a.tiles : [];
      if (!tiles.length || tiles.length > 7) return 'Place at least one tile.';
      const ids = new Set(), placed = [];
      for (const t of tiles) {
        const tile = rack.find(x => x.id === t.id);
        if (!tile || ids.has(t.id)) return 'Those tiles are not on your rack.';
        ids.add(t.id);
        let l = tile.l;
        if (l === '?') { l = String(t.l || '').toUpperCase(); if (!/^[A-Z]$/.test(l)) return 'Pick a letter for the blank tile.'; }
        placed.push({ i: t.i | 0, l, v: tile.v, b: tile.l === '?' });
      }
      const ev = evaluate(s.board, placed, s.first);
      if (ev.err) return ev.err;
      for (const p of placed) s.board[p.i] = { l: p.l, v: p.v, b: p.b };
      s.racks[seat] = rack.filter(x => !ids.has(x.id));
      s.scores[seat] += ev.score; s.first = false; s.scoreless = 0;
      s.last = { by: seat, cells: placed.map(p => p.i), words: ev.words, score: ev.score };
      log(s, `${s.names[seat]} played ${ev.words.join(', ')} for ${ev.score}${ev.bingo ? ' (all seven tiles, +50)' : ''}.`);
      draw(s, seat);
      if (!s.racks[seat].length && !s.bag.length) { finish(s, seat); return null; }
      nextTurn(s); return null;
    }
    if (a.type === 'exchange') {
      const ids = new Set(Array.isArray(a.ids) ? a.ids : []);
      const out = rack.filter(t => ids.has(t.id));
      if (!out.length) return 'Pick the tiles you want to swap.';
      if (s.bag.length < 7) return 'Swapping needs at least 7 tiles in the bag.';
      s.racks[seat] = rack.filter(t => !ids.has(t.id));
      draw(s, seat);
      s.bag.push(...out); shuffle(s.bag);
      s.scoreless++; s.last = null;
      log(s, `${s.names[seat]} swapped ${out.length} tile${out.length > 1 ? 's' : ''}.`);
    } else if (a.type === 'pass') {
      s.scoreless++; s.last = null; log(s, `${s.names[seat]} passed.`);
    } else return 'Unknown action.';
    if (s.scoreless >= 2 * s.n) { finish(s, -1); return null; }
    nextTurn(s); return null;
  },
  botAct,
  botDelay: () => 1200 + rnd(1200),
  view(s, seat) {
    return {
      board: s.board, prem: PREM.join(''), rack: seat >= 0 ? s.racks[seat] : [], counts: s.racks.map(r => r.length),
      bag: s.bag.length, scores: s.scores, turn: s.turn, first: s.first, last: s.last, log: s.log.slice(-5), over: s.over, vals: VAL
    };
  },
  _test: { evaluate, genMoves, DICT }
};
