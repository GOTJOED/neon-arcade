'use strict';
const { rnd, pick, shuffle, winnersByScore } = require('./util');

/* =========================== TEXAS HOLD'EM =========================== */
const RANKS = '23456789TJQKA', SUITS = 'shdc';
const HAND_NAMES = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];
function deck52() { const d = []; for (const r of RANKS) for (const s of SUITS) d.push(r + s); return d; }
function eval5(cs) {
  const rs = cs.map(c => RANKS.indexOf(c[0]) + 2).sort((a, b) => b - a);
  const flush = cs[0][1] === cs[1][1] && cs[0][1] === cs[2][1] && cs[0][1] === cs[3][1] && cs[0][1] === cs[4][1];
  const cnt = {}; for (const r of rs) cnt[r] = (cnt[r] || 0) + 1;
  const groups = Object.keys(cnt).map(r => [cnt[r], +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let sh = 0;
  if (groups.length === 5) { if (rs[0] - rs[4] === 4) sh = rs[0]; else if (rs[0] === 14 && rs[1] === 5) sh = 5; }
  let cat, tb;
  if (sh && flush) { cat = 8; tb = [sh]; }
  else if (groups[0][0] === 4) { cat = 7; tb = [groups[0][1], groups[1][1]]; }
  else if (groups[0][0] === 3 && groups[1][0] === 2) { cat = 6; tb = [groups[0][1], groups[1][1]]; }
  else if (flush) { cat = 5; tb = rs; }
  else if (sh) { cat = 4; tb = [sh]; }
  else if (groups[0][0] === 3) { cat = 3; tb = groups.map(g => g[1]); }
  else if (groups[0][0] === 2 && groups[1][0] === 2) { cat = 2; tb = groups.map(g => g[1]); }
  else if (groups[0][0] === 2) { cat = 1; tb = groups.map(g => g[1]); }
  else { cat = 0; tb = rs; }
  let s = cat; for (let i = 0; i < 5; i++) s = s * 15 + (tb[i] || 0);
  return s;
}
function best7(cs) {
  let best = -1; const n = cs.length;
  for (let a = 0; a < n - 4; a++) for (let b = a + 1; b < n - 3; b++) for (let c = b + 1; c < n - 2; c++) for (let d = c + 1; d < n - 1; d++) for (let e = d + 1; e < n; e++) {
    const v = eval5([cs[a], cs[b], cs[c], cs[d], cs[e]]); if (v > best) best = v;
  }
  return best;
}
const catOf = v => Math.floor(v / 759375);
function equity(hole, board, nOpp, iters) {
  const used = new Set(hole.concat(board)), rest = deck52().filter(c => !used.has(c));
  const need = nOpp * 2 + (5 - board.length); let w = 0;
  for (let it = 0; it < iters; it++) {
    for (let k = 0; k < need; k++) { const j = k + rnd(rest.length - k); const t = rest[k]; rest[k] = rest[j]; rest[j] = t; }
    const bd = board.concat(rest.slice(nOpp * 2, need));
    const me = best7(hole.concat(bd)); let lost = false, ties = 0;
    for (let o = 0; o < nOpp; o++) { const os = best7([rest[o * 2], rest[o * 2 + 1]].concat(bd)); if (os > me) { lost = true; break; } if (os === me) ties++; }
    if (!lost) w += 1 / (ties + 1);
  }
  return w / iters;
}

const pkCan = (s, j) => { const p = s.ps[j]; return !p.out && !p.folded && !p.allIn; };
const pkNext = (s, i, pred) => { for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (pred(j)) return j; } return -1; };
const pkPot = s => s.ps.reduce((a, p) => a + p.total, 0);
function put(p, amt) { amt = Math.max(0, Math.min(amt, p.chips)); p.chips -= amt; p.bet += amt; p.total += amt; if (p.chips === 0) p.allIn = true; }
function pkLog(s, t) { s.log.push(t); if (s.log.length > 30) s.log.shift(); }

function pkStartHand(s) {
  for (const p of s.ps) if (p.chips <= 0) p.out = true;
  const alive = s.ps.map((_, i) => i).filter(i => !s.ps[i].out);
  const anyHuman = s.human.some(Boolean);
  if (alive.length <= 1 || (anyHuman && !alive.some(i => s.human[i]))) {
    const w = winnersByScore(s.ps.map(p => (p.out ? -1 : p.chips)));
    s.over = { winners: w, text: alive.length <= 1 ? `${s.names[w[0]]} took every chip at the table.` : `Every human is busted. ${s.names[w[0]]} leads with ${s.ps[w[0]].chips} chips.` };
    s.turn = -1; return;
  }
  s.handNo++;
  if (s.handNo > 1 && (s.handNo - 1) % 6 === 0) { s.sb *= 2; s.bb *= 2; pkLog(s, `Blinds rise to ${s.sb}/${s.bb}.`); }
  s.dealer = pkNext(s, s.dealer, j => !s.ps[j].out);
  for (const p of s.ps) Object.assign(p, { hole: [], folded: p.out, allIn: false, bet: 0, total: 0, acted: false, show: false, last: '', handName: '' });
  s.deck = shuffle(deck52()); s.board = []; s.results = null; s.phase = 'preflop';
  for (const i of alive) s.ps[i].hole = [s.deck.pop(), s.deck.pop()];
  const live = j => !s.ps[j].out;
  let sbI, bbI;
  if (alive.length === 2) { sbI = s.dealer; bbI = pkNext(s, s.dealer, live); }
  else { sbI = pkNext(s, s.dealer, live); bbI = pkNext(s, sbI, live); }
  put(s.ps[sbI], s.sb); put(s.ps[bbI], s.bb);
  s.ps[sbI].last = 'SB'; s.ps[bbI].last = 'BB';
  s.cur = s.bb; s.minRaise = s.bb;
  pkLog(s, `Hand #${s.handNo}. ${s.names[s.dealer]} deals.`);
  s.turn = pkNext(s, bbI, j => pkCan(s, j));
  if (pkRoundDone(s)) pkNextStreet(s);
}
function pkRoundDone(s) {
  const ca = s.ps.map((_, j) => j).filter(j => pkCan(s, j));
  if (!ca.length) return true;
  if (ca.length === 1 && s.ps[ca[0]].bet >= s.cur) return true;
  return ca.every(j => s.ps[j].acted && s.ps[j].bet === s.cur);
}
function pkNextStreet(s) {
  for (const p of s.ps) { p.bet = 0; p.acted = false; }
  s.cur = 0; s.minRaise = s.bb;
  if (s.phase === 'preflop') { s.board.push(s.deck.pop(), s.deck.pop(), s.deck.pop()); s.phase = 'flop'; }
  else if (s.phase === 'flop') { s.board.push(s.deck.pop()); s.phase = 'turn'; }
  else if (s.phase === 'turn') { s.board.push(s.deck.pop()); s.phase = 'river'; }
  else return pkShowdown(s);
  const ca = s.ps.map((_, j) => j).filter(j => pkCan(s, j));
  if (ca.length <= 1) { while (s.board.length < 5) s.board.push(s.deck.pop()); return pkShowdown(s); }
  s.turn = pkNext(s, s.dealer, j => pkCan(s, j));
}
function pkShowdown(s) {
  const live = s.ps.map((_, i) => i).filter(i => !s.ps[i].out && !s.ps[i].folded);
  for (const i of live) { const p = s.ps[i]; p.show = true; p.score = best7(p.hole.concat(s.board)); p.handName = HAND_NAMES[catOf(p.score)]; }
  const contrib = s.ps.map(p => p.total), won = s.ps.map(() => 0);
  const levels = [...new Set(live.map(i => contrib[i]))].sort((a, b) => a - b);
  let prev = 0, dist = 0, lastW = live;
  for (const L of levels) {
    let amt = 0; for (const c of contrib) amt += Math.max(0, Math.min(c, L) - prev);
    const elig = live.filter(i => contrib[i] >= L);
    const top = Math.max(...elig.map(i => s.ps[i].score));
    const ws = elig.filter(i => s.ps[i].score === top);
    const share = Math.floor(amt / ws.length);
    for (const i of ws) won[i] += share;
    won[ws[0]] += amt - share * ws.length;
    dist += amt; prev = L; lastW = ws;
  }
  const total = pkPot(s); if (total > dist) won[lastW[0]] += total - dist;
  won.forEach((w, i) => { s.ps[i].chips += w; });
  const winners = won.map((w, i) => i).filter(i => won[i] > 0);
  const text = winners.map(i => `${s.names[i]} wins ${won[i]} with ${s.ps[i].handName}`).join(' · ');
  s.results = { won, text }; pkLog(s, text + '.');
  s.phase = 'done'; s.turn = -1; s.nextAt = Date.now() + 5500;
}
function pkAfter(s, i) {
  const live = s.ps.map((_, j) => j).filter(j => !s.ps[j].out && !s.ps[j].folded);
  if (live.length === 1) {
    const w = live[0], amt = pkPot(s); s.ps[w].chips += amt;
    const won = s.ps.map(() => 0); won[w] = amt;
    s.results = { won, text: `${s.names[w]} wins ${amt}. Everyone else folded.` };
    pkLog(s, s.results.text); s.phase = 'done'; s.turn = -1; s.nextAt = Date.now() + 3000; return;
  }
  if (pkRoundDone(s)) pkNextStreet(s); else s.turn = pkNext(s, i, j => pkCan(s, j));
}
function pkRaiseTo(s, i, to) {
  const p = s.ps[i]; put(p, to - p.bet);
  if (p.bet > s.cur) {
    const inc = p.bet - s.cur; if (inc >= s.minRaise) s.minRaise = inc;
    s.cur = p.bet;
    s.ps.forEach((q, j) => { if (j !== i && pkCan(s, j)) q.acted = false; });
    p.last = p.allIn ? `All-in ${p.bet}` : `Raise ${p.bet}`;
  } else p.last = p.allIn ? 'All-in' : 'Call';
}
function pkBot(s, i, diff) {
  const p = s.ps[i], toCall = s.cur - p.bet, pot = pkPot(s);
  const nOpp = Math.max(1, s.ps.filter((q, j) => j !== i && !q.out && !q.folded).length);
  const maxTo = p.bet + p.chips, minTo = s.cur + s.minRaise, canRaise = maxTo > s.cur;
  const raise = frac => { if (!canRaise) return { type: 'call' }; let to = Math.max(minTo, s.cur + Math.round(pot * frac / 10) * 10); if (to >= maxTo) return { type: 'allin' }; return { type: 'raise', to }; };
  const passive = toCall > 0 ? { type: 'call' } : { type: 'check' };
  const r = Math.random();
  if (diff === 'easy') {
    if (toCall === 0) return r < 0.78 ? { type: 'check' } : raise(0.5);
    if (toCall > p.chips * 0.6 && r < 0.5) return { type: 'fold' };
    return r < 0.22 ? { type: 'fold' } : r < 0.92 ? { type: 'call' } : raise(0.6);
  }
  const eq = equity(p.hole, s.board, nOpp, diff === 'hard' ? 380 : 160);
  const rel = eq * (nOpp + 1), odds = toCall / (pot + toCall || 1);
  if (diff === 'hard' && toCall === 0 && s.board.length && r < 0.08) return raise(0.6);
  if (rel > 1.75) return (diff === 'hard' && r < 0.18) ? passive : raise(diff === 'hard' ? 0.7 + Math.random() * 0.4 : 0.6);
  if (rel > 1.25) return r < (diff === 'hard' ? 0.45 : 0.3) ? raise(0.5) : passive;
  if (toCall === 0) return { type: 'check' };
  const margin = diff === 'hard' ? 0.02 : 0.06;
  if (eq > odds + margin) return { type: 'call' };
  if (diff === 'hard' && toCall <= s.bb && r < 0.5) return { type: 'call' };
  return { type: 'fold' };
}
const poker = {
  id: 'poker', name: "Texas Hold'em", icon: '♠', min: 2, max: 6, tag: 'Cards',
  desc: 'No-limit hold\'em with side pots and rising blinds. Last stack standing wins.',
  how: ['Everyone starts with 1000 chips. Blinds double every 6 hands.', 'Make the best 5-card hand from your 2 cards and the 5 on the board.', 'Fold, check, call, raise or shove. Bust everyone to win.'],
  setup(pl) {
    const s = { n: pl.length, names: pl.map(p => p.name), human: pl.map(p => !p.bot), ps: pl.map(() => ({ chips: 1000, hole: [], folded: false, allIn: false, bet: 0, total: 0, acted: false, out: false, show: false, last: '', handName: '' })), dealer: -1, handNo: 0, board: [], deck: [], cur: 0, minRaise: 20, sb: 10, bb: 20, turn: -1, phase: 'preflop', log: [], results: null, nextAt: 0, over: null };
    pkStartHand(s); return s;
  },
  actors: s => (s.over || s.phase === 'done' || s.turn < 0 ? [] : [s.turn]),
  move(s, seat, a) {
    if (s.phase === 'done' || s.turn !== seat) return 'Wait for your turn.';
    const p = s.ps[seat], toCall = s.cur - p.bet;
    switch (a.type) {
      case 'fold': p.folded = true; p.last = 'Fold'; break;
      case 'check': if (toCall > 0) return `You need ${toCall} to call.`; p.last = 'Check'; break;
      case 'call': if (toCall <= 0) { p.last = 'Check'; break; } put(p, toCall); p.last = p.allIn ? 'All-in' : `Call ${toCall}`; break;
      case 'raise': {
        let to = Math.floor(+a.to || 0); const maxTo = p.bet + p.chips;
        if (maxTo <= s.cur) { put(p, toCall); p.last = 'All-in'; break; }
        if (to >= maxTo) to = maxTo; else if (to < s.cur + s.minRaise) return `Minimum raise is to ${s.cur + s.minRaise}.`;
        pkRaiseTo(s, seat, to); break;
      }
      case 'allin': pkRaiseTo(s, seat, p.bet + p.chips); break;
      default: return 'Unknown action.';
    }
    p.acted = true; pkLog(s, `${s.names[seat]}: ${p.last}`); pkAfter(s, seat);
    return null;
  },
  tick(s, now) { if (!s.over && s.phase === 'done' && now >= s.nextAt) { pkStartHand(s); return true; } return false; },
  botAct: (s, i, d) => pkBot(s, i, d),
  botDelay: () => 700 + rnd(900),
  view(s, seat) {
    const me = s.ps[seat];
    return {
      players: s.ps.map((p, i) => ({ chips: p.chips, bet: p.bet, folded: p.folded, allIn: p.allIn, out: p.out, last: p.last, handName: p.show ? p.handName : '', dealer: i === s.dealer, hole: i === seat || p.show ? p.hole : p.hole.map(() => '??') })),
      board: s.board, pot: pkPot(s), turn: s.turn, phase: s.phase, handNo: s.handNo, sb: s.sb, bb: s.bb, results: s.results, log: s.log.slice(-8),
      toCall: me ? Math.max(0, s.cur - me.bet) : 0, minTo: me ? Math.min(s.cur + s.minRaise, me.bet + me.chips) : 0, maxTo: me ? me.bet + me.chips : 0, cur: s.cur,
      scores: s.ps.map(p => p.chips), over: s.over
    };
  }
};

/* =========================== SOLITAIRE RACE =========================== */
const suitOf = c => Math.floor(c / 13), rankOf = c => (c % 13) + 1, isRed = c => suitOf(c) === 1 || suitOf(c) === 2;
function solDeal(deck) {
  const d = deck.slice(), tab = [];
  for (let i = 0; i < 7; i++) { const col = []; for (let j = 0; j <= i; j++) col.push({ c: d.pop(), up: j === i }); tab.push(col); }
  return { stock: d, waste: [], found: [[], [], [], []], tab, moves: 0, done: false, gaveUp: false, since: 0 };
}
const fitsTab = (col, c) => { if (!col.length) return rankOf(c) === 13; const top = col[col.length - 1]; return top.up && isRed(top.c) !== isRed(c) && rankOf(top.c) === rankOf(c) + 1; };
const fitsFound = (B, c) => B.found[suitOf(c)].length === rankOf(c) - 1;
const foundCount = B => B.found.reduce((a, f) => a + f.length, 0);
function solFinish(s, text) {
  if (s.over) return;
  if (s.finished.length) { const w = s.finished[0]; s.over = { winners: [w], text: text || `${s.names[w]} cleared the deck first in ${s.boards[w].moves} moves.` }; return; }
  const sc = s.boards.map(b => foundCount(b) * 1000 - b.moves);
  const best = Math.max(...s.boards.map(foundCount));
  const w = s.n === 1 ? [] : winnersByScore(sc);
  s.over = { winners: w, text: (text ? text + ' ' : '') + (s.n === 1 ? `You banked ${best} of 52 cards.` : `${s.names[w[0]]} banked the most cards (${foundCount(s.boards[w[0]])}).`) };
}
function solCheck(s, seat) {
  const B = s.boards[seat];
  if (!B.done && foundCount(B) === 52) { B.done = true; s.finished.push(seat); solFinish(s); return; }
  if (s.boards.every(b => b.done || b.gaveUp)) solFinish(s);
}
function solBot(s, seat, diff) {
  const B = s.boards[seat];
  if (diff === 'easy' && Math.random() < 0.25 && (B.stock.length || B.waste.length)) return { type: 'draw' };
  const tops = [];
  if (B.waste.length) tops.push({ from: { t: 'w' }, c: B.waste[B.waste.length - 1] });
  B.tab.forEach((col, i) => { if (col.length) tops.push({ from: { t: 't', i, idx: col.length - 1 }, c: col[col.length - 1].c }); });
  for (const x of tops) if (fitsFound(B, x.c)) return { type: 'move', from: x.from, to: { t: 'f', i: suitOf(x.c) } };
  for (let i = 0; i < 7; i++) {
    const col = B.tab[i], k = col.findIndex(x => x.up);
    if (k <= 0) continue;
    for (let j = 0; j < 7; j++) if (j !== i && fitsTab(B.tab[j], col[k].c)) return { type: 'move', from: { t: 't', i, idx: k }, to: { t: 't', i: j } };
  }
  if (diff !== 'easy') {
    // move part of a stack so the card underneath can go to the foundation
    for (let i = 0; i < 7; i++) {
      const col = B.tab[i];
      for (let idx = col.length - 1; idx > 0; idx--) {
        if (!col[idx].up || !col[idx - 1].up) break;
        if (!fitsFound(B, col[idx - 1].c)) continue;
        for (let j = 0; j < 7; j++) if (j !== i && B.tab[j].length && fitsTab(B.tab[j], col[idx].c)) return { type: 'move', from: { t: 't', i, idx }, to: { t: 't', i: j } };
      }
    }
  }
  if (B.waste.length) {
    const c = B.waste[B.waste.length - 1];
    for (let j = 0; j < 7; j++) if (fitsTab(B.tab[j], c)) return { type: 'move', from: { t: 'w' }, to: { t: 't', i: j } };
  }
  if (diff === 'hard') {
    // clear a column for a waiting king
    const kingWaits = (B.waste.length && rankOf(B.waste[B.waste.length - 1]) === 13) || B.tab.some(col => { const k = col.findIndex(x => x.up); return k > 0 && rankOf(col[k].c) === 13; });
    if (kingWaits && !B.tab.some(col => !col.length)) {
      for (let i = 0; i < 7; i++) {
        const col = B.tab[i];
        if (!col.length || !col[0].up || rankOf(col[0].c) === 13) continue;
        for (let j = 0; j < 7; j++) if (j !== i && B.tab[j].length && fitsTab(B.tab[j], col[0].c)) return { type: 'move', from: { t: 't', i, idx: 0 }, to: { t: 't', i: j } };
      }
    }
  }
  if ((B.stock.length || B.waste.length) && B.since <= B.stock.length + B.waste.length + 1) return { type: 'draw' };
  return { type: 'giveup' };
}
const solitaire = {
  id: 'solitaire', name: 'Solitaire Race', icon: '♥', min: 1, max: 4, tag: 'Cards', rt: true,
  desc: 'Klondike, draw one. Everyone gets the exact same shuffle. First to clear the deck wins.',
  how: ['Tap a card, then tap where it should go. Double-tap sends a card to the foundations.', 'Build down in alternating colors. Only kings go on empty columns.', 'Stuck? Give up and your banked cards still count. 15-minute limit.'],
  setup(pl) {
    const deck = shuffle([...Array(52).keys()]);
    return { n: pl.length, names: pl.map(p => p.name), boards: pl.map(() => solDeal(deck)), start: Date.now(), limit: 15 * 60000, finished: [], over: null };
  },
  actors: s => (s.over ? [] : s.boards.map((b, i) => i).filter(i => !s.boards[i].done && !s.boards[i].gaveUp)),
  move(s, seat, a) {
    const B = s.boards[seat];
    if (a.type === 'draw') {
      if (B.stock.length) B.waste.push(B.stock.pop());
      else if (B.waste.length) { B.stock = B.waste.reverse(); B.waste = []; }
      else return 'The stock is empty.';
      B.moves++; B.since++; return null;
    }
    if (a.type === 'giveup') { B.gaveUp = true; solCheck(s, seat); return null; }
    if (a.type === 'auto') {
      let moved = 0, go = true;
      while (go) {
        go = false;
        if (B.waste.length && fitsFound(B, B.waste[B.waste.length - 1])) { const c = B.waste.pop(); B.found[suitOf(c)].push(c); moved++; go = true; }
        for (const col of B.tab) if (col.length && fitsFound(B, col[col.length - 1].c)) { const c = col.pop().c; B.found[suitOf(c)].push(c); if (col.length && !col[col.length - 1].up) col[col.length - 1].up = true; moved++; go = true; }
      }
      if (!moved) return 'Nothing can go to the foundations yet.';
      B.moves += moved; B.since = 0; solCheck(s, seat); return null;
    }
    if (a.type !== 'move' || !a.from || !a.to) return 'Unknown move.';
    const { from, to } = a; let cards;
    if (from.t === 'w') { if (!B.waste.length) return 'The waste pile is empty.'; cards = [B.waste[B.waste.length - 1]]; }
    else if (from.t === 't') { const col = B.tab[from.i | 0], idx = from.idx | 0; if (!col || idx < 0 || idx >= col.length || !col[idx].up) return 'Pick a face-up card.'; cards = col.slice(idx).map(x => x.c); }
    else if (from.t === 'f') { const f = B.found[from.i | 0]; if (!f || !f.length) return 'That foundation is empty.'; cards = [f[f.length - 1]]; }
    else return 'Unknown source.';
    if (to.t === 'f') { if (cards.length !== 1) return 'Move one card at a time to the foundations.'; if (from.t === 'f') return 'It is already there.'; if (!fitsFound(B, cards[0])) return 'That card does not go on the foundation yet.'; }
    else if (to.t === 't') { const col = B.tab[to.i | 0]; if (!col) return 'Unknown column.'; if (from.t === 't' && (from.i | 0) === (to.i | 0)) return 'Pick a different column.'; if (!fitsTab(col, cards[0])) return col.length ? 'Build down in alternating colors.' : 'Only a king can start an empty column.'; }
    else return 'Unknown target.';
    if (from.t === 'w') B.waste.pop();
    else if (from.t === 't') { const col = B.tab[from.i | 0]; col.splice(from.idx | 0); if (col.length && !col[col.length - 1].up) col[col.length - 1].up = true; }
    else B.found[from.i | 0].pop();
    if (to.t === 'f') B.found[suitOf(cards[0])].push(cards[0]); else B.tab[to.i | 0].push(...cards.map(c => ({ c, up: true })));
    B.moves++; B.since = 0; solCheck(s, seat);
    return null;
  },
  tick(s, now) { if (!s.over && now - s.start > s.limit) { solFinish(s, 'Time is up.'); return true; } return false; },
  botAct: (s, i, d) => solBot(s, i, d),
  botKey: (s, i) => 'sol' + s.boards[i].moves + (s.boards[i].gaveUp ? 'x' : ''),
  botDelay: (s, i, d) => (d === 'easy' ? 2000 : d === 'medium' ? 1200 : 650) + rnd(400),
  view(s, seat) {
    const B = s.boards[seat >= 0 ? seat : 0];
    return {
      board: { stock: B.stock.length, waste: B.waste.slice(-3), found: B.found.map(f => (f.length ? f[f.length - 1] : null)), tab: B.tab.map(col => col.map(x => (x.up ? x.c : null))), moves: B.moves, done: B.done, gaveUp: B.gaveUp },
      readonly: seat < 0, others: s.boards.map((b, i) => ({ i, found: foundCount(b), moves: b.moves, done: b.done, gaveUp: b.gaveUp })),
      remain: Math.max(0, s.limit - (Date.now() - s.start)), scores: s.boards.map(foundCount), over: s.over
    };
  }
};

module.exports = [poker, solitaire];
module.exports._test = { eval5, best7, equity };
