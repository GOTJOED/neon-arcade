'use strict';
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const range = n => Array.from({ length: n }, (_, i) => i);
function winnersByScore(scores) { const m = Math.max(...scores); return scores.map((_, i) => i).filter(i => scores[i] === m); }
const turnActors = s => (s.over ? [] : [s.turn]);
module.exports = { rnd, pick, shuffle, range, winnersByScore, turnActors };
