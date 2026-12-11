'use strict';
const { rnd, pick, winnersByScore } = require('./util');

const W = 56, H = 36, STEP_MS = 95, WIN_ROUNDS = 2, MAX_ROUNDS = 5;
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // 0 right, 1 down, 2 left, 3 up
const STARTS = [[6, 6, 0], [W - 7, H - 7, 2], [W - 7, 6, 1], [6, H - 7, 3]];

function newRound(s, now) {
  s.grid = Array(W * H).fill(-1);
  s.round++; s.phase = 'count'; s.phaseEnd = now + 3000; s.roundWinner = -1;
  s.ps.forEach((p, i) => {
    const [x, y, d] = STARTS[i];
    Object.assign(p, { x, y, d, q: [], alive: true });
    s.grid[y * W + x] = i;
  });
}
function free(s, x, y) { return x >= 0 && x < W && y >= 0 && y < H && s.grid[y * W + x] < 0; }
function area(s, x, y, cap) {
  if (!free(s, x, y)) return 0;
  const seen = new Uint8Array(W * H), st = [y * W + x]; seen[y * W + x] = 1; let n = 0;
  while (st.length && n < cap) {
    const c = st.pop(); n++;
    const cx = c % W, cy = (c - cx) / W;
    for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d], k = ny * W + nx; if (nx >= 0 && nx < W && ny >= 0 && ny < H && !seen[k] && s.grid[k] < 0) { seen[k] = 1; st.push(k); } }
  }
  return n;
}
function straightRun(s, x, y, d) { let n = 0; while (free(s, x + DX[d] * (n + 1), y + DY[d] * (n + 1)) && n < 40) n++; return n; }
function botTurn(s, i) {
  const p = s.ps[i], opts = [p.d, (p.d + 1) % 4, (p.d + 3) % 4];
  const ok = opts.filter(d => free(s, p.x + DX[d], p.y + DY[d]));
  if (!ok.length) return;
  if (p.bot === 'easy') {
    if (!ok.includes(p.d) || Math.random() < 0.06) p.d = pick(ok);
    else if (Math.random() < 0.08) p.d = p.d; // keep going
    return;
  }
  if (p.bot === 'medium') {
    const sc = ok.map(d => straightRun(s, p.x, p.y, d) + (d === p.d ? 2 : 0) + Math.random() * 3);
    p.d = ok[sc.indexOf(Math.max(...sc))];
    return;
  }
  // hard: maximise reachable space, then aggression toward nearest rival
  const others = s.ps.filter((q, j) => j !== i && q.alive);
  let best = ok[0], bs = -Infinity;
  for (const d of ok) {
    const nx = p.x + DX[d], ny = p.y + DY[d];
    let sc = area(s, nx, ny, 900) * 10;
    if (others.length) { const o = others.reduce((a, q) => (Math.abs(q.x - nx) + Math.abs(q.y - ny) < Math.abs(a.x - nx) + Math.abs(a.y - ny) ? q : a)); sc -= (Math.abs(o.x - nx) + Math.abs(o.y - ny)) * 0.6; }
    if (d === p.d) sc += 3;
    sc += Math.random() * 8;
    if (others.some(q => Math.abs(q.x - nx) + Math.abs(q.y - ny) <= 1)) sc -= 400;
    if (sc > bs) { bs = sc; best = d; }
  }
  p.d = best;
}
function stepAll(s, now) {
  const al = s.ps.map((p, i) => i).filter(i => s.ps[i].alive);
  for (const i of al) {
    const p = s.ps[i];
    if (p.bot) botTurn(s, i);
    else while (p.q.length) { const d = p.q.shift(); if (d !== (p.d + 2) % 4 && d !== p.d) { p.d = d; break; } }
  }
  const targets = {};
  for (const i of al) { const p = s.ps[i]; p.nx = p.x + DX[p.d]; p.ny = p.y + DY[p.d]; const k = p.ny * W + p.nx; targets[k] = (targets[k] || 0) + 1; }
  const dead = [];
  for (const i of al) { const p = s.ps[i]; if (!free(s, p.nx, p.ny) || targets[p.ny * W + p.nx] > 1) dead.push(i); }
  for (const i of al) { const p = s.ps[i]; if (dead.includes(i)) continue; p.x = p.nx; p.y = p.ny; s.grid[p.y * W + p.x] = i; }
  for (const i of dead) { s.ps[i].alive = false; s.crashes.push({ i, x: s.ps[i].nx, y: s.ps[i].ny, at: now }); }
  const left = s.ps.map((p, i) => i).filter(i => s.ps[i].alive);
  const solo = s.n === 1;
  if ((solo && !left.length) || (!solo && left.length <= 1)) {
    if (solo) { s.over = { winners: [0], text: `You survived ${s.ticks} steps.` }; return; }
    const w = left.length ? left[0] : -1;
    s.roundWinner = w;
    if (w >= 0) { s.wins[w]++; s.log.push(`Round ${s.round}: ${s.names[w]} survives.`); } else s.log.push(`Round ${s.round}: everyone crashed.`);
    const top = Math.max(...s.wins);
    if (top >= WIN_ROUNDS || s.round >= MAX_ROUNDS) {
      const ws = winnersByScore(s.wins);
      s.over = { winners: top ? ws : [], text: !top ? 'Nobody won a round. Draw.' : ws.length > 1 ? `Tied at ${top} round wins.` : `${s.names[ws[0]]} wins ${top} round${top > 1 ? 's' : ''}.` };
    } else { s.phase = 'between'; s.phaseEnd = now + 2500; }
  }
}

module.exports = {
  id: 'cycles', name: 'Light Cycles', icon: '⟟', min: 1, max: 4, tag: 'Action', rt: true, live: true, tickMs: 45,
  desc: 'Ride a light cycle that leaves a solid wall behind it. Box rivals in and outlast them.',
  how: ['Arrow keys or WASD steer. On a phone, swipe or use the pad.', 'Hitting any wall or trail crashes you. Head-on hits crash both.', 'Last rider alive wins the round. First to 2 round wins takes it.'],
  setup(pl) {
    const s = { n: pl.length, names: pl.map(p => p.name), ps: pl.map(p => ({ bot: p.bot ? p.diff || 'medium' : null })), wins: pl.map(() => 0), round: 0, ticks: 0, last: 0, crashes: [], log: [], over: null };
    newRound(s, Date.now());
    return s;
  },
  actors: s => (s.over ? [] : s.ps.map((p, i) => i).filter(i => !s.ps[i].bot && s.ps[i].alive)),
  botTakeover(s, i, diff) { s.ps[i].bot = diff; },
  move(s, seat, a) {
    if (a.type !== 'turn') return 'Unknown action.';
    const d = a.d | 0; if (d < 0 || d > 3) return 'Bad direction.';
    const p = s.ps[seat]; if (p.q.length < 3) p.q.push(d);
    return null;
  },
  quiet: a => a.type === 'turn',
  tick(s, now) {
    if (s.over) return false;
    if (s.phase === 'count' || s.phase === 'between') {
      if (now < s.phaseEnd) return false;
      if (s.phase === 'between') { newRound(s, now); return true; }
      s.phase = 'run'; s.last = now; return true;
    }
    if (now - s.last < STEP_MS) return false;
    s.last = now; s.ticks++;
    stepAll(s, now);
    return true;
  },
  view(s) {
    let g = '';
    for (const c of s.grid) g += c < 0 ? '.' : c;
    return {
      W, H, grid: g, phase: s.phase, remain: Math.max(0, s.phaseEnd - Date.now()), round: s.round,
      riders: s.ps.map(p => ({ x: p.x, y: p.y, d: p.d, alive: p.alive })), roundWinner: s.roundWinner,
      crashes: s.crashes.filter(c => Date.now() - c.at < 1500), wins: s.wins, scores: s.wins, log: s.log.slice(-3), over: s.over
    };
  }
};
