'use strict';
const { rnd, pick, shuffle } = require('./util');

const COLORS = ['r', 'y', 'g', 'b'];
const CNAME = { r: 'red', y: 'yellow', g: 'green', b: 'blue' };
const LABEL = { S: 'Skip', R: 'Reverse', '+2': 'Draw Two', W: 'Wild', '+4': 'Wild Draw Four' };
const CATCH_MS = { easy: 3200, medium: 1900, hard: 1100 };
const CALL_P = { easy: 0.55, medium: 0.85, hard: 1 };

function deck() {
  let id = 0; const d = [];
  for (const c of COLORS) {
    d.push({ id: id++, c, v: '0' });
    for (let k = 0; k < 2; k++) { for (let n = 1; n <= 9; n++) d.push({ id: id++, c, v: '' + n }); for (const v of ['S', 'R', '+2']) d.push({ id: id++, c, v }); }
  }
  for (let k = 0; k < 4; k++) { d.push({ id: id++, c: 'w', v: 'W' }); d.push({ id: id++, c: 'w', v: '+4' }); }
  return shuffle(d);
}
const top = s => s.discard[s.discard.length - 1];
function playable(s, c) {
  if (s.pending > 0) return c.v === '+4' || (c.v === '+2' && top(s).v === '+2');
  return c.c === 'w' || c.c === s.color || c.v === top(s).v;
}
const step = (s, k) => (((s.turn + s.dir * k) % s.n) + s.n) % s.n;
function draw1(s) {
  if (!s.draw.length) { const t = s.discard.pop(); s.draw = shuffle(s.discard); s.discard = [t]; }
  return s.draw.pop() || null;
}
function give(s, i, k) { let got = 0; for (let t = 0; t < k; t++) { const c = draw1(s); if (c) { s.hands[i].push(c); got++; } } if (s.hands[i].length > 1) s.uno[i] = false; return got; }
function log(s, t) { s.log.push(t); if (s.log.length > 24) s.log.shift(); }
function clearVuln(s, except) { if (s.vuln >= 0 && s.vuln !== except) s.vuln = -1; }

function botPlay(s, i, diff) {
  const hand = s.hands[i];
  const opts = s.drew != null ? hand.filter(c => c.id === s.drew && playable(s, c)) : hand.filter(c => playable(s, c));
  if (!opts.length) return s.drew != null ? { type: 'pass' } : { type: 'draw' };
  const cnt = { r: 0, y: 0, g: 0, b: 0 }; for (const c of hand) if (c.c !== 'w') cnt[c.c]++;
  const best = () => { const m = Math.max(...COLORS.map(c => cnt[c])); return pick(COLORS.filter(c => cnt[c] === m)); };
  let card;
  if (diff === 'easy') card = pick(opts);
  else {
    const nxt = s.hands[step(s, 1)].length; let bs = -Infinity;
    for (const c of opts) {
      let sc = c.v === 'W' ? 2 : c.v === '+4' ? 1 : c.v === '+2' ? 14 : c.v === 'S' || c.v === 'R' ? 11 : 9 + (+c.v) / 10;
      if (s.pending) sc = c.v === '+2' ? 30 : 20;
      if (nxt <= 2) { if (c.v === '+4') sc = 40; else if (c.v === '+2') sc = 38; else if (c.v === 'S' || c.v === 'R') sc = 30; }
      if (diff === 'hard') { if (c.c !== 'w') sc += cnt[c.c] * 1.5; if (hand.length <= 2 && c.c === 'w') sc += 20; }
      sc += Math.random();
      if (sc > bs) { bs = sc; card = c; }
    }
  }
  return { type: 'play', id: card.id, color: card.c === 'w' ? (diff === 'easy' ? pick(COLORS) : best()) : undefined, uno: hand.length === 2 && Math.random() < CALL_P[diff] };
}

function endTurn(s, k) { s.turn = step(s, k); s.drew = null; }

module.exports = {
  id: 'uno', name: 'UNO', icon: '◖', min: 2, max: 4, tag: 'Cards',
  desc: 'The classic shedding game with stacking draws. Shout UNO at one card, or get caught.',
  how: ['Match the top card by color or by number/symbol. Wilds go on anything.', 'Draw Two stacks on Draw Two, and Wild Draw Four stacks on any draw. Can\'t stack? Take them all.', 'Hit UNO! before playing your second-to-last card. Forget, and anyone can Catch you for +2.'],
  setup(pl) {
    const draw = deck(), n = pl.length, hands = pl.map(() => draw.splice(0, 7));
    let t; do { t = draw.pop(); if (!/^\d$/.test(t.v)) draw.unshift(t); } while (!/^\d$/.test(t.v));
    return { n, names: pl.map(p => p.name), diff: pl.map(p => (p.bot ? p.diff : null)), hands, draw, discard: [t], color: t.c, dir: 1, turn: 0, drew: null, pending: 0, uno: pl.map(() => false), vuln: -1, vulnAt: 0, last: null, log: [], over: null };
  },
  actors: s => (s.over ? [] : [s.turn]),
  anytime: (s, seat, a) => !s.over && (a.type === 'uno' || a.type === 'catch'),
  botTakeover(s, seat, diff) { s.diff[seat] = diff; },
  move(s, seat, a) {
    const hand = s.hands[seat];
    if (a.type === 'uno') {
      if (s.vuln === seat) { s.vuln = -1; s.uno[seat] = true; log(s, `${s.names[seat]} shouted UNO just in time.`); return null; }
      if (hand.length > 2) return 'Call UNO when you are down to two cards.';
      s.uno[seat] = true; log(s, `${s.names[seat]} shouts UNO!`); return null;
    }
    if (a.type === 'catch') {
      if (s.vuln < 0 || s.vuln === seat) return 'Nobody to catch right now.';
      const v = s.vuln; s.vuln = -1; give(s, v, 2);
      log(s, `${s.names[seat]} caught ${s.names[v]} without UNO. +2 cards.`); return null;
    }
    if (s.turn !== seat) return 'Wait for your turn.';
    if (a.type === 'draw') {
      clearVuln(s, -2);
      if (s.pending) { const k = s.pending; s.pending = 0; give(s, seat, k); log(s, `${s.names[seat]} takes ${k} cards.`); endTurn(s, 1); return null; }
      if (s.drew != null) return 'You already drew this turn.';
      const c = draw1(s);
      if (!c) { endTurn(s, 1); return null; }
      hand.push(c); s.uno[seat] = false;
      if (playable(s, c)) s.drew = c.id; else { log(s, `${s.names[seat]} drew a card.`); endTurn(s, 1); }
      return null;
    }
    if (a.type === 'pass') { if (s.drew == null) return 'Draw a card first.'; log(s, `${s.names[seat]} drew and kept it.`); endTurn(s, 1); return null; }
    if (a.type !== 'play') return 'Unknown action.';
    const k = hand.findIndex(c => c.id === a.id);
    if (k < 0) return 'That card is not in your hand.';
    const card = hand[k];
    if (s.drew != null && card.id !== s.drew) return 'You can only play the card you just drew.';
    if (!playable(s, card)) return s.pending ? `Stack a draw card or take ${s.pending}.` : 'That card does not match.';
    if (card.c === 'w' && !COLORS.includes(a.color)) return 'Pick a color.';
    clearVuln(s, -2);
    if (a.uno && hand.length === 2) s.uno[seat] = true;
    hand.splice(k, 1); s.discard.push(card); s.drew = null;
    s.color = card.c === 'w' ? a.color : card.c;
    s.last = { by: seat, id: card.id, at: Date.now() };
    log(s, `${s.names[seat]} played ${card.c === 'w' ? LABEL[card.v] + ', chose ' + CNAME[a.color] : CNAME[card.c] + ' ' + (LABEL[card.v] || card.v)}.`);
    if (!hand.length) { s.over = { winners: [seat], text: `${s.names[seat]} played their last card.` }; return null; }
    if (hand.length === 1) { if (!s.uno[seat]) { s.vuln = seat; s.vulnAt = Date.now(); } }
    else s.uno[seat] = false;
    let skip = 1;
    if (card.v === 'S') skip = 2;
    else if (card.v === 'R') { if (s.n === 2) skip = 2; else s.dir *= -1; }
    else if (card.v === '+2') s.pending += 2;
    else if (card.v === '+4') s.pending += 4;
    endTurn(s, skip);
    return null;
  },
  tick(s, now) {
    if (s.over || s.vuln < 0) return false;
    const v = s.vuln;
    let best = -1, bt = Infinity;
    s.diff.forEach((d, i) => { if (d && i !== v && CATCH_MS[d] < bt) { bt = CATCH_MS[d]; best = i; } });
    if (best >= 0 && now - s.vulnAt > bt) {
      if (s.diff[best] === 'easy' && Math.random() < 0.5) { s.vulnAt = now; return false; }
      s.vuln = -1; give(s, v, 2); log(s, `${s.names[best]} caught ${s.names[v]} without UNO. +2 cards.`); return true;
    }
    if (s.diff[v] && now - s.vulnAt > 600) { s.vuln = -1; s.uno[v] = true; log(s, `${s.names[v]} shouted UNO just in time.`); return true; }
    return false;
  },
  botAct: (s, i, d) => botPlay(s, i, d),
  botDelay: () => 800 + rnd(800),
  view(s, seat) {
    const my = !s.over && s.turn === seat;
    return {
      hand: seat >= 0 ? s.hands[seat].map(c => ({ ...c, ok: my && (s.drew == null ? playable(s, c) : c.id === s.drew && playable(s, c)) })) : [],
      counts: s.hands.map(h => h.length), top: top(s), color: s.color, dir: s.dir, turn: s.turn, drew: s.drew, pending: s.pending,
      uno: s.uno, vuln: s.vuln, last: s.last, deck: s.draw.length, log: s.log.slice(-5), scores: s.hands.map(h => h.length), over: s.over
    };
  }
};
