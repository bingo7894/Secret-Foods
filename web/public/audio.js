// Everything you hear is synthesised: no audio files.
let ctx = null, muted = false, bus = null, music = null, verb = null, hiss = null, tense = null, white = null;
const now = () => ctx.currentTime;

/** One enveloped oscillator. `to` slides the pitch. */
function osc(f, t, dur, vol, { type = 'sine', to = f, attack = 0.004, out = bus, wet = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(verb); }
  o.start(t);
  o.stop(t + dur + 0.05);
}
/** Filtered noise burst. */
function air(t, dur, vol, { f = 1200, to = f, q = 0.8, type = 'bandpass', attack = 0.005, out = bus, wet = 0 } = {}) {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = white;
  b.type = type;
  b.Q.value = q;
  b.frequency.setValueAtTime(f, t);
  b.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b).connect(g).connect(out);
  if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(verb); }
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}
const notes = (list, gap, dur, vol, o) => list.forEach((f, i) => osc(f, now() + i * gap, dur, vol, o));

const SFX = {
  // The flat of a big knife: a thump, a slap, and partials that do not line up like a musical note.
  bonk() {
    const t = now();
    osc(170, t, 0.2, 0.9, { to: 48 });
    air(t, 0.05, 0.7, { f: 2600, q: 0.5 });
    [[523, 0.34, 0.85], [1217, 0.22, 0.6], [1949, 0.13, 0.42], [3083, 0.08, 0.3]].forEach(([f, v, d]) => osc(f, t, d, v, { to: f * 0.985, wet: 0.5 }));
  },
  chop() { const t = now(); air(t, 0.045, 0.5, { f: 3200, to: 900 }); osc(210 + Math.random() * 40, t, 0.07, 0.42, { to: 90 }); },
  raise() { const t = now(); air(t, 0.32, 0.22, { f: 900, to: 5200, q: 2, attack: 0.12 }); osc(1500, t + 0.05, 0.3, 0.05, { to: 2600, attack: 0.08, wet: 0.4 }); },
  ready() { const t = now(); osc(3136, t, 0.5, 0.14, { wet: 0.7 }); osc(4699, t + 0.03, 0.4, 0.07, { wet: 0.7 }); },
  throw() { const t = now(); air(t, 0.22, 0.34, { f: 700, to: 2300, q: 1.3, attack: 0.05 }); osc(300, t, 0.16, 0.12, { type: 'triangle', to: 720, attack: 0.02 }); },
  catch() { const t = now(); osc(240, t, 0.09, 0.5, { to: 120 }); air(t, 0.05, 0.3, { f: 1600, to: 600 }); notes([784, 1175, 1568], 0.055, 0.22, 0.15, { type: 'triangle', wet: 0.4 }); },
  ouch() { const t = now(); osc(300, t, 0.15, 0.7, { to: 90 }); air(t, 0.06, 0.4, { f: 1200, to: 400 }); notes([988, 740, 988, 740], 0.08, 0.14, 0.12, { type: 'triangle', wet: 0.4 }); },
  whiff() { air(now(), 0.16, 0.4, { f: 1400, to: 420, q: 1.4, attack: 0.03 }); },
  clang() { const t = now(); air(t, 0.03, 0.7, { f: 4200, q: 0.5 }); [[1480, 0.3, 0.9], [2217, 0.22, 0.7], [3520, 0.14, 0.5], [5274, 0.08, 0.35]].forEach(([f, v, d]) => osc(f, t, d, v, { to: f * 0.99, wet: 0.6 })); },
  pick() { osc(520, now(), 0.07, 0.16, { type: 'triangle', to: 780 }); },
  plate() { const t = now(); osc(1760, t, 0.12, 0.12, { type: 'triangle', to: 1700, wet: 0.3 }); osc(300, t, 0.06, 0.2, { to: 160 }); },
  open() { notes([659, 784, 988, 1319], 0.08, 0.35, 0.2, { type: 'triangle', wet: 0.5 }); const t = now() + 0.34; for (let i = 0; i < 3; i++) osc(2093, t + i * 0.12, 0.3, 0.1, { wet: 0.7 }); },
  siren() { const t = now(); for (let i = 0; i < 3; i++) { osc(560, t + i * 0.6, 0.32, 0.13, { type: 'sawtooth', to: 880, wet: 0.3 }); osc(880, t + i * 0.6 + 0.3, 0.32, 0.13, { type: 'sawtooth', to: 560, wet: 0.3 }); } },
  whistle() { const t = now(); for (const d of [0, 0.22]) for (let i = 0; i < 5; i++) osc(2350 + (i % 2) * 190, t + d + i * 0.03, 0.05, 0.16, { type: 'square', wet: 0.2 }); },
  beep() { notes([1568, 1568], 0.09, 0.07, 0.16, { type: 'square' }); },
  sizzle() { air(now(), 0.9, 0.34, { f: 5200, to: 3400, q: 0.6, attack: 0.03 }); },
  serve() { notes([784, 1047, 1319], 0.07, 0.5, 0.2, { type: 'triangle', wet: 0.5 }); osc(2637, now() + 0.2, 0.9, 0.07, { wet: 0.8 }); },
  mop() { const t = now(); air(t, 0.2, 0.36, { f: 700, to: 2100, q: 2.5, attack: 0.05 }); osc(480, t + 0.05, 0.13, 0.1, { to: 980 }); },
  burn() { const t = now(); air(t, 0.8, 0.6, { f: 260, to: 1300, q: 0.5, attack: 0.07 }); osc(70, t, 0.6, 0.4, { to: 45 }); },
  alert() { notes([880, 1175, 880, 1175], 0.075, 0.12, 0.24, { type: 'square', wet: 0.3 }); },
  busted() {
    const t = now();
    for (let i = 0; i < 4; i++) { osc(620, t + i * 0.44, 0.24, 0.16, { type: 'sawtooth', to: 930, wet: 0.3 }); osc(930, t + i * 0.44 + 0.22, 0.24, 0.16, { type: 'sawtooth', to: 620, wet: 0.3 }); }
  },
  pass() { notes([523, 659, 784, 1047, 1319], 0.1, 0.7, 0.2, { type: 'triangle', wet: 0.6 }); },
  grind() { const t = now(); for (let i = 0; i < 13; i++) { osc(88 + (i % 3) * 21, t + i * 0.16, 0.17, 0.2, { type: 'sawtooth' }); air(t + i * 0.16, 0.12, 0.2, { f: 700 + (i % 2) * 500 }); } },
  turbo() { const t = now(); osc(90, t, 1.05, 0.3, { type: 'sawtooth', to: 420, attack: 0.05 }); osc(180, t + 0.05, 1, 0.14, { type: 'square', to: 880, attack: 0.08 }); for (let i = 0; i < 12; i++) air(t + i * 0.085, 0.07, 0.24, { f: 900 + i * 180 }); air(t + 1.05, 0.35, 0.3, { f: 3200, to: 500 }); },
  buy() { notes([1047, 1319, 1568, 2093], 0.06, 0.4, 0.2, { type: 'triangle', wet: 0.5 }); const t = now(); air(t, 0.05, 0.5, { f: 5200, q: 0.6 }); osc(2637, t + 0.24, 0.8, 0.12, { wet: 0.7 }); },
  squeak() { const t = now(); for (const d of [0, 0.13]) osc(1250, t + d, 0.1, 0.17, { type: 'triangle', to: 2300, attack: 0.012, wet: 0.2 }); },
  // ---- the set falls into place: pieces, then the big sign
  land() { const t = now(); osc(120 + Math.random() * 70, t, 0.13, 0.42, { to: 48 }); air(t, 0.07, 0.2, { f: 700 + Math.random() * 900, to: 260 }); },
  slam() { const t = now(); osc(130, t, 0.4, 1, { to: 34 }); air(t, 0.22, 0.5, { f: 1300, to: 200, q: 0.5 }); [[660, 0.12], [990, 0.07], [1320, 0.05]].forEach(([f, v]) => osc(f, t + 0.02, 0.9, v, { wet: 0.8 })); },
  fall() { const t = now(); osc(980, t, 1.1, 0.07, { type: 'triangle', to: 190, attack: 0.05, wet: 0.5 }); air(t, 1.1, 0.12, { f: 3000, to: 500, q: 1.4, attack: 0.1 }); },
  hide() { const t = now(); air(t, 0.22, 0.4, { f: 500, to: 180, attack: 0.03 }); osc(130, t + 0.14, 0.18, 0.6, { to: 62 }); air(t + 0.14, 0.05, 0.4, { f: 1800 }); },
  soda() { const t = now(); air(t, 0.7, 0.24, { f: 7000, to: 4200, type: 'highpass', attack: 0.03 }); for (let i = 0; i < 7; i++) osc(500 + Math.random() * 900, t + 0.1 + i * 0.07, 0.06, 0.09, { to: 1700 }); },
  radio() { air(now(), 0.25, 0.2, { f: 1800, to: 3600, q: 3 }); notes([392, 523, 440, 659, 523], 0.11, 0.2, 0.1, { type: 'square' }); },
  stun() { const t = now(); osc(260, t, 0.12, 0.6, { to: 90 }); notes([1319, 1047, 1319, 1047], 0.09, 0.14, 0.13, { type: 'triangle', wet: 0.4 }); },
  rattle() { const t = now(); for (let i = 0; i < 8; i++) { osc(150 + (i % 2) * 40, t + i * 0.06, 0.05, 0.4, { to: 80 }); air(t + i * 0.06, 0.03, 0.3, { f: 2400 }); } },
  phone() { const t = now(); for (const d of [0, 0.42]) for (let i = 0; i < 6; i++) osc(i % 2 ? 1175 : 988, t + d + i * 0.045, 0.05, 0.15, { type: 'square', wet: 0.25 }); },
  ring() { notes([988, 1319, 988, 1319, 1661], 0.07, 0.09, 0.08, { type: 'square', wet: 0.25 }); }, // the chicken and his phone
  dial() { const t = now(); osc(697 + Math.floor(Math.random() * 4) * 81, t, 0.11, 0.1); osc(1209 + Math.floor(Math.random() * 3) * 134, t, 0.11, 0.1); },
  cluck() { const t = now(); for (const [d, f, to, l] of [[0, 520, 300, 0.06], [0.1, 560, 320, 0.06], [0.2, 480, 900, 0.2]]) { osc(f, t + d, l, 0.12, { type: 'sawtooth', to, attack: 0.008 }); osc(f * 2, t + d, l, 0.05, { type: 'triangle', to: to * 2, attack: 0.008 }); } },
  tut() { const t = now(); for (const d of [0, 0.2]) { air(t + d, 0.045, 0.6, { f: 1900, to: 900, q: 2.4 }); osc(900, t + d, 0.04, 0.16, { type: 'triangle', to: 420 }); } for (let i = 0; i < 5; i++) air(t + 0.45 + i * 0.075, 0.05, 0.1, { f: 4200 + (i % 2) * 1300, q: 3 }); },
  huh() { osc(330, now(), 0.16, 0.16, { type: 'triangle', to: 560, attack: 0.02 }); },
  thud() { const t = now(); osc(150, t, 0.2, 0.8, { to: 45 }); air(t, 0.1, 0.35, { f: 900, to: 300 }); },
  chute() { const t = now(); air(t, 1.1, 0.3, { f: 1600, to: 380, q: 1.6, attack: 0.05 }); osc(900, t, 1.1, 0.16, { type: 'triangle', to: 190, attack: 0.03, wet: 0.5 }); },
  spit() { const t = now(); air(t, 0.12, 0.45, { f: 2600, to: 900, q: 1.2 }); osc(260, t + 0.26, 0.09, 0.35, { to: 110 }); air(t + 0.26, 0.07, 0.3, { f: 1100 }); },
  bump() { const t = now(); osc(190, t, 0.13, 0.6, { to: 74 }); air(t, 0.05, 0.25, { f: 700, to: 300 }); osc(420, t + 0.02, 0.12, 0.13, { type: 'triangle', to: 250 }); },
  flush() { const t = now(); air(t, 0.05, 0.35, { f: 2300, q: 2 }); air(t + 0.08, 1.5, 0.34, { f: 2100, to: 330, q: 0.9, attack: 0.12 }); air(t + 0.3, 1.1, 0.16, { f: 480, to: 190, q: 3, attack: 0.3 }); for (let i = 0; i < 5; i++) osc(420 - i * 45, t + 1.05 + i * 0.1, 0.09, 0.12, { to: 190 - i * 15 }); },
  splash() { const t = now(); for (const d of [0, 0.17, 0.33]) { air(t + d, 0.13, 0.24, { f: 2600 + d * 2000, to: 900, q: 0.9, attack: 0.02 }); osc(700 + d * 900, t + d + 0.03, 0.06, 0.08, { to: 1500 }); } },
  // ---- the cellar and the castle
  hang() { // iron chains, a creaking beam, and the weight that drops into them
    const t = now();
    for (let i = 0; i < 9; i++) { osc(1500 + Math.random() * 2300, t + i * 0.045 + Math.random() * 0.02, 0.09, 0.07, { type: 'triangle', wet: 0.5 }); air(t + i * 0.045, 0.02, 0.16, { f: 4200, q: 3 }); }
    osc(96, t + 0.42, 0.3, 0.8, { to: 38 });
    air(t + 0.42, 0.06, 0.4, { f: 900, to: 260 });
    osc(210, t + 0.5, 0.55, 0.09, { type: 'sawtooth', to: 158, attack: 0.09, wet: 0.7 });
    osc(166, t + 0.95, 0.5, 0.07, { type: 'sawtooth', to: 222, attack: 0.09, wet: 0.7 });
  },
  slice() { // the point goes in, then a long wet tear
    const t = now();
    air(t, 0.05, 0.6, { f: 6200, to: 2600, q: 1.5 });
    osc(190, t, 0.1, 0.5, { to: 60 });
    for (let i = 0; i < 13; i++) air(t + 0.08 + i * 0.05 + Math.random() * 0.015, 0.045, 0.2 + Math.random() * 0.22, { f: 2600 - i * 130 + Math.random() * 500, to: 700, q: 2.2 });
    osc(58, t, 0.9, 0.3, { type: 'triangle', to: 43, attack: 0.1, wet: 0.4 });
  },
  tug() { // squelch
    const t = now(), f = 300 + Math.random() * 160;
    osc(f, t, 0.13, 0.42, { to: f * 0.3, attack: 0.012 });
    osc(f * 0.5, t + 0.1, 0.09, 0.3, { to: f * 1.25, attack: 0.02 });
    for (let i = 0; i < 4; i++) air(t + i * 0.032, 0.05, 0.3, { f: 420 + Math.random() * 520, to: 190, q: 5 });
    air(t + 0.13, 0.03, 0.22, { f: 1700, to: 600, q: 3 });
  },
  gutted() { // everything lands in the bucket, and something in the dark draws a bow across its strings
    const t = now();
    osc(130, t, 0.35, 0.8, { to: 34 });
    air(t, 0.22, 0.6, { f: 900, to: 160, q: 0.8 });
    for (let i = 0; i < 6; i++) { const f = 240 + Math.random() * 260; osc(f, t + 0.06 + i * 0.05, 0.08, 0.2, { to: f * 0.4 }); }
    for (const [f, v] of [[622, 0.05], [659, 0.05], [932, 0.035], [1319, 0.02]]) osc(f, t + 0.16, 1.1, v, { type: 'sawtooth', to: f * 0.985, attack: 0.03, wet: 0.9 });
  },
  thunder() { const t = now(); air(t, 0.16, 0.9, { f: 2600, to: 500, q: 0.4 }); air(t + 0.08, 2.1, 0.95, { f: 330, to: 70, q: 0.6, attack: 0.04 }); osc(74, t + 0.03, 1.7, 0.7, { to: 30 }); for (let i = 0; i < 5; i++) air(t + 0.35 + i * 0.24 + Math.random() * 0.1, 0.22, 0.4, { f: 240 - i * 25, to: 80, q: 0.7 }); },
  fanfare() { const t = now(); [[523, 0], [523, 0.14], [523, 0.28], [698, 0.42], [659, 0.7], [698, 0.84], [880, 0.98]].forEach(([f, d], i) => { const l = i === 3 || i === 6 ? 0.5 : 0.13; osc(f, t + d, l, 0.13, { type: 'sawtooth', attack: 0.015, wet: 0.4 }); osc(f * 1.5, t + d, l, 0.06, { type: 'square', attack: 0.015, wet: 0.4 }); }); },
  boo() { const t = now(); osc(330, t, 0.85, 0.34, { type: 'triangle', to: 190, attack: 0.1, wet: 0.9 }); osc(495, t, 0.85, 0.14, { to: 280, attack: 0.12, wet: 0.9 }); air(t, 0.7, 0.14, { f: 700, to: 300, q: 2, attack: 0.1 }); },
  // ---- the rides of the night fair
  hum() { // rollers under old vinyl, and somebody who enjoys it
    const t = now();
    for (let i = 0; i < 12; i++) osc(i % 2 ? 74 : 66, t + i * 0.1, 0.11, 0.3, { type: 'sawtooth', attack: 0.03 });
    air(t, 1.2, 0.05, { f: 420, to: 520, q: 3, attack: 0.2 });
    [392, 440, 494, 440, 587].forEach((f, i) => osc(f, t + 0.25 + i * 0.19, 0.22, 0.1, { type: 'triangle', to: f * 1.02, attack: 0.05, wet: 0.5 }));
  },
  lever() { const t = now(); for (let i = 0; i < 4; i++) { air(t + i * 0.032, 0.02, 0.4, { f: 3400 - i * 300, q: 3 }); osc(900 - i * 90, t + i * 0.032, 0.03, 0.14, { type: 'square', to: 500 }); } osc(170, t + 0.13, 0.26, 0.9, { to: 42 }); air(t + 0.13, 0.07, 0.5, { f: 1500, to: 300 }); osc(1310, t + 0.13, 0.4, 0.09, { wet: 0.7 }); },
  zap() { // half a second of mains hum with teeth in it, and a voice that cannot hold a note any more
    const t = now(), d = 0.6;
    osc(50, t, d, 0.34, { type: 'sawtooth', to: 53, attack: 0.02 });
    osc(101, t, d, 0.2, { type: 'square', to: 97, attack: 0.02 });
    osc(1610, t, d, 0.035, { type: 'sawtooth', to: 1480, attack: 0.02 });
    for (let i = 0; i < 11; i++) air(t + Math.random() * d, 0.02 + Math.random() * 0.03, 0.2 + Math.random() * 0.4, { f: 2600 + Math.random() * 5200, q: 1.6 });
    const high = 430 + Math.random() * 160;
    for (let i = 0; i < 9; i++) osc(high * (i % 2 ? 1.16 : 0.9), t + 0.03 + i * 0.058, 0.066, 0.1, { type: 'sawtooth', to: high * (i % 2 ? 0.94 : 1.12), attack: 0.012, wet: 0.5 });
  },
  ding() { // done! The bell of a kitchen clock, then it sizzles
    const t = now();
    osc(110, t, 0.5, 0.6, { to: 34 });
    [[2217, 0.3, 1.5], [4434, 0.12, 0.9], [5910, 0.07, 0.6]].forEach(([f, v, l]) => osc(f, t + 0.12, l, v, { wet: 0.8 }));
    air(t + 0.2, 1.7, 0.32, { f: 5400, to: 2900, q: 0.6, attack: 0.05 });
    for (let i = 0; i < 7; i++) air(t + 0.3 + Math.random() * 1.2, 0.02, 0.3, { f: 3600 + Math.random() * 2400, q: 3 });
    for (const [f, v] of [[587, 0.04], [622, 0.04], [880, 0.03]]) osc(f, t + 0.5, 1.4, v, { type: 'sawtooth', to: f * 0.98, attack: 0.12, wet: 0.9 }); // far away, somebody draws a bow across a string
  },
  clamp() { // a ring snaps shut, and four screws bite
    const t = now();
    osc(240, t + 0.12, 0.16, 0.8, { to: 60 });
    [[1760, 0.2, 0.5], [2637, 0.13, 0.4], [4186, 0.07, 0.3]].forEach(([f, v, d]) => osc(f, t + 0.12, d, v, { to: f * 0.99, wet: 0.5 }));
    for (let i = 0; i < 8; i++) air(t + 0.2 + i * 0.034, 0.02, 0.3, { f: 2600 + i * 170, q: 6 });
    osc(420, t + 0.2, 0.28, 0.06, { type: 'sawtooth', to: 760, attack: 0.03, wet: 0.3 });
  },
  saw() { // it whines, it bites, it whines lower: bone is hard. Somebody hums along, because there is nothing else to do
    const t = now(), d = 1.42;
    osc(620, t, 0.14, 0.12, { type: 'sawtooth', to: 1180, attack: 0.05 });
    for (let i = 0; i < 13; i++) {
      const f = 860 + 150 * Math.sin(i * 1.9) + Math.random() * 60, a = t + 0.1 + i * 0.1;
      osc(f, a, 0.125, 0.12, { type: 'sawtooth', to: f * (i % 3 ? 0.93 : 1.1), attack: 0.02 });
      osc(f / 4, a, 0.125, 0.16, { type: 'square', to: f / 4.3, attack: 0.02 });
      air(a, 0.1, 0.24 + Math.random() * 0.16, { f: 3300 + Math.random() * 1500, to: 2100, q: 1.2, attack: 0.02 });
    }
    osc(1100, t + d, 0.3, 0.1, { type: 'sawtooth', to: 240, attack: 0.01 });
    [330, 392, 349, 415].forEach((f, i) => osc(f, t + 0.12 + i * 0.32, 0.34, 0.09, { type: 'triangle', to: f * 1.09, attack: 0.06, wet: 0.6 }));
  },
  pop() { // a plunger lets go of a drain, only that it is no drain
    const t = now();
    osc(150, t, 0.09, 0.5, { to: 90, attack: 0.03 });
    osc(210, t + 0.07, 0.13, 1, { to: 820 });
    air(t + 0.08, 0.05, 0.6, { f: 1500, to: 500 });
    air(t + 0.1, 0.55, 0.16, { f: 2600, to: 6200, q: 0.8, attack: 0.05 });
    for (let i = 0; i < 5; i++) osc(150 + i * 14, t + 0.2 + i * 0.075, 0.09, 0.22 - i * 0.035, { to: 260 }); // it wobbles
  },
  scoop() { // squish, a long pull, and one string after the other goes
    const t = now();
    for (let i = 0; i < 6; i++) air(t + i * 0.035, 0.06, 0.4, { f: 500 + Math.random() * 700, to: 260, q: 2.4 });
    osc(120, t, 0.24, 0.5, { to: 210, attack: 0.05 });
    osc(170, t + 0.2, 0.66, 0.12, { type: 'sawtooth', to: 460, attack: 0.1 });
    [0.33, 0.47, 0.61, 0.76].forEach((s, i) => { osc(330 + i * 90, t + s, 0.16, 0.42, { type: 'triangle', to: 95, wet: 0.4 }); air(t + s, 0.025, 0.45, { f: 2100 + i * 350, q: 2 }); });
  },
  snap() { // the last one. Then it is very quiet in there, and somebody is happy
    const t = now();
    osc(880, t, 0.24, 0.5, { type: 'triangle', to: 80, wet: 0.7 });
    air(t, 0.03, 0.6, { f: 3000, q: 1.6 });
    [523, 659, 784].forEach((f, i) => osc(f, t + 0.3 + i * 0.15, 0.5, 0.09, { type: 'triangle', to: f * 0.965, attack: 0.05, wet: 0.9 }));
  },
  plop() { const t = now(); osc(420, t, 0.1, 0.6, { to: 130 }); osc(160, t + 0.06, 0.12, 0.55, { to: 520 }); air(t, 0.16, 0.4, { f: 900, to: 300, q: 1.6 }); osc(1568, t + 0.1, 0.7, 0.1, { wet: 0.8 }); for (let i = 0; i < 4; i++) osc(190, t + 0.24 + i * 0.09, 0.08, 0.2 - i * 0.04, { to: 260 }); },
  lid() { const t = now(); osc(330, t + 0.42, 0.09, 0.7, { type: 'triangle', to: 210 }); osc(270, t + 0.6, 0.07, 0.4, { type: 'triangle', to: 190 }); osc(290, t + 0.7, 0.05, 0.22, { type: 'triangle', to: 220 }); for (const s of [0.95, 1.08, 1.21]) { air(t + s, 0.03, 0.5, { f: 3600, q: 1.5 }); osc(1500, t + s, 0.05, 0.12, { type: 'square', to: 700 }); } }, // lands, rocks, and three staples
  duh() { const t = now(); osc(196, t, 0.32, 0.3, { type: 'triangle', to: 147, attack: 0.04, wet: 0.5 }); osc(392, t, 0.3, 0.08, { type: 'sawtooth', to: 290, attack: 0.05, wet: 0.5 }); [262, 330, 262].forEach((f, i) => osc(f, t + 0.4 + i * 0.13, 0.12, 0.16, { type: 'triangle', to: f * 0.92, attack: 0.02, wet: 0.5 })); },
  trance() { // a soft voice, and a scale without an end
    const t = now();
    for (let i = 0; i < 18; i++) osc(311 * 2 ** ((i % 6) / 6), t + i * 0.22, 0.62, 0.085, { to: 311 * 2 ** ((i % 6) / 6) * 1.02, attack: 0.18, wet: 1 });
    [98, 147, 196].forEach((f, i) => osc(f, t, 4.2, 0.13 - i * 0.03, { type: 'triangle', to: f * 1.02, attack: 0.9, wet: 0.5 }));
    air(t, 4, 0.04, { f: 500, to: 1400, q: 1.6, attack: 1.4 });
  },
  crumble() { const t = now(); for (let i = 0; i < 18; i++) air(t + i * 0.035 + Math.random() * 0.03, 0.05, 0.34 * (1 - i / 22), { f: 1500 - i * 60 + Math.random() * 500, to: 300, q: 1.8 }); air(t + 0.25, 0.8, 0.3, { f: 700, to: 160, q: 0.6, attack: 0.1 }); osc(105, t + 0.3, 0.25, 0.45, { to: 40 }); },
  rocket() { // up, a moment of nothing, and the whole sky
    const t = now(), f = 620 + Math.random() * 260;
    osc(f, t, 0.36, 0.06, { type: 'triangle', to: f * 3.4, attack: 0.03, wet: 0.5 });
    air(t, 0.34, 0.14, { f: 1800, to: 5200, q: 1.4, attack: 0.04 });
    osc(125, t + 0.38, 0.55, 0.75, { to: 30 });
    air(t + 0.38, 0.5, 0.5, { f: 1100, to: 130, q: 0.5, wet: 0.4 });
    for (let i = 0; i < 12; i++) air(t + 0.55 + Math.random() * 0.75, 0.022, 0.05 + Math.random() * 0.16, { f: 3200 + Math.random() * 4200, q: 2.4 });
  },
  suck() { // a pump that is far too strong, wet lips on steel, and somebody who tries to say something
    const t = now(), d = 0.58;
    osc(58, t, d, 0.3, { type: 'sawtooth', to: 74, attack: 0.05 });
    osc(117, t, d, 0.1, { type: 'square', to: 149, attack: 0.05 });
    air(t, d, 0.42, { f: 380, to: 1500, q: 3.2, attack: 0.22 });
    air(t + 0.1, 0.42, 0.16, { f: 5200, to: 6800, q: 1, attack: 0.1 });
    for (let i = 0; i < 6; i++) { const f = 190 + Math.random() * 210; osc(f, t + 0.05 + i * 0.085, 0.07, 0.17, { to: f * 2.1, attack: 0.012 }); } // slurp
    const m = 250 + Math.random() * 50;
    [1, 1.24, 0.92].forEach((k, i) => osc(m * k, t + 0.06 + i * 0.16, 0.17, 0.12, { type: 'triangle', to: m * k * 0.86, attack: 0.03, wet: 0.4 })); // mmmh!
  },
  stretch() { // rubber that was never meant to go this far. One strand after the other gives up
    const t = now(), d = 0.58, f = 150 + Math.random() * 40;
    for (let i = 0; i < 17; i++) { const k = i / 16; osc(f * (1 + 1.5 * k), t + d * k ** 0.9, 0.035, 0.1 + 0.12 * k, { type: 'sawtooth', to: f * (1.35 + 1.7 * k) }); }
    air(t, d, 0.2, { f: 700, to: 2600, q: 5, attack: 0.3 });
    osc(66, t, d, 0.24, { type: 'sawtooth', to: 104, attack: 0.05 });
    for (const k of [0.24, 0.47]) { const s = t + k + Math.random() * 0.06, g = 520 + Math.random() * 500; osc(g, s, 0.12, 0.26, { type: 'triangle', to: g * 0.32 }); air(s, 0.03, 0.32, { f: 2400, to: 900 }); } // twang
    osc(560, t + 0.04, 0.5, 0.075, { type: 'triangle', to: 930, attack: 0.16, wet: 0.7 }); // the voice goes up and up
  },
  peel() { // a whip, a pop, everything lands somewhere, and then it is very quiet
    const t = now();
    air(t, 0.09, 0.8, { f: 1300, to: 6200, q: 1.2, attack: 0.02 });
    osc(980, t + 0.05, 0.12, 0.5, { type: 'triangle', to: 90 });
    osc(150, t + 0.08, 0.26, 0.95, { to: 38 });
    air(t + 0.08, 0.05, 0.9, { f: 3000, q: 0.4 });
    for (let i = 0; i < 9; i++) { const s = t + 0.16 + Math.random() * 0.42, f = 170 + Math.random() * 330; osc(f, s, 0.08, 0.26, { to: f * 0.38 }); air(s, 0.04, 0.18, { f: 1100, to: 420, q: 1.6 }); } // splat, splat
    for (let i = 0; i < 4; i++) osc(1250 - i * 90, t + 1.0 + i * 0.42 + Math.random() * 0.1, 0.07, 0.11, { to: 2300, attack: 0.01, wet: 0.7 }); // drip
    for (const [f, v] of [[1245, 0.05], [1319, 0.05], [1480, 0.03]]) osc(f, t + 0.42, 1.7, v, { type: 'sawtooth', to: f * 1.015, attack: 0.16, wet: 0.9 });
  },
  honk() { // a rubber horn, an engine with a cough, and two bars of a very cheap brass band
    const t = now(), up = Math.random() < 0.5 ? 1 : 1.12;
    for (const [d, f] of [[0, 392], [0.17, 311]]) { osc(f * up, t + d, 0.14, 0.17, { type: 'sawtooth', to: f * up * 0.93, attack: 0.012, wet: 0.2 }); osc(f * up * 2.02, t + d, 0.12, 0.07, { type: 'square', to: f * up * 1.86, attack: 0.012 }); }
    for (let i = 0; i < 12; i++) osc(66 + Math.random() * 14, t + i * 0.12, 0.06, 0.16, { type: 'sawtooth', to: 42 });
    [[131, 0.42], [330, 0.6], [392, 0.6], [330, 0.78], [98, 0.96], [294, 1.14], [349, 1.14], [294, 1.32]].forEach(([f, d]) => osc(f, t + d, 0.12, f < 200 ? 0.2 : 0.055, { type: f < 200 ? 'triangle' : 'square', attack: 0.012, wet: 0.25 }));
  },
  shove() { const t = now(); osc(210, t, 0.16, 0.7, { to: 70 }); air(t, 0.08, 0.4, { f: 1500 }); notes([784, 622, 494], 0.07, 0.12, 0.14, { type: 'square' }); },
  // ---- the surprises of each level
  warn() { notes([587, 554, 587, 554], 0.13, 0.16, 0.14, { type: 'triangle', wet: 0.4 }); },
  fuse() { const t = now(); air(t, 0.07, 0.6, { f: 5200, q: 0.5 }); osc(330, t, 0.7, 0.3, { type: 'sawtooth', to: 38 }); osc(120, t + 0.05, 0.5, 0.4, { to: 40 }); },
  bell() { const t = now(); for (const d of [0, 0.2, 0.4]) { osc(2093, t + d, 0.7, 0.16, { wet: 0.6 }); osc(3140, t + d, 0.4, 0.07, { wet: 0.6 }); air(t + d, 0.02, 0.2, { f: 6000 }); } },
  disco() { const t = now(); osc(196, t, 0.5, 0.25, { type: 'sawtooth', to: 784, attack: 0.05, wet: 0.3 }); notes([784, 988, 1175, 988, 1319], 0.1, 0.18, 0.13, { type: 'square', wet: 0.4 }); },
  wave() { const t = now(); air(t, 2.6, 0.5, { f: 420, to: 1500, q: 0.5, attack: 1.1 }); air(t + 1.2, 1.8, 0.3, { f: 3800, to: 900, q: 0.6, attack: 0.3 }); },
  love() { const t = now(); air(t, 0.22, 0.3, { f: 2600, to: 900, q: 3 }); osc(180, t + 0.2, 0.12, 0.5, { to: 80 }); [659, 831, 988, 1319, 1661].forEach((f, i) => osc(f, t + 0.28 + i * 0.09, 0.7, 0.13, { type: 'triangle', wet: 0.7 })); },
  float() { const t = now(); osc(110, t, 1.5, 0.3, { to: 440, attack: 0.3, wet: 0.7 }); osc(165, t + 0.1, 1.5, 0.2, { type: 'triangle', to: 880, attack: 0.4, wet: 0.8 }); },
  howl() { const t = now(); osc(260, t, 0.5, 0.34, { type: 'triangle', to: 620, attack: 0.12, wet: 0.8 }); osc(620, t + 0.42, 1.1, 0.3, { type: 'triangle', to: 470, attack: 0.04, wet: 0.9 }); osc(1240, t + 0.42, 0.9, 0.05, { to: 930, wet: 0.9 }); },
  chat() { const t = now(); for (let i = 0; i < 6; i++) osc(240 + Math.random() * 190, t + i * 0.085, 0.075, 0.17, { type: 'triangle', to: 230 + Math.random() * 240, attack: 0.012 }); },
  quack() { const t = now(); for (const d of [0, 0.2]) { osc(520, t + d, 0.15, 0.24, { type: 'sawtooth', to: 300, attack: 0.012 }); air(t + d, 0.12, 0.2, { f: 1100, to: 700, q: 4 }); } notes([1319, 1661, 1976, 2637], 0.07, 0.4, 0.13, { type: 'triangle', wet: 0.6 }); },
  chitter() { const t = now(); for (let i = 0; i < 6; i++) osc(1150 + (i % 2) * 380 + Math.random() * 120, t + i * 0.055, 0.05, 0.13, { type: 'square', to: 850, wet: 0.2 }); },
  dare() { notes([784, 1175, 1568], 0.08, 0.4, 0.18, { type: 'triangle', wet: 0.6 }); osc(3136, now() + 0.26, 0.7, 0.07, { wet: 0.8 }); },
  sign() { const t = now(); osc(330, t, 0.09, 0.22, { type: 'triangle', to: 220 }); osc(247, t + 0.09, 0.13, 0.2, { type: 'triangle', to: 180 }); },
};

// ------------------------------------------------------------------ music: a sneaky after-hours lounge trio
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const CHORDS = [[45, [60, 64, 67]], [45, [60, 64, 66]], [50, [57, 60, 65]], [52, [56, 62, 65]]]; // Am, Am6, Dm7, E7b9
const WALK = [[0, 3, 7, 6], [5, 7, 3, 1], [0, 3, 7, 5], [0, 4, 7, 11]];
const TUNE = [76, 0, 0, 75, 76, 0, 72, 0, 69, 0, 0, 0, 71, 72, 0, 0, 74, 0, 0, 72, 74, 0, 77, 0, 76, 0, 0, 74, 71, 0, 68, 0];
const BEAT = 60 / 112;
let step = 0, nextAt = 0, dancing = false;
function sequence() {
  if (document.hidden || ctx.state !== 'running') return;
  if (nextAt < now()) nextAt = now() + 0.06;
  while (nextAt < now() + 0.3) {
    const s = step % 32, bar = Math.floor(s / 8), [root, chord] = CHORDS[bar], swing = s % 2 ? BEAT * 0.12 : 0, t = nextAt + swing;
    if (dancing) {
      if (s % 2 === 0) { osc(150, t, 0.16, 0.6, { to: 44, out: music }); air(t, 0.02, 0.2, { f: 2400, out: music }); } else air(t, 0.09, 0.2, { f: 7600, type: 'highpass', out: music });
      if (s % 4 === 2) air(t, 0.13, 0.28, { f: 1700, q: 0.7, out: music, wet: 0.2 });
      osc(hz(root - (s % 2 ? 0 : 12)), nextAt, 0.17, 0.3, { type: 'sawtooth', to: hz(root - (s % 2 ? 0 : 12)) * 0.99, out: music });
      if (s % 8 === 1 || s % 8 === 4 || s % 8 === 7) for (const n of chord) osc(hz(n + 12), nextAt, 0.13, 0.05, { type: 'square', out: music, wet: 0.3 });
      step++;
      nextAt += BEAT / 2;
      continue;
    }
    if (s % 2 === 0) osc(hz(root - 12 + WALK[bar][(s % 8) / 2]), t, 0.42, 0.3, { type: 'triangle', out: music });
    if (s % 8 === 3 || s % 8 === 6) for (const n of chord) osc(hz(n), t, 0.2, 0.035, { type: 'triangle', out: music, wet: 0.2 });
    if (TUNE[s] && step % 128 >= 32) osc(hz(TUNE[s]), t, 0.85, 0.075, { out: music, attack: 0.008, wet: 0.35 });
    air(t, 0.05, s % 4 === 2 ? 0.09 : 0.032, { f: 8200, type: 'highpass', out: music });
    if (s % 8 === 4) air(t, 0.1, 0.055, { f: 1900, q: 0.6, out: music });
    step++;
    nextAt += BEAT / 2;
  }
}

let mood = '';
/** In the dark the band plays on, but very softly. */
const volume = () => (muted ? 0 : mood === 'blackout' ? 0.12 : 0.5);

/** Must be called from a click/tap: browsers block audio before that. */
export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  bus = gain(0.62, comp);
  music = gain(volume(), comp);

  white = ctx.createBuffer(1, ctx.sampleRate * 2.5, ctx.sampleRate);
  const w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;

  verb = ctx.createConvolver();
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.1, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4; }
  verb.buffer = ir;
  verb.connect(gain(0.5, comp));

  // Grill hiss and a low pulse that swells with suspicion; audioMood() rides their volume.
  const loop = (type, f, q) => {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = gain(0, comp);
    s.buffer = white;
    s.loop = true;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    s.connect(b).connect(g);
    s.start();
    return g;
  };
  hiss = loop('bandpass', 5200, 0.5);
  tense = gain(0, comp);
  const o = ctx.createOscillator(), lfo = ctx.createOscillator(), trem = gain(0.5, tense), depth = gain(0.5, trem.gain);
  o.type = 'triangle';
  o.frequency.value = 58;
  lfo.frequency.value = 2.3;
  o.connect(trem);
  lfo.connect(depth);
  o.start();
  lfo.start();
  setInterval(sequence, 90);
}

/** Phones silence a page that was in the background, or during a call. Any tap brings the sound back. */
export function wakeAudio() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }

export function sfx(name) {
  if (ctx?.state === 'running') SFX[name]?.();
}
/** `event` is the surprise that is going on, or ''. */
export function audioMood(suspicion, grilling, event = '') {
  dancing = event === 'disco';
  if (!ctx) return;
  if (event !== mood) { mood = event; music.gain.setTargetAtTime(volume(), now(), 0.12); }
  hiss.gain.setTargetAtTime(grilling ? 0.035 : 0, now(), 0.2);
  tense.gain.setTargetAtTime(Math.max(0, (suspicion - 45) / 55) * 0.34, now(), 0.5);
}
/** @returns {boolean} true when the music is now off */
export function toggleMusic() {
  muted = !muted;
  music?.gain.setTargetAtTime(volume(), now(), 0.05);
  return muted;
}
