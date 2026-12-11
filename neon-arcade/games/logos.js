'use strict';
const { rnd, pick, shuffle, winnersByScore } = require('./util');

// [brand, category, clue 1 (the logo), clue 2 (more of the logo), clue 3 (the company)]
const LOGOS = [
  ['Apple', 'tech', 'A piece of fruit with one bite taken out of its side.', 'Once striped in rainbow colors, now usually solid silver, black or white.', 'Makes the iPhone.'],
  ['Nike', 'fashion', 'A single curved stroke, like a fast checkmark.', 'Its name is the "Swoosh". It was designed for $35 in 1971.', 'Sportswear. "Just Do It."'],
  ['McDonald\'s', 'food', 'Two golden arches that join to form a letter.', 'Yellow on red, the arches spell an M.', 'Big Mac and Happy Meals.'],
  ['Starbucks', 'food', 'A crowned, twin-tailed mermaid in a circle.', 'White figure on a green disc.', 'Coffee chain from Seattle.'],
  ['Shell', 'other', 'A scallop seashell.', 'Yellow with a red outline.', 'Oil and fuel stations.'],
  ['Mercedes-Benz', 'car', 'A three-pointed star inside a circle.', 'Silver. The points stand for land, sea and air.', 'German luxury cars.'],
  ['Audi', 'car', 'Four interlocking rings in a row.', 'Silver rings, one for each company that merged.', 'German cars from Ingolstadt.'],
  ['Toyota', 'car', 'Three overlapping ovals.', 'Two inner ovals form a T inside a larger one.', 'Japanese maker of the Corolla.'],
  ['Mitsubishi', 'car', 'Three red diamonds meeting at a single point.', 'The name means "three water chestnuts".', 'Japanese cars, electronics and banking group.'],
  ['Ferrari', 'car', 'A prancing black horse on its hind legs.', 'Usually on a yellow shield with green, white and red stripes on top.', 'Italian supercars from Maranello.'],
  ['Lamborghini', 'car', 'A charging bull.', 'Gold bull on a black shield.', 'Italian supercars named after fighting bulls.'],
  ['Peugeot', 'car', 'A lion standing on its hind legs.', 'Lately just the lion\'s head in a shield.', 'French car maker.'],
  ['Volkswagen', 'car', 'A V sitting on top of a W inside a circle.', 'White letters on blue.', 'Makes the Beetle and the Golf.'],
  ['BMW', 'car', 'A circle split into four quarters.', 'Two blue and two white quarters inside a black ring.', 'Bavarian car maker.'],
  ['Chevrolet', 'car', 'A wide cross shape often called a bowtie.', 'Usually gold with a silver outline.', 'American cars, the Corvette and Camaro.'],
  ['Subaru', 'car', 'Six stars inside an oval.', 'Silver stars on blue, showing the Pleiades cluster.', 'Japanese cars, famous for all-wheel drive.'],
  ['Citroën', 'car', 'Two upside-down V shapes stacked on top of each other.', 'They come from the gear teeth the founder made.', 'French car maker.'],
  ['Porsche', 'car', 'A rearing black horse on a crest.', 'Surrounded by antlers and red and black stripes.', 'German sports cars, the 911.'],
  ['Jaguar', 'car', 'A big cat in mid-leap.', 'Also used: a snarling cat face.', 'British luxury cars.'],
  ['Pepsi', 'food', 'A circle split by a white wave.', 'Red on top, blue on the bottom.', 'Cola, rival of Coca-Cola.'],
  ['Target', 'other', 'A bullseye.', 'A red dot inside a red ring on white.', 'American big-box store.'],
  ['Adidas', 'fashion', 'Three slanted stripes forming a mountain shape.', 'Also known for a three-leaf "trefoil".', 'German sportswear.'],
  ['Puma', 'fashion', 'A big cat leaping to the right.', 'Usually black, with the brand name beneath.', 'German sportswear, rival of the three stripes.'],
  ['Lacoste', 'fashion', 'A small crocodile.', 'Green, stitched on polo shirts.', 'French fashion founded by a tennis player.'],
  ['Converse', 'fashion', 'A single star.', 'Often in a circle on high-top sneakers.', 'Chuck Taylor All Stars.'],
  ['Jordan', 'fashion', 'A player leaping with legs spread, holding a ball overhead.', 'Called the Jumpman.', 'A basketball legend\'s shoe brand.'],
  ['Android', 'tech', 'A small robot with two antennae.', 'Green, and sometimes only its head is shown.', 'Phone operating system from Google.'],
  ['Windows', 'tech', 'A window made of four panes.', 'Once four colors waving like a flag, now blue tiles.', 'Microsoft\'s operating system.'],
  ['Spotify', 'tech', 'Three curved lines stacked inside a circle.', 'Black lines on a bright green disc.', 'Music streaming from Sweden.'],
  ['Instagram', 'tech', 'A simple outline of a camera.', 'White on a purple, pink and orange gradient.', 'Photo sharing app owned by Meta.'],
  ['Snapchat', 'tech', 'A cartoon ghost outline.', 'White ghost on yellow.', 'App with disappearing photos.'],
  ['WhatsApp', 'tech', 'A telephone handset inside a speech bubble.', 'White on green.', 'Messaging app owned by Meta.'],
  ['YouTube', 'tech', 'A play button triangle.', 'White triangle in a red rounded rectangle.', 'Video site owned by Google.'],
  ['Amazon', 'tech', 'A curved arrow under the name, like a smile.', 'The arrow points from the a to the z.', 'Online store that started with books.'],
  ['Google Chrome', 'tech', 'A circle split into three colored sections around a center dot.', 'Red, yellow and green around a blue dot.', 'The world\'s most used web browser.'],
  ['Firefox', 'tech', 'An orange animal curled around a globe.', 'The animal is a fox, though it started as a red panda.', 'Open-source browser from Mozilla.'],
  ['Twitter', 'tech', 'A small bird in flight.', 'Light blue bird, named Larry.', 'Social network renamed X in 2023.'],
  ['PlayStation', 'tech', 'A letter P standing upright on a flat letter S.', 'Once in red, yellow, green and blue.', 'Sony\'s game console.'],
  ['Xbox', 'tech', 'A sphere with an X slicing through it.', 'White on green.', 'Microsoft\'s game console.'],
  ['Discord', 'tech', 'A face shaped like a game controller.', 'White on a blue-purple color.', 'Chat app for gamers.'],
  ['Reddit', 'tech', 'An alien head with one antenna.', 'White alien on an orange circle.', 'The "front page of the internet".'],
  ['Wikipedia', 'tech', 'A globe made of puzzle pieces with some missing.', 'The pieces carry letters from many alphabets.', 'Free online encyclopedia.'],
  ['Linux', 'tech', 'A plump penguin.', 'Named Tux, sitting down and looking content.', 'Open-source operating system kernel.'],
  ['Telegram', 'tech', 'A paper airplane.', 'White plane on a light blue circle.', 'Messaging app founded by Pavel Durov.'],
  ['Twitch', 'tech', 'A speech bubble with two vertical slits for eyes.', 'Purple.', 'Live game streaming site.'],
  ['TikTok', 'tech', 'A musical note.', 'White note with offset cyan and red edges.', 'Short video app.'],
  ['Duolingo', 'tech', 'A round owl with big eyes.', 'Bright green, named Duo.', 'Language learning app.'],
  ['Mastercard', 'other', 'Two overlapping circles.', 'Red on the left, yellow on the right, orange where they meet.', 'Card payments network.'],
  ['Red Bull', 'food', 'Two animals charging head to head.', 'Red bulls in front of a yellow sun.', 'Energy drink that "gives you wings".'],
  ['Monster Energy', 'food', 'Three jagged claw marks forming a letter.', 'Green marks on black that spell an M.', 'Energy drink.'],
  ['KFC', 'food', 'A smiling man with white hair, glasses and a bow tie.', 'Red and white, he is a colonel.', 'Fried chicken chain.'],
  ['Pringles', 'food', 'A face with a big mustache and parted hair.', 'His name is Julius, and he wears a bow tie.', 'Chips stacked in a tube.'],
  ['Domino\'s', 'food', 'A game tile with three dots.', 'Split into red and blue halves.', 'Pizza delivery chain.'],
  ['Toblerone', 'food', 'A mountain peak with an animal hidden in its outline.', 'The hidden animal is a bear, for the city of Bern.', 'Swiss chocolate in triangle bars.'],
  ['Michelin', 'other', 'A cheerful figure made of stacked white rings.', 'Named Bibendum. The rings are tires.', 'French tire maker that also awards restaurant stars.'],
  ['Lego', 'other', 'The brand name in white letters on a red square.', 'Letters outlined in black and yellow.', 'Danish plastic building bricks.'],
  ['NASA', 'other', 'A blue circle with stars, an orbit ring and a red swoosh.', 'Nicknamed "the meatball".', 'US space agency.'],
  ['Olympic Games', 'other', 'Five interlocking rings.', 'Blue, yellow, black, green and red on white.', 'Global sports event every four years.'],
  ['WWF', 'other', 'A giant panda.', 'Black and white, drawn with a few bold shapes.', 'Wildlife conservation group.'],
  ['FedEx', 'other', 'A company name with an arrow hidden in the gap between two letters.', 'The arrow sits between the E and the x.', 'Overnight parcel delivery.'],
  ['Rolex', 'fashion', 'A crown with five points.', 'Gold crown, often on green.', 'Swiss luxury watches.'],
  ['Paramount', 'media', 'A mountain peak circled by stars.', 'Usually blue with white stars.', 'Hollywood film studio.'],
  ['DreamWorks', 'media', 'A boy fishing from a crescent moon.', 'Sitting among the clouds.', 'Animation studio behind Shrek.'],
  ['MGM', 'media', 'A roaring lion.', 'Framed by a ring of film.', 'Film studio, "Leo the Lion".'],
  ['Pixar', 'media', 'A desk lamp that hops onto the letters.', 'It squashes the letter I.', 'Animation studio behind Toy Story.'],
  ['Columbia Pictures', 'media', 'A woman holding up a torch.', 'Draped in a flag, light rays behind her.', 'Hollywood studio, part of Sony.'],
  ['Bluetooth', 'tech', 'Two old runic letters merged into one sharp symbol.', 'The runes are H and B, for a Danish king.', 'Short-range wireless standard.'],
  ['Ubuntu', 'tech', 'Three figures holding hands in a circle.', 'Orange, called the "circle of friends".', 'Popular Linux distribution.']
];
const QN = 10, QT = 18000, CLUE_AT = [0, 6000, 12000], ACC = { easy: [0.25, 0.5, 0.8], medium: [0.5, 0.75, 0.92], hard: [0.75, 0.92, 0.99] };

function makeQ(used) {
  const pool = LOGOS.filter(l => !used.has(l[0]));
  const L = pick(pool); used.add(L[0]);
  const same = shuffle(LOGOS.filter(x => x[1] === L[1] && x[0] !== L[0]));
  const other = shuffle(LOGOS.filter(x => x[1] !== L[1]));
  const opts = shuffle([L[0], ...same.concat(other).slice(0, 3).map(x => x[0])]);
  return { brand: L[0], clues: L.slice(2), opts, a: opts.indexOf(L[0]) };
}
const stageOf = (s, now) => (now - s.qStart >= CLUE_AT[2] ? 2 : now - s.qStart >= CLUE_AT[1] ? 1 : 0);
function next(s, now) {
  s.qn++; s.q = makeQ(s.used); s.answers = {}; s.phase = 'q'; s.qStart = now; s.end = now + QT;
  s.botPlans = {};
  s.ps.forEach((p, i) => {
    if (!p.bot) return;
    const acc = ACC[p.bot], stage = Math.random() < acc[0] ? 0 : Math.random() < acc[1] ? 1 : 2;
    const ok = Math.random() < (stage === 2 ? acc[2] : 0.97);
    s.botPlans[i] = { at: now + CLUE_AT[stage] + 1500 + rnd(3000), ok };
  });
}
function answer(s, seat, i, now) {
  const ok = i === s.q.a, stage = stageOf(s, now);
  const pts = ok ? Math.round([1000, 650, 350][stage] * (0.6 + 0.4 * Math.max(0, 1 - (now - s.qStart - CLUE_AT[stage]) / 6000))) : 0;
  s.answers[seat] = { i, ok, pts, stage }; s.scores[seat] += pts;
  if (Object.keys(s.answers).length === s.n) { s.phase = 'reveal'; s.end = now + 3200; }
}
module.exports = {
  id: 'logos', name: 'Logo Clues', icon: '◎', min: 1, max: 4, tag: 'Brain', rt: true,
  desc: 'Guess the brand from a written description of its logo. Answer early on fewer clues for more points.',
  how: ['Each round describes a famous logo. A new clue appears every 6 seconds.', 'Answer on clue 1 for up to 1000 points, clue 2 for 650, clue 3 for 350.', 'One answer per round. Wrong answers score nothing. Ten rounds.'],
  setup: pl => ({ n: pl.length, names: pl.map(p => p.name), ps: pl.map(p => ({ bot: p.bot ? p.diff || 'medium' : null })), scores: pl.map(() => 0), used: new Set(), qn: 0, phase: 'count', end: Date.now() + 3500, q: null, answers: {}, over: null }),
  actors: s => (s.over || s.phase !== 'q' ? [] : s.ps.map((p, i) => i).filter(i => !s.ps[i].bot && !s.answers[i])),
  botTakeover(s, i, diff) { s.ps[i].bot = diff; },
  move(s, seat, a) {
    if (s.phase !== 'q' || s.answers[seat]) return 'Wait for the next logo.';
    answer(s, seat, a.i | 0, Date.now()); return null;
  },
  tick(s, now) {
    if (s.over) return false;
    let ch = false;
    if (s.phase === 'q') {
      for (const k in s.botPlans) {
        const b = s.botPlans[k], i = +k;
        if (b.done || now < b.at || s.answers[i]) continue;
        b.done = true; ch = true;
        answer(s, i, b.ok ? s.q.a : pick([0, 1, 2, 3].filter(x => x !== s.q.a)), now);
        if (s.phase !== 'q') return true;
      }
      const st = stageOf(s, now); if (st !== s.lastStage) { s.lastStage = st; ch = true; }
    }
    if (now < s.end) return ch;
    if (s.phase === 'count') { next(s, now); return true; }
    if (s.phase === 'q') { s.phase = 'reveal'; s.end = now + 3200; return true; }
    if (s.qn >= QN) {
      const w = winnersByScore(s.scores);
      s.over = s.n === 1 ? { winners: [0], text: `You scored ${s.scores[0]} points.` } : { winners: w, text: w.length > 1 ? `Tie at ${s.scores[w[0]]} points.` : `${s.names[w[0]]} knows their logos: ${s.scores[w[0]]} points.` };
    } else next(s, now);
    return true;
  },
  view(s, seat) {
    const now = Date.now(), st = s.q ? stageOf(s, now) : 0, rv = s.phase === 'reveal';
    return {
      phase: s.phase, remain: Math.max(0, s.end - now), qt: QT, qn: s.qn, total: QN,
      clues: s.q ? s.q.clues.slice(0, rv ? 3 : st + 1) : [], nextClue: s.q && !rv && st < 2 ? CLUE_AT[st + 1] - (now - s.qStart) : 0,
      opts: s.q ? s.q.opts : [], a: rv ? s.q.a : -1, mine: s.answers[seat] || null, answered: Object.keys(s.answers).map(Number),
      picks: rv ? s.answers : null, scores: s.scores, over: s.over
    };
  }
};
