// Mini Mayhem game bank. Each game runs on its own phone in a 360 x 500 play area, then reports one result.
// A game: { id, t: title, r: rule, dur: ms of play, lower: true if a smaller value wins, typing: shows the word box,
//           make(A) -> { frame(t, dt), down(x, y, t), move(x, y, t), up(x, y, t), end() } }
// A gives: c (canvas), W, H, rng() (seeded: the same layout on every phone), txt, dot, box, input, buzz(ms),
//          done(value, text): the result (value null = no score). Call it once; time t is ms since the round started.
(() => {
const COL = ['#ff8a5c', '#4fc3ff', '#9be15d', '#c98bff', '#ffcc33', '#ff7ab6'];
const INK = '#fffaf0', MUTE = '#c2b6e6', PANEL = '#3a2d68', OK = '#4cd07d', BAD = '#ff5d6c', GOLD = '#ffcc33';
const net = n => n >= 0 ? n + ' right' : '−' + -n + ' (oops!)';
const s1 = t => (t / 1000).toFixed(1) + 's', s2 = t => (t / 1000).toFixed(2) + 's';
const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// spread n points apart from each other inside a rectangle
function scatter(rng, n, x0, y0, x1, y1, gap) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    let x, y, ok = false;
    for (let k = 0; k < 80 && !ok; k++) { x = x0 + rng() * (x1 - x0); y = y0 + rng() * (y1 - y0); ok = pts.every(p => dist(p[0], p[1], x, y) > gap); }
    pts.push([x, y]);
  }
  return pts;
}
// a 3 x 4 number pad at the bottom of the play area
const PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'];
function padDraw(A) { PAD.forEach((k, i) => { const x = 30 + (i % 3) * 102, y = 250 + (i / 3 | 0) * 60; A.box(x, y, 96, 52, 12, k === '✓' ? GOLD : PANEL); A.txt(k, x + 48, y + 27, 24, k === '✓' ? '#3a2700' : INK); }); }
function padHit(x, y) { for (let i = 0; i < 12; i++) { const bx = 30 + (i % 3) * 102, by = 250 + (i / 3 | 0) * 60; if (x >= bx && x < bx + 96 && y >= by && y < by + 52) return PAD[i]; } return null; }
function balloon(A, x, y, r, col) {
  const c = A.c; c.strokeStyle = '#ffffff55'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y + r); c.quadraticCurveTo(x + 6, y + r + 14, x, y + r + 26); c.stroke();
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r * 0.88, r, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(x - 5, y + r + 5); c.lineTo(x + 5, y + r + 5); c.lineTo(x, y + r - 2); c.fill();
  A.dot(x - r * 0.35, y - r * 0.4, r * 0.18, '#ffffff66');
}
function burst(A, x, y, k, col) { const c = A.c; c.strokeStyle = col; c.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(x + Math.cos(a) * (10 + k * 20), y + Math.sin(a) * (10 + k * 20)); c.lineTo(x + Math.cos(a) * (18 + k * 30), y + Math.sin(a) * (18 + k * 30)); c.stroke(); } }
const score = (A, s) => A.txt(s, A.W / 2, 26, 26, INK);
const WORDS = ('cat dog sun hat cup map box fox owl bee pig cow egg jam pie bus car van sky sea ice fan pen ink log mud nut oak pan rat sod tap web zip ' +
  'frog duck lamp moon star fish cake rain snow leaf tree rock sand ship kite drum bell coin ring sock shoe milk corn bear wolf lion goat ' +
  'apple bread chair cloud dance eagle flame grape house juice lemon mango night ocean pizza queen robot smile tiger train whale zebra').split(' ');

// a tiny synth for games with music: one shared audio context, started on a tap (phones only allow sound after one)
let AC = null;
function unlockAudio() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } }
function beep(freq, len) { if (!AC || AC.state !== 'running') return; try { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + len + 0.02); } catch (e) {} }
window.GAMES = [
// 1
{ id: 'clock', t: 'Stop the clock', r: 'Tap when you think the clock hits exactly 5.00. It hides after 2 seconds!', dur: 9000, lower: true,
  make(A) { return {
    frame(t) { const see = t < 2000; A.c.globalAlpha = see ? (t < 1500 ? 1 : (2000 - t) / 500) : 0.5; A.txt(see ? (t / 1000).toFixed(2) : '?.??', 180, 220, 96, INK); A.c.globalAlpha = 1; A.txt('Tap anywhere to stop at 5.00', 180, 320, 17, MUTE, 'center', 1); },
    down(x, y, t) { A.done(Math.abs(t - 5000), s2(t)); },
    end() { A.done(null, 'No tap'); } }; } },
// 2
{ id: 'reflex', t: 'Lightning reflex', r: 'Tap the moment it turns green. Too soon and you\'re out!', dur: 6000, lower: true,
  make(A) { const delay = 1200 + A.rng() * 2800; let g = -1; return {
    frame(t) { if (t >= delay && g < 0) g = t; A.c.fillStyle = g < 0 ? '#7a2232' : '#1f9a55'; A.c.fillRect(0, 0, A.W, A.H); A.txt(g < 0 ? 'Wait…' : 'TAP!', 180, 230, 84, INK); if (g < 0) A.txt('for green', 180, 300, 18, '#ffd0d6', 'center', 1); if (g >= 0 && t - g > 1500) A.done(null, 'Too slow'); },
    down(x, y, t) { if (g < 0) A.done(null, 'Too soon!'); else { const ms = Math.max(1, Math.round(t - g)); A.done(ms, ms + ' ms'); } } }; } },
// 3
{ id: 'count', t: 'Quick count', r: 'Dots flash for a moment. How many were there?', dur: 9000, lower: true,
  make(A) { const n = 15 + (A.rng() * 31 | 0), pts = scatter(A.rng, n, 25, 25, 335, 475, 30), sz = pts.map(() => 9 + A.rng() * 6); let typed = '';
    const SHOW = 1600; return {
    frame(t) { if (t < SHOW) { pts.forEach((p, i) => A.dot(p[0], p[1], sz[i], COL[i % 6])); return; }
      A.txt(typed || '?', 180, 120, 84, INK); A.txt('How many dots?', 180, 190, 18, MUTE, 'center', 1); padDraw(A); },
    down(x, y, t) { if (t < SHOW) return; const k = padHit(x, y); if (!k) return;
      if (k === '⌫') typed = typed.slice(0, -1); else if (k === '✓') { if (typed) A.done(Math.abs(+typed - n), 'Said ' + typed + ' (it was ' + n + ')'); } else if (typed.length < 2) typed = (typed + k).replace(/^0/, ''); },
    end() { if (typed) A.done(Math.abs(+typed - n), 'Said ' + typed + ' (it was ' + n + ')'); else A.done(null, 'No guess (it was ' + n + ')'); } }; } },
// 4
{ id: 'dodge', t: 'Dodge!', r: 'Keep your finger down and steer your ball away from the falling rocks. Last the longest!', dur: 12000,
  make(A) { const rocks = []; for (let s = 400; s < 12000;) { rocks.push({ t: s, x: 15 + A.rng() * 330, r: 11 + A.rng() * 14, v: (0.16 + A.rng() * 0.12) * (1 + s / 9000), w: (A.rng() - 0.5) * 0.05 }); s += (330 - s / 60) * (0.4 + A.rng()); }
    let px = 180, py = 420; return {
    frame(t) { for (const r of rocks) { if (r.t > t) break; const a = t - r.t, y = -30 + a * r.v, x = r.x + a * r.w; if (y > 540) continue; A.dot(x, y, r.r, '#8a7bb8'); A.dot(x - r.r * 0.3, y - r.r * 0.3, r.r * 0.3, '#a99ad6');
        if (dist(x, y, px, py) < r.r + 12) { A.dot(px, py, 14, BAD); A.done(t, 'Lasted ' + s1(t)); return; } }
      A.dot(px, py, 14, '#4fe0c6'); A.dot(px - 4, py - 4, 4, '#fff'); A.txt(s1(t), 180, 26, 24, INK); },
    down(x, y) { px = clamp(x, 14, 346); py = clamp(y - 45, 14, 486); }, move(x, y) { this.down(x, y); },
    end() { A.done(12000, 'Survived it all!'); } }; } },
// 5
{ id: 'memory', t: 'Flash memory', r: 'Six squares light up for 2 seconds. Tap them all, fast. Three mistakes and you\'re done.', dur: 10000,
  make(A) { const cells = []; while (cells.length < 6) { const k = A.rng() * 16 | 0; if (!cells.includes(k)) cells.push(k); } const got = new Set(), bad = new Set(), SHOW = 2000;
    const fin = t => { const net = got.size - bad.size; A.done(net * 100000 + Math.max(0, 99999 - Math.round(t)), got.size + '/6' + (bad.size ? ', ' + bad.size + ' wrong' : '') + ' · ' + s1(t)); };
    return {
    frame(t) { A.txt(t < SHOW ? 'Remember these!' : 'Tap the ones that lit up', 180, 50, 22, t < SHOW ? GOLD : INK);
      for (let k = 0; k < 16; k++) { const x = 12 + (k % 4) * 86, y = 100 + (k / 4 | 0) * 86; A.box(x, y, 78, 78, 12, t < SHOW && cells.includes(k) ? GOLD : got.has(k) ? OK : bad.has(k) ? BAD : PANEL); } },
    down(x, y, t) { if (t < SHOW) return; const cx = Math.floor((x - 12) / 86), cy = Math.floor((y - 100) / 86); if (cx < 0 || cx > 3 || cy < 0 || cy > 3) return; const k = cx + cy * 4; if (got.has(k) || bad.has(k)) return;
      if (cells.includes(k)) { got.add(k); A.buzz(15); if (got.size === 6) fin(t); } else { bad.add(k); A.buzz(80); if (bad.size >= 3) fin(t); } },
    end() { fin(10000); } }; } },
// 6
{ id: 'balloons', t: 'Balloon pop', r: 'Pop only the colour shown at the top. It keeps changing! Popping the wrong colour costs you one.', dur: 15000,
  // one colour to pop at a time, switching every 3 s on the same schedule for everyone; small, drifting, short-lived balloons
  make(A) { const R = A.rng, CS = [['#ff4d5e', 'Red'], ['#4fc3ff', 'Blue'], ['#9be15d', 'Green'], ['#ffcc33', 'Yellow'], ['#c98bff', 'Purple']], SW = 3000;
    const tg = []; for (let k = 0; k < 6; k++) { let c; do c = R() * CS.length | 0; while (k && c === tg[k - 1]); tg.push(c); }
    const target = t => tg[Math.min(tg.length - 1, Math.floor(t / SW))];
    const bs = []; for (let s = 300; s < 14600; s += 110 + R() * 130) { const want = target(s + 200); // about a third are the colour wanted when they show up
      const c = R() < 0.33 ? want : (want + 1 + (R() * (CS.length - 1) | 0)) % CS.length;
      bs.push({ t: s, x: 34 + R() * 292, y: 175 + R() * 290, vx: (R() - 0.5) * 0.03, vy: -0.02 - R() * 0.04, life: 750 + R() * 450, c, r: 17 + R() * 8, pop: -1, ok: false }); }
    let n = 0, bad = 0, fx = [];
    const size = (b, t) => { const a = (t - b.t) / b.life; return a < 0 || a > 1 ? 0 : b.r * (a < 0.12 ? a / 0.12 : a > 0.8 ? (1 - a) / 0.2 : 1); };
    const pos = (b, t) => [b.x + b.vx * (t - b.t) + Math.sin((t - b.t) / 260 + b.x) * 5, b.y + b.vy * (t - b.t)];
    return {
    frame(t) { const k = target(t), since = t - Math.floor(t / SW) * SW;
      for (const b of bs) { if (b.t > t) break; const [x, y] = pos(b, b.pop >= 0 ? b.pop : t);
        if (b.pop >= 0) { if (t - b.pop < 220) burst(A, x, y, (t - b.pop) / 220, b.ok ? CS[b.c][0] : BAD); continue; } const r = size(b, t); if (r > 0) balloon(A, x, y, r, CS[b.c][0]); }
      // the banner: which colour to pop now, flashing when it changes, with a bar running down to the next change
      const flash = since < 400 && t > SW / 2; A.box(60, 44, 240, 50, 25, flash ? '#ffffff' : '#2c2150'); A.dot(98, 69, 15, CS[k][0]);
      A.txt('Pop ' + CS[k][1] + '!', 190, 70, 22, flash ? '#2c2150' : CS[k][0], 'center', 1);
      if (t < 14000) A.box(80, 98, 200 * (1 - since / SW), 4, 2, CS[k][0]);
      A.txt(n + ' popped' + (bad ? '  ·  ' + bad + ' wrong' : ''), A.W / 2, 22, 16, INK, 'center', 1);
      fx = fx.filter(f => t - f.t < 600); for (const f of fx) { c2(f, t); } },
    down(x, y, t) { for (let i = bs.length - 1; i >= 0; i--) { const b = bs[i]; if (b.t > t || b.pop >= 0) continue; const r = size(b, t), [bx, by] = pos(b, t);
        if (r > 0 && dist(x, y, bx, by) < r + 6) { b.pop = t; if (b.c === target(t)) { b.ok = true; n++; A.buzz(15); } else { bad++; n = Math.max(0, n - 1); A.buzz(120); fx.push({ x: bx, y: by, t }); } return; } } },
    end() { A.done(n, n + ' popped' + (bad ? ', ' + bad + ' wrong' : '')); } };
    function c2(f, t) { const a = (t - f.t) / 600; A.c.globalAlpha = 1 - a; A.txt('−1', f.x, f.y - 20 - a * 25, 20, BAD, 'center', 1); A.c.globalAlpha = 1; } } },
// 7
{ id: 'maze', t: 'Steady hand', r: 'Put your finger on the green dot and drag it to the flag. Touch a wall or lift your finger and it\'s back to the start!', dur: 15000, lower: true,
  make(A) { const C = 4, R = 6, S = 75, X0 = 30, Y0 = 30, HW = 19, N = C * R, seen = new Set([0]), stack = [0], edges = [];
    while (stack.length) { const k = stack[stack.length - 1], x = k % C, y = k / C | 0, nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && a < C && b >= 0 && b < R && !seen.has(a + b * C));
      if (!nb.length) { stack.pop(); continue; } const [a, b] = nb[A.rng() * nb.length | 0], j = a + b * C; seen.add(j); edges.push([k, j]); stack.push(j); }
    const cen = k => [X0 + (k % C) * S + S / 2, Y0 + (k / C | 0) * S + S / 2], [sx, sy] = cen(0), [ex, ey] = cen(N - 1);
    const segD = (px, py, a, b) => { const [x1, y1] = cen(a), [x2, y2] = cen(b), dx = x2 - x1, dy = y2 - y1, u = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1); return dist(px, py, x1 + u * dx, y1 + u * dy); };
    const inside = (x, y) => edges.some(([a, b]) => segD(x, y, a, b) <= HW);
    let go = false, lx = 0, ly = 0, trail = [], bumps = 0, msg = '', msgT = -9999;
    const fail = (t, m) => { go = false; trail = []; bumps++; msg = m; msgT = t; A.buzz(90); };
    return {
    frame(t) { const c = A.c; c.lineCap = 'round'; c.strokeStyle = PANEL; c.lineWidth = HW * 2; for (const [a, b] of edges) { const [x1, y1] = cen(a), [x2, y2] = cen(b); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
      if (trail.length > 1) { c.strokeStyle = '#4fe0c6'; c.lineWidth = 6; c.beginPath(); c.moveTo(trail[0][0], trail[0][1]); for (const p of trail) c.lineTo(p[0], p[1]); c.stroke(); }
      A.dot(sx, sy, 14, OK); A.txt('🏁', ex, ey, 28, INK);
      if (t - msgT < 1200) { A.box(60, 228, 240, 44, 12, BAD); A.txt(msg, 180, 251, 18, INK, 'center', 1); } else if (!go) A.txt('Finger on the green dot', 180, 486, 15, MUTE, 'center', 1); },
    down(x, y, t) { if (dist(x, y, sx, sy) < HW + 8) { go = true; lx = x; ly = y; trail = [[x, y]]; } },
    move(x, y, t) { if (!go) return; const steps = Math.ceil(dist(x, y, lx, ly) / 4);
      for (let i = 1; i <= steps; i++) { const px = lx + (x - lx) * i / steps, py = ly + (y - ly) * i / steps; if (!inside(px, py)) return fail(t, 'Bump! Back to start'); }
      lx = x; ly = y; trail.push([x, y]); if (dist(x, y, ex, ey) < HW) A.done(Math.round(t), s2(t) + (bumps ? ' · ' + bumps + ' bump' + (bumps > 1 ? 's' : '') : '')); },
    up(x, y, t) { if (go) fail(t, 'Lifted! Back to start'); },
    end() { A.done(null, 'Didn\'t make it'); } }; } },
// 8
{ id: 'typing', t: 'Word pop', r: 'Type the words on the balloons to pop them. Tap the box at the top to type!', dur: 15000, typing: true,
  make(A) { const bag = WORDS.slice(); for (let k = bag.length - 1; k > 0; k--) { const j = A.rng() * (k + 1) | 0; [bag[k], bag[j]] = [bag[j], bag[k]]; }
    let next = 0, n = 0, pops = []; const live = [], slots = [[90, 110], [270, 120], [100, 210], [260, 220], [180, 300]];
    const add = i => { live[i] = { w: bag[next++ % bag.length], x: slots[i][0], y: slots[i][1] + 30, ph: A.rng() * 6, c: COL[(next + i) % 6] }; };
    slots.forEach((_, i) => add(i));
    A.input.onkeydown = e => { if (e.key === 'Enter') A.input.value = ''; };
    return {
    frame(t) { const v = A.input.value.trim().toLowerCase(), i = live.findIndex(b => b.w === v);
      if (i >= 0) { pops.push({ x: live[i].x, y: live[i].y, t, c: live[i].c }); n++; A.input.value = ''; A.buzz(15); add(i); }
      live.forEach((b, k) => { const x = b.x + Math.sin(t / 900 + b.ph) * 14, y = slots[k][1] + 40 + Math.sin(t / 700 + b.ph) * 8; b.y = y; const c = A.c; c.font = '800 20px Nunito,sans-serif'; const w = Math.max(70, c.measureText(b.w).width + 30);
        c.fillStyle = b.c; c.beginPath(); c.ellipse(x, y, w / 2, 30, 0, 0, Math.PI * 2); c.fill(); A.txt(b.w, x, y + 1, 20, '#1d1433', 'center', 1);
        if (v && b.w.startsWith(v)) { c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); } });
      pops = pops.filter(p => t - p.t < 250); pops.forEach(p => burst(A, p.x, p.y, (t - p.t) / 250, p.c));
      A.txt(n + ' popped', 180, 480, 22, INK); },
    end() { A.done(n, n + ' word' + (n === 1 ? '' : 's')); } }; } },
// 9
{ id: 'lander', t: 'Moon landing', r: 'Hold the screen to fire your thruster, let go to fall. Land on the pad gently, as fast as you can!', dur: 13000, lower: true, watch: true,
  // everyone flies at once: your lander in the middle, the others as see-through ghosts beside it (each phone shares its height and speed)
  make(A) { let y = 50, v = 0, thr = false, acc = 0, over = null, lastShare = -999; const G = 0.00011, TH = 0.00031, SAFE = 0.075, GROUND = 432;
    const stars = Array.from({ length: 30 }, () => [A.rng() * 360, A.rng() * 400, A.rng() * 1.5 + 0.5]);
    const others = A.players && A.players.length > 1, OFF = [-58, 58, 0]; // ghost spots beside (and, for a third, behind) yours
    const lander = (x, y, col, flame, alpha, name, state, t) => { const c = A.c; c.globalAlpha = alpha;
      if (state === 'crash') { A.dot(x, GROUND, 26, '#ff9a3c'); A.dot(x, GROUND, 14, GOLD); }
      else { if (flame) { c.fillStyle = '#ff9a3c'; c.beginPath(); c.moveTo(x - 9, y + 12); c.lineTo(x + 9, y + 12); c.lineTo(x, y + 30 + Math.random() * 14); c.fill(); }
        c.strokeStyle = '#c2b6e6'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 10, y + 6); c.lineTo(x - 18, y + 20); c.moveTo(x + 10, y + 6); c.lineTo(x + 18, y + 20); c.stroke();
        A.box(x - 16, y - 18, 32, 26, 9, '#e8e4ff'); A.dot(x, y - 6, 6, col); }
      if (name) A.txt(name + (state === 'land' ? ' ✓' : state === 'crash' ? ' ✗' : ''), x, Math.max(14, (state === 'crash' ? GROUND : y) - 26), 12, col, 'center', 1); c.globalAlpha = 1; };
    return {
    frame(t, dt) { if (!over) { acc += dt; while (acc >= 4) { acc -= 4; v += (G - (thr ? TH : 0)) * 4; y += v * 4; if (y < 20) { y = 20; v = Math.max(0, v); } if (y >= GROUND) break; } }
      if (!over && y >= GROUND) { y = GROUND; if (v <= SAFE) { over = 'land'; A.done(Math.round(t), 'Landed in ' + s2(t)); } else { over = 'crash'; A.done(null, 'Crashed!'); } lastShare = -999; }
      if (others && t - lastShare > 60) { lastShare = t; A.share({ y: Math.round(y), f: thr && !over ? 1 : 0, st: over || '' }); }
      for (const s of stars) A.dot(s[0], s[1], s[2], '#ffffff88');
      A.box(0, GROUND + 18, 360, 60, 0, '#5a4b8a'); A.box(100, GROUND + 14, 160, 8, 3, GOLD);
      if (others) { let k = 0; for (const o of A.others()) { const off = OFF[k++ % 3], sh = o.s; if (!sh || sh.y == null) continue;
        lander(180 + off, sh.y, o.col || '#ff6b8b', sh.f, off === 0 ? 0.25 : 0.38, o.n, sh.st, t); } }
      lander(180, y, '#4fc3ff', thr && !over, 1, others ? 'You' : '', over, t);
      // speed gauge
      const sp = v / SAFE; A.box(326, 60, 18, 300, 9, PANEL); A.box(326, 360 - 300 * clamp(sp / 3, 0, 1), 18, 300 * clamp(sp / 3, 0, 1), 9, sp <= 1 ? OK : BAD); A.c.fillStyle = INK; A.c.fillRect(322, 260, 26, 2); A.txt('speed', 335, 376, 13, MUTE, 'center', 1);
      A.txt(s1(t), 60, 26, 22, INK); },
    down() { thr = true; }, up() { thr = false; },
    end() { if (!over) A.done(null, 'Still flying'); } }; } },
// 10
{ id: 'frenzy', t: 'Tap frenzy', r: 'Tap the button as many times as you can in 5 seconds!', dur: 5000,
  make(A) { let n = 0, hit = -999; return {
    frame(t) { const k = t - hit < 80 ? 0.92 : 1; A.dot(180, 260, 120 * k, '#b83a5a'); A.dot(180, 250, 120 * k, '#ff6b8b'); A.txt(String(n), 180, 250, 80, INK); A.txt('TAP!', 180, 450, 28, MUTE); },
    down(x, y, t) { n++; hit = t; },
    end() { A.done(n, n + ' taps'); } }; } },
// 11
{ id: 'clash', t: 'Colour clash', r: 'Tap the colour of the INK, not the word. Wrong taps cost a point!', dur: 9000,
  make(A) { const NAMES = ['RED', 'BLUE', 'GREEN', 'YELLOW'], INKS = ['#ff5d6c', '#4fc3ff', '#4cd07d', '#ffcc33'];
    const nxt = () => { const w = A.rng() * 4 | 0; let i = A.rng() * 3 | 0; if (i >= w) i++; return { w, i }; };
    let cur = nxt(), n = 0, freeze = 0, flash = 0, good = true; return {
    frame(t) { score(A, net(n)); if (t - flash < 200) A.box(0, 60, 360, 200, 0, good ? '#4cd07d33' : '#ff5d6c44'); A.txt(NAMES[cur.w], 180, 160, 64, INKS[cur.i]);
      INKS.forEach((c, k) => A.box(20 + (k % 2) * 165, 270 + (k / 2 | 0) * 110, 155, 100, 16, t < freeze ? '#55507088' : c)); },
    down(x, y, t) { if (t < freeze || y < 270) return; const k = (x < 180 ? 0 : 1) + (y < 375 ? 0 : 2); flash = t; good = k === cur.i; if (good) { n++; A.buzz(10); } else { n--; freeze = t + 400; A.buzz(80); } cur = nxt(); },
    end() { A.done(n, net(n)); } }; } },
// 12
{ id: 'oddone', t: 'Odd one out', r: 'One dot is a slightly different colour. Tap it! It gets harder each time.', dur: 10000,
  make(A) { let lvl = 0, n = 0, freeze = 0, board;
    const make = () => { const g = 3 + Math.min(3, lvl >> 1), h = A.rng() * 360 | 0, d = Math.max(5, 26 - lvl * 2.5); board = { g, odd: A.rng() * g * g | 0, a: `hsl(${h},70%,60%)`, b: `hsl(${h},70%,${60 + d}%)` }; };
    make(); const geo = () => { const cell = 320 / board.g; return { cell, x0: 20, y0: 90 }; }; return {
    frame(t) { score(A, n + ' found'); const { cell, x0, y0 } = geo(); for (let k = 0; k < board.g * board.g; k++) A.dot(x0 + (k % board.g + 0.5) * cell, y0 + ((k / board.g | 0) + 0.5) * cell, cell * 0.42, t < freeze ? '#55507088' : k === board.odd ? board.b : board.a); },
    down(x, y, t) { if (t < freeze) return; const { cell, x0, y0 } = geo(), cx = Math.floor((x - x0) / cell), cy = Math.floor((y - y0) / cell); if (cx < 0 || cy < 0 || cx >= board.g || cy >= board.g) return;
      if (cx + cy * board.g === board.odd) { n++; lvl++; A.buzz(15); make(); } else { freeze = t + 600; A.buzz(80); } },
    end() { A.done(n, n + ' found'); } }; } },
// 13
{ id: 'math', t: 'Speed sums', r: 'Pick the right answer, quick as you can. Wrong answers cost a point!', dur: 10000,
  make(A) { const nxt = () => { const op = A.rng() * 3 | 0; let a, b, ans; if (op === 2) { a = 2 + (A.rng() * 8 | 0); b = 2 + (A.rng() * 8 | 0); ans = a * b; } else { a = 5 + (A.rng() * 40 | 0); b = 2 + (A.rng() * 30 | 0); if (op === 1 && b > a) [a, b] = [b, a]; ans = op ? a - b : a + b; }
      const opts = [ans]; while (opts.length < 3) { const o = ans + (A.rng() < 0.5 ? -1 : 1) * (1 + (A.rng() * (op === 2 ? 8 : 10) | 0)); if (o >= 0 && !opts.includes(o)) opts.push(o); } for (let k = 2; k > 0; k--) { const j = A.rng() * (k + 1) | 0; [opts[k], opts[j]] = [opts[j], opts[k]]; }
      return { q: a + [' + ', ' − ', ' × '][op] + b, ans, opts }; };
    let cur = nxt(), n = 0, freeze = 0; return {
    frame(t) { score(A, net(n)); A.txt(cur.q, 180, 150, 60, INK); cur.opts.forEach((o, k) => { A.box(30, 240 + k * 82, 300, 70, 16, t < freeze ? '#55507088' : PANEL); A.txt(String(o), 180, 276 + k * 82, 36, INK); }); },
    down(x, y, t) { if (t < freeze) return; const k = Math.floor((y - 240) / 82); if (k < 0 || k > 2 || x < 30 || x > 330) return; if (cur.opts[k] === cur.ans) { n++; A.buzz(10); } else { n--; freeze = t + 400; A.buzz(80); } cur = nxt(); },
    end() { A.done(n, net(n)); } }; } },
// 14
{ id: 'stack', t: 'Tall tower', r: 'Tap to drop the sliding block. Only the overlap stays, so line them up. Build it high!', dur: 15000,
  make(A) { const BH = 26, blocks = [{ x: 80, w: 200 }]; let mv = { x: 0, w: 200, t0: 0 }, over = false, cut = null;
    const pos = t => { const sp = 0.16 + blocks.length * 0.012, span = 360 - mv.w, d = ((t - mv.t0) * sp) % (span * 2); return d < span ? d : span * 2 - d; };
    return {
    frame(t) { const top = blocks.length, cam = Math.max(0, top - 10) * BH, yOf = i => 470 - (i + 1) * BH + cam;
      blocks.forEach((b, i) => { if (yOf(i) < 540) A.box(b.x, yOf(i), b.w, BH - 2, 4, COL[i % 6]); });
      if (cut && t - cut.t < 500) { A.c.globalAlpha = 1 - (t - cut.t) / 500; A.box(cut.x, yOf(cut.i) + (t - cut.t) * 0.3, cut.w, BH - 2, 4, COL[cut.i % 6]); A.c.globalAlpha = 1; }
      if (!over) A.box(pos(t), yOf(top), mv.w, BH - 2, 4, COL[top % 6]);
      score(A, (top - 1) + ' high'); },
    down(x, y, t) { if (over) return; const p = blocks[blocks.length - 1], nx = pos(t), l = Math.max(nx, p.x), r = Math.min(nx + mv.w, p.x + p.w);
      if (r - l <= 2) { over = true; cut = { x: nx, w: mv.w, i: blocks.length, t }; A.buzz(80); A.done(blocks.length - 1, (blocks.length - 1) + ' high'); return; }
      cut = nx < l ? { x: nx, w: l - nx, i: blocks.length, t } : nx + mv.w > r ? { x: r, w: nx + mv.w - r, i: blocks.length, t } : null;
      blocks.push({ x: l, w: r - l }); mv = { x: 0, w: r - l, t0: t }; A.buzz(15); },
    end() { A.done(blocks.length - 1, (blocks.length - 1) + ' high'); } }; } },
// 15
{ id: 'hold', t: 'Hold for 3', r: 'Hold your finger down for exactly 3 seconds, then let go. No clock to help you!', dur: 9000, lower: true,
  make(A) { let st = -1; return {
    frame(t) { if (st < 0) { A.dot(180, 250, 90, PANEL); A.txt('Hold', 180, 250, 40, INK); return; } const a = (t - st) / 470; A.dot(180, 250, 90 + Math.sin(a * 2.3) * 8, '#ff6b8b'); A.txt('Holding…', 180, 250, 30, INK); },
    down(x, y, t) { if (st < 0) st = t; },
    up(x, y, t) { if (st >= 0) { const d = t - st; A.done(Math.abs(d - 3000), s2(d)); } },
    end() { if (st >= 0) { const d = 9000 - st; A.done(Math.abs(d - 3000), s2(d)); } else A.done(null, 'Never held'); } }; } },
// 16
{ id: 'circle', t: 'Perfect circle', r: 'Draw the roundest circle you can, in one go!', dur: 8000,
  make(A) { let pts = [], drawing = false, msg = ''; return {
    frame(t) { const c = A.c; if (pts.length > 1) { c.strokeStyle = '#4fe0c6'; c.lineWidth = 6; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const p of pts) c.lineTo(p[0], p[1]); c.stroke(); }
      if (!drawing) A.txt(msg || 'Draw!', 180, 470, 20, msg ? BAD : MUTE, 'center', 1); },
    down(x, y) { pts = [[x, y]]; drawing = true; msg = ''; }, move(x, y) { if (drawing) pts.push([x, y]); },
    up() { if (!drawing) return; drawing = false; if (pts.length < 15) { msg = 'Too short, try again'; pts = []; return; }
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length, rs = pts.map(p => dist(p[0], p[1], cx, cy)), m = rs.reduce((a, b) => a + b, 0) / rs.length;
      if (m < 35) { msg = 'Bigger! Try again'; pts = []; return; }
      let turn = 0; for (let i = 1; i < pts.length; i++) { let d = Math.atan2(pts[i][1] - cy, pts[i][0] - cx) - Math.atan2(pts[i - 1][1] - cy, pts[i - 1][0] - cx); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turn += d; }
      const sd = Math.sqrt(rs.reduce((a, r) => a + (r - m) ** 2, 0) / rs.length), cover = clamp(Math.abs(turn) / (2 * Math.PI), 0, 1), gap = dist(pts[0][0], pts[0][1], pts[pts.length - 1][0], pts[pts.length - 1][1]) / m;
      const sc = Math.max(0, 100 * (1 - sd / m * 2.2) * cover - Math.max(0, gap - 0.25) * 20);
      A.c.strokeStyle = '#ffffff55'; A.c.lineWidth = 2; A.c.beginPath(); A.c.arc(cx, cy, m, 0, Math.PI * 2); A.c.stroke();
      A.done(Math.round(sc * 10) / 10, sc.toFixed(1) + '% round'); },
    end() { A.done(null, 'No circle'); } }; } },
// 17
{ id: 'order', t: '1 to 12', r: 'Tap the numbers in order from 1 to 12, as fast as you can!', dur: 15000, lower: true,
  make(A) { const pts = scatter(A.rng, 12, 40, 40, 320, 460, 66); let next = 1, bad = -1, badT = -999; return {
    frame(t) { pts.forEach((p, i) => { const k = i + 1; A.dot(p[0], p[1], 28, k < next ? '#3a2d6855' : i === bad && t - badT < 250 ? BAD : COL[i % 6]); if (k >= next) A.txt(String(k), p[0], p[1] + 1, 26, '#1d1433'); }); },
    down(x, y, t) { const i = pts.findIndex(p => dist(x, y, p[0], p[1]) < 32); if (i < 0) return; if (i + 1 === next) { next++; A.buzz(10); if (next > 12) A.done(Math.round(t), s2(t)); } else if (i + 1 > next) { bad = i; badT = t; A.buzz(60); } },
    end() { A.done(null, 'Got to ' + (next - 1)); } }; } },
// 18
{ id: 'catch', t: 'Star catcher', r: 'Slide your basket to catch the stars. Dodge the bombs: they cost 3!', dur: 10000,
  make(A) { const items = []; for (let s = 200; s < 9300; s += 190 + A.rng() * 260) items.push({ t: s, x: 25 + A.rng() * 310, bomb: A.rng() < 0.25, v: 0.22 + A.rng() * 0.1 + s / 40000, got: false });
    let bx = 180, n = 0, fx = []; const BY = 450; return {
    frame(t) { for (const it of items) { if (it.t > t) break; if (it.got) continue; const y = -20 + (t - it.t) * it.v; if (y > 520) continue;
        if (y > BY - 14 && y < BY + 10 && Math.abs(it.x - bx) < 42) { it.got = true; n += it.bomb ? -3 : 1; fx.push({ x: it.x, t, bomb: it.bomb }); A.buzz(it.bomb ? 80 : 10); continue; }
        if (it.bomb) { A.dot(it.x, y, 14, '#2b2340'); A.dot(it.x, y, 11, '#55507a'); A.txt('💣', it.x, y + 1, 20, INK); } else A.txt('★', it.x, y, 34, GOLD); }
      fx = fx.filter(f => t - f.t < 300); fx.forEach(f => burst(A, f.x, BY, (t - f.t) / 300, f.bomb ? BAD : GOLD));
      A.box(bx - 40, BY, 80, 26, 8, '#c98a4a'); A.box(bx - 44, BY - 4, 88, 8, 4, '#e0a868'); score(A, String(n)); },
    down(x) { bx = clamp(x, 40, 320); }, move(x) { bx = clamp(x, 40, 320); },
    end() { A.done(n, n + ' point' + (n === 1 ? '' : 's')); } }; } },
// 19
{ id: 'bullseye', t: 'Bullseye', r: 'The target won\'t sit still. Five shots: tap as close to the middle as you can!', dur: 10000,
  make(A) { const ph = A.rng() * 6; let shots = [], total = 0; const at = t => [180 + Math.sin(t * 0.0021 + ph) * 115, 250 + Math.sin(t * 0.0014 + ph * 2) * 170];
    return {
    frame(t) { const [x, y] = at(t); ['#ff5d6c', INK, '#ff5d6c', INK, '#ff5d6c'].forEach((c, k) => A.dot(x, y, 50 - k * 10, c));
      for (const s of shots) A.dot(s[0], s[1], 4, '#1d1433'); A.txt(total + ' pts · ' + (5 - shots.length) + ' left', 180, 26, 22, INK); },
    down(px, py, t) { const [x, y] = at(t), d = dist(px, py, x, y), p = d < 10 ? 10 : d < 20 ? 8 : d < 30 ? 6 : d < 40 ? 4 : d < 50 ? 2 : 0; total += p; shots.push([px, py]); A.buzz(p ? 15 : 60);
      if (shots.length >= 5) A.done(total, total + ' points'); },
    end() { A.done(total, total + ' points'); } }; } },
// 20
{ id: 'pump', t: 'Pump it up', r: 'Hold to blow up the balloon, let go to keep it. Biggest wins, but too big and it pops!', dur: 10000,
  make(A) { const popAt = 55 + A.rng() * 40; let size = 0, holding = false, last = 0, popped = false; return {
    frame(t) { if (holding) { size += (t - last) * (0.012 + size * 0.0003); last = t; if (size >= popAt) { popped = true; holding = false; burst(A, 180, 250, 0.6, BAD); A.buzz(150); A.done(null, 'Popped!'); return; } }
      balloon(A, 180, 260, 30 + size * 1.5, '#ff6b8b'); A.txt(Math.floor(size) + '%', 180, 30, 30, INK); if (!size) A.txt('Hold to pump', 180, 470, 18, MUTE, 'center', 1); },
    down(x, y, t) { if (!popped && !A.banked) { holding = true; last = t; } },
    up() { if (holding && size > 0) { holding = false; A.banked = true; A.done(Math.floor(size), Math.floor(size) + '% big'); } },
    end() { if (size > 0 && !popped) A.done(Math.floor(size), Math.floor(size) + '% big'); else A.done(null, 'Never pumped'); } }; } },
// 21
{ id: 'swipe', t: 'Swipe it', r: 'Swipe the way the arrow points. Red arrows: swipe the OPPOSITE way!', dur: 9000,
  make(A) { const nxt = () => ({ d: A.rng() * 4 | 0, red: A.rng() < 0.35 }); let cur = nxt(), n = 0, sx = 0, sy = 0, on = false, freeze = 0, flash = -999, good = true; return {
    frame(t) { score(A, net(n)); if (t - flash < 200) A.box(0, 60, 360, 440, 0, good ? '#4cd07d22' : '#ff5d6c33');
      const c = A.c; c.save(); c.translate(180, 270); c.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][cur.d]); c.fillStyle = t < freeze ? '#55507088' : cur.red ? BAD : '#4fc3ff';
      c.beginPath(); c.moveTo(90, 0); c.lineTo(10, -70); c.lineTo(10, -30); c.lineTo(-90, -30); c.lineTo(-90, 30); c.lineTo(10, 30); c.lineTo(10, 70); c.fill(); c.restore(); },
    down(x, y) { sx = x; sy = y; on = true; },
    up(x, y, t) { if (!on) return; on = false; if (t < freeze) return; const dx = x - sx, dy = y - sy; if (Math.hypot(dx, dy) < 35) return;
      const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3), want = cur.red ? (cur.d + 2) % 4 : cur.d; flash = t; good = d === want;
      if (good) { n++; A.buzz(10); } else { n--; freeze = t + 400; A.buzz(80); } cur = nxt(); },
    end() { A.done(n, net(n)); } }; } },
// 22
{ id: 'bugs', t: 'Bug squash', r: 'Squash the bugs before they scuttle away. Spare the ladybugs: squashing one costs 2!', dur: 9000,
  make(A) { const bugs = []; for (let s = 150; s < 8400; s += 220 + A.rng() * 260) { const left = A.rng() < 0.5; bugs.push({ t: s, x0: left ? -20 : 380, y0: 70 + A.rng() * 380, vx: (left ? 1 : -1) * (0.09 + A.rng() * 0.08 + s / 60000), vy: (A.rng() - 0.5) * 0.06, w: A.rng() * 6, lady: A.rng() < 0.22, dead: -1, dx: 0, dy: 0 }); }
    let n = 0; const at = (b, t) => { const a = t - b.t; return [b.x0 + b.vx * a, b.y0 + b.vy * a + Math.sin(a / 120 + b.w) * 6]; };
    const drawBug = (b, x, y, t) => { const c = A.c, ang = Math.atan2(b.vy, b.vx); c.save(); c.translate(x, y); c.rotate(ang);
      if (b.dead >= 0) { c.globalAlpha = Math.max(0, 1 - (t - b.dead) / 600); A.dot(0, 0, 18, b.lady ? '#ff5d6c55' : '#6b8a3a88'); c.restore(); return; }
      c.strokeStyle = '#1d1433'; c.lineWidth = 2; const k = Math.sin(t / 40) * 3; for (const s of [-1, 1]) for (const o of [-6, 0, 6]) { c.beginPath(); c.moveTo(o, 0); c.lineTo(o + (o === 0 ? k : -k), s * 15); c.stroke(); }
      if (b.lady) { A.dot(0, 0, 13, '#ff4b5c'); A.dot(10, 0, 6, '#1d1433'); A.dot(-4, -5, 2.5, '#1d1433'); A.dot(-4, 5, 2.5, '#1d1433'); A.dot(2, 0, 2.5, '#1d1433'); }
      else { c.fillStyle = '#7a5a2a'; c.beginPath(); c.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2); c.fill(); A.dot(13, 0, 6, '#4a3418'); }
      c.restore(); };
    return {
    frame(t) { for (const b of bugs) { if (b.t > t) break; const [x, y] = b.dead >= 0 ? [b.dx, b.dy] : at(b, t); if (x < -40 || x > 400) continue; drawBug(b, x, y, t); } score(A, String(n)); },
    down(px, py, t) { for (let i = bugs.length - 1; i >= 0; i--) { const b = bugs[i]; if (b.t > t || b.dead >= 0) continue; const [x, y] = at(b, t); if (dist(px, py, x, y) < 26) { b.dead = t; b.dx = x; b.dy = y; n += b.lady ? -2 : 1; A.buzz(b.lady ? 80 : 15); return; } } },
    end() { A.done(n, n + ' squashed'); } }; } },
// 23
{ id: 'beat', t: 'Beat keeper', r: 'Watch the beat pulse 4 times, then keep tapping it 8 more times on your own!', dur: 10000, lower: true,
  make(A) { const P = 450 + (A.rng() * 250 | 0), T0 = 600, beats = Array.from({ length: 13 }, (_, k) => T0 + k * P); const taps = []; let lastTap = -999;
    const fin = () => { const errs = taps.map(t => Math.min(...beats.slice(4).map(b => Math.abs(t - b)))); while (errs.length < 8) errs.push(300); const avg = errs.reduce((a, b) => a + b, 0) / 8; A.done(Math.round(avg), Math.round(avg) + ' ms off beat'); };
    return {
    frame(t) { const demo = t < beats[4] - P / 2, since = demo ? Math.min(...beats.slice(0, 4).map(b => t >= b ? t - b : 1e9)) : t - lastTap, k = since < 140 ? 1 - since / 140 : 0;
      A.dot(180, 250, 80 + k * 25, demo ? (k ? '#ffcc33' : PANEL) : (k ? '#4fe0c6' : PANEL));
      A.txt(demo ? 'Listen…' : 'Your turn!', 180, 250, 28, INK); A.txt(demo ? 'Watch the beat' : (8 - taps.length) + ' taps to go', 180, 400, 20, MUTE, 'center', 1);
      for (let i = 0; i < 8; i++) A.dot(110 + i * 20, 440, 6, i < taps.length ? '#4fe0c6' : PANEL); },
    down(x, y, t) { if (t < beats[4] - P / 2) return; taps.push(t); lastTap = t; A.buzz(15); if (taps.length >= 8) fin(); },
    end() { if (taps.length >= 3) fin(); else A.done(null, 'Lost the beat'); } }; } },
// 24
{ id: 'cups', t: 'Cup shuffle', r: 'Watch the ball, follow its cup through the shuffle, then tap it. Three goes, each faster!', dur: 16000,
  make(A) { const X = [70, 180, 290], GO = [[4, 380], [6, 290], [8, 220]]; let go = 0, ok = 0, decide = 0, ph = 'show', t0 = 0, slot = [0, 1, 2], ball = 0, swaps = [], pick = -1;
    const start = t => { ph = 'show'; t0 = t; slot = [0, 1, 2]; ball = A.rng() * 3 | 0; swaps = []; for (let i = 0; i < GO[go][0]; i++) { const a = A.rng() * 3 | 0; let b = A.rng() * 2 | 0; if (b >= a) b++; swaps.push([a, b]); } pick = -1; };
    const fin = () => A.done(ok * 100000 + Math.max(0, 99999 - Math.round(decide)), ok + '/3 right' + (ok ? ' · ' + s1(decide) : ''));
    const cup = (x, y, lift) => { const c = A.c; c.fillStyle = '#e04f6f'; c.beginPath(); c.moveTo(x - 38, y + 40 - lift); c.lineTo(x - 26, y - 30 - lift); c.lineTo(x + 26, y - 30 - lift); c.lineTo(x + 38, y + 40 - lift); c.fill(); A.box(x - 42, y + 34 - lift, 84, 10, 4, '#b83a5a'); };
    let started = false; return {
    frame(t) { if (!started) { started = true; start(t); } const a = t - t0, [n, d] = GO[go];
      if (ph === 'show' && a > 1100) { ph = 'shuffle'; t0 = t; }
      if (ph === 'shuffle' && a >= n * d) { for (const [p, q] of swaps) [slot[p], slot[q]] = [slot[q], slot[p]]; ph = 'pick'; t0 = t; }
      if (ph === 'reveal' && a > 900) { go++; if (go >= 3) return fin(); start(t); }
      // where each cup is drawn: slot positions, mid-swap cups on an arc
      const pos = [0, 1, 2].map(cIdx => [X[slot.indexOf(cIdx)], 260]);
      if (ph === 'shuffle') { const sl = [0, 1, 2]; const k = Math.min(n - 1, Math.floor(a / d)); for (let i = 0; i < k; i++) { const [p, q] = swaps[i]; [sl[p], sl[q]] = [sl[q], sl[p]]; }
        const f = (a - k * d) / d, e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2, [p, q] = swaps[k];
        for (let cIdx = 0; cIdx < 3; cIdx++) { const s = sl.indexOf(cIdx); pos[cIdx] = [X[s], 260]; if (s === p || s === q) { const to = s === p ? q : p; pos[cIdx] = [X[s] + (X[to] - X[s]) * e, 260 + (s === p ? -1 : 1) * Math.sin(e * Math.PI) * 40]; } } }
      const lift = cIdx => ph === 'show' ? Math.min(1, a / 300) * (a < 800 ? 50 : 50 * Math.max(0, 1 - (a - 800) / 300)) : ph === 'reveal' && (cIdx === ball || cIdx === pick) ? 50 : 0;
      const bc = pos[ball]; if (ph === 'show' || ph === 'reveal') A.dot(bc[0], bc[1] + 28, 16, GOLD);
      for (let cIdx = 0; cIdx < 3; cIdx++) cup(pos[cIdx][0], pos[cIdx][1], lift(cIdx));
      A.txt(ph === 'pick' ? 'Where\'s the ball?' : ph === 'reveal' ? (pick === ball ? 'Got it!' : 'Nope!') : 'Watch the ball…', 180, 120, 26, ph === 'reveal' ? (pick === ball ? OK : BAD) : INK);
      A.txt('Go ' + (go + 1) + ' of 3 · ' + ok + ' right', 180, 440, 18, MUTE, 'center', 1); },
    down(x, y, t) { if (ph !== 'pick' || y < 180 || y > 340) return; const s = x < 125 ? 0 : x < 235 ? 1 : 2; pick = slot[s]; decide += t - t0; if (pick === ball) { ok++; A.buzz(15); } else A.buzz(80); ph = 'reveal'; t0 = t; },
    end() { fin(); } }; } },
// 25
{ id: 'balance', t: 'Balancing act', r: 'Slide your finger left and right to keep the pole standing up. Last the longest!', dur: 12000,
  make(A) { // pole physics tuned so a quick player can last ~9s, a perfect one all 12
    const L = 160, g = 0.0002, k = 0.0008, cd = 0.057, Y = 420; let th = (A.rng() < 0.5 ? -1 : 1) * (0.05 + A.rng() * 0.05), w = 0, x = 180, v = 0, target = 180, acc = 0;
    const gust = Array.from({ length: 8 }, () => [A.rng() * 12000, (A.rng() - 0.5) * 0.0000025]);
    return {
    frame(t, dt) { acc += dt; let fell = false; while (acc >= 4) { acc -= 4; const tt = t - acc; const ax = (target - x) * k - v * cd; v += ax * 4; x = clamp(x + v * 4, 30, 330);
        const push = gust.reduce((s, [gt, p]) => s + (tt > gt && tt < gt + 300 ? p : 0), 0); w += ((g * Math.sin(th) - ax * Math.cos(th)) / L + push) * 4; th += w * 4; if (Math.abs(th) > 1.1) { fell = true; break; } }
      const c = A.c, tx = x + Math.sin(th) * L * 1.4, ty = Y - Math.cos(th) * L * 1.4; A.box(0, Y + 18, 360, 60, 0, '#3a2d68');
      c.strokeStyle = Math.abs(th) > 0.6 ? BAD : '#ffcc33'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, Y); c.lineTo(tx, ty); c.stroke(); A.dot(tx, ty, 14, '#ff6b8b');
      A.box(x - 34, Y - 4, 68, 22, 8, '#4fc3ff'); A.dot(x - 20, Y + 20, 7, '#1d1433'); A.dot(x + 20, Y + 20, 7, '#1d1433'); A.txt(s1(t), 180, 26, 24, INK);
      if (fell) A.done(Math.round(t), 'Kept it up ' + s1(t)); },
    down(px) { target = px; }, move(px) { target = px; },
    end() { A.done(12000, 'Kept it up the whole time!'); } }; } },
// 26
{ id: 'paint', t: 'Paint blitz', r: 'Drag your finger to cover as much of the canvas in paint as you can. Six seconds, go!', dur: 6000,
  make(A) { const CS = 15, GC = 24, GR = 33, cells = new Uint8Array(GC * GR), col = COL[A.rng() * 6 | 0]; let n = 0, lx = -1, ly = -1; const strokes = [];
    const paint = (x, y) => { const r = 26; for (let gx = Math.max(0, Math.floor((x - r) / CS)); gx <= Math.min(GC - 1, Math.floor((x + r) / CS)); gx++) for (let gy = Math.max(0, Math.floor((y - r) / CS)); gy <= Math.min(GR - 1, Math.floor((y + r) / CS)); gy++) { const i = gx + gy * GC; if (!cells[i] && dist(x, y, gx * CS + CS / 2, gy * CS + CS / 2) < r) { cells[i] = 1; n++; } } };
    const pct = () => Math.round(n / (GC * GR) * 1000) / 10;
    return {
    frame(t) { const c = A.c; c.fillStyle = col; for (let i = 0; i < cells.length; i++) if (cells[i]) c.fillRect((i % GC) * CS, (i / GC | 0) * CS, CS + 0.5, CS + 0.5);
      A.box(120, 8, 120, 36, 18, '#1d1433aa'); A.txt(pct() + '%', 180, 27, 24, INK); },
    down(x, y) { lx = x; ly = y; paint(x, y); },
    move(x, y) { if (lx < 0) return; const st = Math.ceil(dist(x, y, lx, ly) / 8); for (let i = 1; i <= st; i++) paint(lx + (x - lx) * i / st, ly + (y - ly) * i / st); lx = x; ly = y; },
    up() { lx = -1; },
    end() { A.done(pct(), pct() + '% painted'); } }; } },
// 27
{ id: 'mirror', t: 'Mirror match', r: 'Which one is the picture flipped left to right, like in a mirror? Wrong taps cost a point!', dur: 12000,
  make(A) {
    // a picture is a 4 x 4 grid: 0 empty, 1-2 two colours
    const PC = ['', '#4fc3ff', '#ff8a5c'], key = p => p.join('');
    const flip = p => p.map((_, i) => p[(i / 4 | 0) * 4 + 3 - i % 4]), rot = p => p.map((_, i) => p[15 - i]);
    const nxt = () => {
      for (;;) {
        const p = Array(16).fill(0); let x = A.rng() * 4 | 0, y = A.rng() * 4 | 0;
        for (let n = 0; n < 7;) { if (!p[x + y * 4]) { p[x + y * 4] = A.rng() < 0.35 ? 2 : 1; n++; } const d = A.rng() * 4 | 0; x = clamp(x + [1, -1, 0, 0][d], 0, 3); y = clamp(y + [0, 0, 1, -1][d], 0, 3); }
        const m = flip(p);
        // a near miss: the mirror with one square moved to an empty spot
        const near = m.slice(), on = near.map((v, i) => v ? i : -1).filter(i => i >= 0), off = near.map((v, i) => v ? -1 : i).filter(i => i >= 0), a = on[A.rng() * on.length | 0], b = off[A.rng() * off.length | 0];
        near[b] = near[a]; near[a] = 0;
        const fakes = [rot(p), p, near].filter((f, i, all) => key(f) !== key(m) && all.findIndex(g => key(g) === key(f)) === i);
        if (key(m) === key(p) || fakes.length < 2) continue; // too symmetric: try again
        if (A.rng() < 0.5) fakes.reverse();
        const opts = [m, fakes[0], fakes[1]]; for (let k = 2; k > 0; k--) { const j = A.rng() * (k + 1) | 0; [opts[k], opts[j]] = [opts[j], opts[k]]; }
        return { p, ans: opts.indexOf(m), opts };
      }
    };
    const pic = (p, x, y, cs) => { A.box(x - 6, y - 6, cs * 4 + 12, cs * 4 + 12, 10, '#fffaf0'); p.forEach((v, i) => { if (v) A.box(x + (i % 4) * cs + 1, y + (i / 4 | 0) * cs + 1, cs - 2, cs - 2, 3, PC[v]); }); };
    let cur = nxt(), n = 0, freeze = 0, flash = -999, good = true;
    const OX = [16, 134, 252], OY = 290, OC = 23;
    return {
    frame(t) { score(A, net(n)); pic(cur.p, 120, 70, 30);
      A.c.setLineDash([6, 6]); A.c.strokeStyle = MUTE; A.c.lineWidth = 2; A.c.beginPath(); A.c.moveTo(270, 60); A.c.lineTo(270, 200); A.c.stroke(); A.c.setLineDash([]);
      A.txt('🪞', 300, 130, 30, INK); A.txt('Which is the mirror image?', 180, 240, 20, INK, 'center', 1);
      cur.opts.forEach((o, k) => { if (t < freeze) A.c.globalAlpha = 0.35; pic(o, OX[k] + 4, OY, OC); A.c.globalAlpha = 1; });
      if (t - flash < 250) A.txt(good ? 'Yes!' : 'Nope!', 180, 440, 30, good ? OK : BAD); },
    down(x, y, t) { if (t < freeze || y < OY - 12 || y > OY + OC * 4 + 12) return; const k = OX.findIndex(ox => x >= ox - 6 && x <= ox + OC * 4 + 14); if (k < 0) return;
      flash = t; good = k === cur.ans; if (good) { n++; A.buzz(15); } else { n--; freeze = t + 500; A.buzz(80); } cur = nxt(); },
    end() { A.done(n, net(n)); } }; } },
// 28
{ id: 'copycat', t: 'Copycat', r: 'Watch the pads light up, then tap the same pattern. It grows each time. Last one to slip up wins!', dur: 45000,
  make(A) {
    const PADS = [['#ff5d6c', '#7a2232'], ['#4fc3ff', '#1f4f72'], ['#4cd07d', '#1f5a38'], ['#ffcc33', '#7a6110']], X0 = 24, Y0 = 110, S = 150, G = 12, MAX = 20, IDLE = 4000;
    const seq = Array.from({ length: MAX }, () => A.rng() * 4 | 0);
    let len = 3, best = 0, ph = 'wait', t0 = 0, idx = 0, inputMs = 0, lastIn = 0, lit = -1, litT = -999, started = false;
    const on = () => Math.max(200, 430 - len * 20), gap = 130;
    const fin = why => A.done(best * 100000 + Math.max(0, 99999 - Math.round(inputMs)), (best ? 'Repeated ' + best + ' in a row' : 'Missed the first one') + (why ? ' · ' + why : ''));
    const padAt = (x, y) => { for (let k = 0; k < 4; k++) { const px = X0 + (k % 2) * (S + G), py = Y0 + (k >> 1) * (S + G); if (x >= px && x < px + S && y >= py && y < py + S) return k; } return -1; };
    return {
    frame(t) {
      if (!started) { started = true; ph = 'show'; t0 = t + 400; }
      let show = -1;
      if (ph === 'show') { const a = t - t0, step = on() + gap, i = Math.floor(a / step); if (a >= 0 && i < len && a - i * step < on()) show = seq[i]; if (a >= len * step) { ph = 'input'; idx = 0; t0 = t; lastIn = t; } }
      if (ph === 'good' && t - t0 > 600) { len++; ph = 'show'; t0 = t + 200; }
      if (ph === 'input' && t - lastIn > IDLE) return fin('too slow');
      for (let k = 0; k < 4; k++) { const px = X0 + (k % 2) * (S + G), py = Y0 + (k >> 1) * (S + G), bright = show === k || (lit === k && t - litT < 180);
        A.box(px, py, S, S, 22, bright ? PADS[k][0] : PADS[k][1]); if (bright) { A.c.globalAlpha = 0.35; A.box(px + 10, py + 10, S - 20, S - 20, 16, '#ffffff'); A.c.globalAlpha = 1; } }
      A.txt(ph === 'show' ? 'Watch…' : ph === 'input' ? 'Your turn! ' + idx + '/' + len : 'Nice! +1', 180, 40, 26, ph === 'good' ? OK : ph === 'input' ? '#4fe0c6' : INK);
      A.txt('Pattern of ' + len, 180, 460, 18, MUTE, 'center', 1); },
    down(x, y, t) { if (ph !== 'input') return; const k = padAt(x, y); if (k < 0) return; lit = k; litT = t; inputMs += t - lastIn; lastIn = t;
      if (k !== seq[idx]) { A.buzz(150); return fin(''); }
      A.buzz(12); idx++; if (idx >= len) { best = len; if (len >= MAX) return fin('perfect!'); ph = 'good'; t0 = t; } },
    end() { fin('time up'); } }; } },
// 29: a live game. Every phone sees the same floats (seeded), and shares where its player stands.
// One player per float: if two land on the same one, whoever landed first keeps it.
{ id: 'sink', t: 'Sink or Swim', r: 'Your float is sinking! Tap a float to jump, but you can only reach the 3 nearest. One player per float: land second and you\'re in the water. Last one dry wins!', dur: 60000, watch: true,
  make(A) {
    const N = A.players.length, ME = Math.max(0, A.me.idx), JUMP = 380, NEAR = 3, R = 36;
    const SL = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) SL.push([70 + c * 110, 85 + r * 112]);
    const order = [...SL.keys()]; for (let k = order.length - 1; k > 0; k--) { const j = A.rng() * (k + 1) | 0; [order[k], order[j]] = [order[j], order[k]]; }
    const objs = [], slotFree = Array(12).fill(0);
    const add = (s, t0, life) => { const o = { id: objs.length, s, t0, end: t0 + life, x: SL[s][0] + (A.rng() - 0.5) * 24, y: SL[s][1] + (A.rng() - 0.5) * 20, k: A.rng() * 5 | 0 }; objs.push(o); slotFree[s] = o.end + 500; return o; };
    // everyone starts on their own float, plus a few spare ones
    const start = []; for (let i = 0; i < Math.max(N, 1); i++) start.push(add(order[i], 0, 4800 + A.rng() * 800).id);
    for (let i = 0; i < 3; i++) add(order[N + i], 0, 5000 + i * 1500 + A.rng() * 1000);
    // then floats keep appearing; they last less long, and fewer are up at once, as time goes on
    for (let t = 400, last = 0; t < 60000; t += 100) {
      const alive = objs.filter(o => o.t0 <= t && o.end > t + 1500).length, target = Math.max(1, Math.round(N + 4 - t / 7000));
      if (alive < target && t - last >= 250) { const free = SL.map((_, i) => i).filter(i => slotFree[i] <= t); if (free.length) { add(free[A.rng() * free.length | 0], t, (3200 + A.rng() * 2600) * Math.max(0.4, 1 - t / 50000)); last = t; } }
    }
    let on = start[ME], at = 0, air = null, out = false, outT = 0, outXY = null, started = false, won = false;
    const alive = (o, t) => t >= o.t0 && t < o.end, ready = (o, t) => t >= o.t0 + 300 && t < o.end;
    const lerp = (a, b, f) => a + (b - a) * f;
    const posOf = (onId, ai, t) => { if (ai) { const f = clamp((t - ai.t0) / JUMP, 0, 1), a = objs[ai.from], b = objs[ai.to]; if (!a || !b) return null; return [lerp(a.x, b.x, f), lerp(a.y, b.y, f) - Math.sin(f * Math.PI) * 40, 1 + Math.sin(f * Math.PI) * 0.35]; }
      const o = objs[onId]; return o ? [o.x, o.y, 1] : null; };
    // the 3 floats you can reach: the nearest ones that are up
    const reach = t => { const me = objs[on]; return objs.filter(o => o.id !== on && ready(o, t)).sort((a, b) => dist(a.x, a.y, me.x, me.y) - dist(b.x, b.y, me.x, me.y)).slice(0, NEAR); };
    const others = () => A.others().map(p => { const s = p.s; return { ...p, on: s ? s.on : start[p.idx], at: s ? s.at : 0, air: s && s.air ? s.air : null, out: !p.here || !!(s && s.out) }; });
    const fall = (t, why) => { if (out || won) return; out = true; outT = t; const p = posOf(on, air, t); outXY = p ? [p[0], p[1]] : [180, 250]; air = null; A.share({ on: -1, at, out: 1 }); A.buzz(200); A.done(Math.round(t), why + ' at ' + s1(t)); };
    const drawFloat = (o, t) => { const c = A.c, life = o.end - o.t0, left = o.end - t, warn = left < 1200, fade = clamp((t - o.t0) / 300, 0, 1) * clamp(left / 400, 0, 1);
      const wob = warn ? Math.sin(t / 50) * 3 : 0, sx = o.x + wob, sy = o.y + (warn ? (1 - left / 1200) * 6 : 0); c.globalAlpha = fade;
      if (o.k === 0) { A.dot(sx, sy, R, '#3f9a4a'); A.dot(sx - 8, sy - 6, R * 0.55, '#56b85f'); c.fillStyle = '#2b6fa0'; c.beginPath(); c.moveTo(sx, sy); c.arc(sx, sy, R + 1, -0.35, 0.35); c.fill(); }
      else if (o.k === 1) { A.box(sx - R - 10, sy - 20, R * 2 + 20, 40, 18, '#8a5a2b'); A.box(sx - R - 6, sy - 14, R * 2 + 12, 8, 4, '#a8733e'); A.dot(sx + R + 2, sy, 14, '#c99a62'); }
      else if (o.k === 2) { A.box(sx - R + 4, sy - R + 4, R * 2 - 8, R * 2 - 8, 6, '#c98a4a'); c.strokeStyle = '#8a5a2b'; c.lineWidth = 4; c.beginPath(); c.moveTo(sx - R + 8, sy - R + 8); c.lineTo(sx + R - 8, sy + R - 8); c.moveTo(sx + R - 8, sy - R + 8); c.lineTo(sx - R + 8, sy + R - 8); c.stroke(); }
      else if (o.k === 3) { c.strokeStyle = '#ff6b6b'; c.lineWidth = 16; c.beginPath(); c.arc(sx, sy, R - 8, 0, Math.PI * 2); c.stroke(); c.strokeStyle = '#fff'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(sx, sy, R - 8, i * Math.PI / 2, i * Math.PI / 2 + 0.4); c.stroke(); } }
      else { c.fillStyle = '#e8a33c'; c.beginPath(); c.ellipse(sx, sy, R + 4, R - 10, -0.5, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#b8781c'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx - R, sy + R * 0.5); c.lineTo(sx + R, sy - R * 0.5); c.stroke(); }
      // time left ring
      c.strokeStyle = warn ? BAD : '#ffffffaa'; c.lineWidth = 4; c.beginPath(); c.arc(sx, sy, R + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(left / life, 0, 1)); c.stroke(); c.globalAlpha = 1; };
    const drawPlayer = (x, y, sc, col, n, mine) => { A.dot(x, y + 4, 17 * sc, '#00000040'); A.dot(x, y - 6, 16 * sc, col); if (mine) { const c = A.c; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y - 6, 16 * sc, 0, Math.PI * 2); c.stroke(); }
      A.dot(x - 5 * sc, y - 9, 4 * sc, '#fff'); A.dot(x + 5 * sc, y - 9, 4 * sc, '#fff'); A.dot(x - 5 * sc, y - 8, 2 * sc, '#1d1433'); A.dot(x + 5 * sc, y - 8, 2 * sc, '#1d1433'); A.txt(n, x, y - 32 * sc, 13, '#fff', 'center', 1); };
    return {
    frame(t) {
      if (!started) { started = true; A.share({ on, at: 0 }); }
      const c = A.c, os = others();
      if (!out && !won) {
        // landing: the float must still be up, and nobody else already standing on it
        if (air && t >= air.t0 + JUMP) { const o = objs[air.to], land = air.t0 + JUMP, occ = os.find(p => !p.out && !p.air && p.on === o.id && p.at <= land);
          if (!alive(o, t)) { on = air.to; fall(t, 'Missed'); } else if (occ) { on = air.to; fall(t, 'Pushed in'); } else { on = o.id; at = land; air = null; A.share({ on, at }); A.buzz(15); } }
        if (!out && !air && t >= objs[on].end) fall(t, 'Sank');
        // someone else landed on my float before me: they keep it
        if (!out && !air) { const cl = os.find(p => !p.out && !p.air && p.on === on && (p.at < at || (p.at === at && p.pid < A.me.pid))); if (cl) fall(t, 'Pushed in'); }
        if (!out && N > 1 && os.every(p => p.out)) { won = true; A.share({ on, at, won: 1 }); A.done(60001, 'Last one dry!'); /* above any fall time, whatever the phones' clocks say */ }
      }
      // water
      c.fillStyle = '#2b6fa0'; c.fillRect(0, 0, A.W, A.H); c.strokeStyle = '#ffffff22'; c.lineWidth = 2;
      for (let i = 0; i < 10; i++) { const y = (i * 53 + t * 0.02) % 520 - 10, x = (i * 97) % 360; c.beginPath(); c.moveTo(x - 20, y); c.quadraticCurveTo(x, y - 6, x + 20, y); c.stroke(); }
      for (const o of objs) { if (t < o.t0 || t >= o.end) continue; drawFloat(o, t); }
      for (const p of os) { if (p.out) continue; const q = posOf(p.on, p.air, t); if (q) drawPlayer(q[0], q[1], q[2], p.col, p.n, false); }
      if (!out) { const q = posOf(on, air, t); if (q) drawPlayer(q[0], q[1], q[2], A.players[ME]?.col || '#ff6b8b', 'You', true); }
      else { const a = t - outT; if (a < 900) { c.strokeStyle = '#ffffffcc'; c.lineWidth = 3; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(outXY[0], outXY[1], 10 + a * 0.06 + k * 12, 0, Math.PI * 2); c.stroke(); } } }
      const left = 1 + os.filter(p => !p.out).length - (out ? 1 : 0);
      A.box(100, 6, 160, 34, 17, '#1d1433aa'); A.txt(N > 1 ? left + ' still dry' : s1(t), 180, 24, 20, INK); },
    down(x, y, t) { if (out || won || air) return; const o = reach(t).find(o => dist(x, y, o.x, o.y) < R + 18); if (!o) return; air = { from: on, to: o.id, t0: t }; A.share({ on, at, air }); },
    peek(t) { return { objs, on, air, out, reach: !out && !air ? reach(t).map(o => o.id) : [] }; }, // for test bots
    end() { if (!out && !won) A.done(60000, 'Stayed dry the whole time!'); } }; } },
// 30: a live game. Each phone shares the last throw its player made; the newest throw says who has the bomb.
// The fuses are seeded, so every phone knows when each bomb goes off, and they all work out the same loser.
{ id: 'potato', t: 'Hot potato', r: 'Tap another player to throw them the bomb. When it goes off, whoever has it is out! Last one left wins.', dur: 50000, watch: true,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    // practice solo: two robot players join in, played on this phone
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', idx: 1, col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', idx: 2, col: '#4fe0c6', cpu: true }] : A.players.map(p => ({ ...p }));
    const N = ps.length, FLY = 350, GAP = 2600, HOLD = 300, SETTLE = 350, R0 = 800;
    const fuses = [], picks = []; for (let k = 0; k < N; k++) { fuses.push(5000 + A.rng() * 6000); picks.push(A.rng()); }
    // seats: you at the bottom, the others around the screen
    const mi = Math.max(0, ps.findIndex(p => p.pid === ME)), ring = ps.map((_, i) => ps[(mi + i) % N]);
    const SEATS = { 1: [[180, 400]], 2: [[180, 400], [180, 120]], 3: [[180, 400], [80, 160], [280, 160]], 4: [[180, 400], [60, 250], [180, 110], [300, 250]] }[N];
    const seat = pid => SEATS[ring.findIndex(p => p.pid === pid)] || [180, 250];
    let round = 0, rStart = R0, blastT = R0 + fuses[0], alive = ps.map(p => p.pid), first = alive[picks[0] * alive.length | 0];
    let myThrow = null, out = false, won = false, boom = null; const cpu = {}, cpuNext = {}, gone = [];
    const nameOf = pid => pid === ME ? 'You' : ps.find(p => p.pid === pid)?.n || '?';
    // every throw this bomb: mine, the robots', and the last one each other phone shared
    const throwsNow = () => { const all = [myThrow, ...Object.values(cpu)]; if (!solo) for (const p of A.others()) if (p.s && p.s.thr) all.push(p.s.thr); return all.filter(x => x && x.r === round); };
    const newest = () => throwsNow().reduce((b, x) => !b || x.n > b.n ? x : b, null);
    const holder = () => { const b = newest(); return b ? { pid: b.to, since: b.at + FLY, b } : { pid: first, since: rStart, b: null }; };
    const throwTo = (by, to, t) => { const b = newest(), th = { r: round, n: (b ? b.n : 0) + 1, by, to, at: Math.round(t) }; if (by === ME) { myThrow = th; A.share({ thr: th }); } else cpu[by] = th; };
    const resolve = t => {
      // who had it when it went off: the newest throw's target, unless that throw came after the bang
      const b = newest(), loser = !b ? first : b.at >= blastT ? b.by : b.to;
      boom = { pid: loser, t: blastT }; gone.push(loser); alive = alive.filter(p => p !== loser); A.buzz(loser === ME ? 300 : 60);
      if (loser === ME) { out = true; A.done(Math.round(blastT), 'Blown up · ' + (alive.length + 1) + nth(alive.length + 1)); }
      else if (!out && alive.length === 1 && alive[0] === ME) { won = true; A.done(Math.round(blastT) + 1, 'Last one standing!'); }
      round++; rStart = blastT + GAP; if (alive.length > 1) { blastT = rStart + fuses[round]; first = alive[picks[round] * alive.length | 0]; } else blastT = Infinity;
    };
    const nth = n => n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
    const face = (x, y, r, col, dead, n, mine) => { A.dot(x, y + 6, r, '#00000033'); A.dot(x, y, r, dead ? '#5a5070' : col); if (mine) { A.c.strokeStyle = '#fff'; A.c.lineWidth = 4; A.c.beginPath(); A.c.arc(x, y, r, 0, Math.PI * 2); A.c.stroke(); }
      if (dead) { A.txt('✕ ✕', x, y - 6, 20, '#2a2240'); } else { A.dot(x - 12, y - 8, 7, '#fff'); A.dot(x + 12, y - 8, 7, '#fff'); A.dot(x - 11, y - 7, 3.5, '#1d1433'); A.dot(x + 13, y - 7, 3.5, '#1d1433'); A.box(x - 9, y + 10, 18, 5, 3, '#1d1433'); }
      A.txt(n, x, y + r + 16, 16, dead ? MUTE : INK, 'center', 1); };
    const bomb = (x, y, t, left) => { const c = A.c, sh = left < 2000 ? Math.sin(t / 25) * 3 : 0; A.dot(x + sh, y, 20, '#2b2340'); A.dot(x + sh - 6, y - 6, 5, '#ffffff44');
      c.strokeStyle = '#c98a4a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + sh + 10, y - 16); c.quadraticCurveTo(x + sh + 20, y - 30, x + sh + 14, y - 34); c.stroke();
      const per = clamp(left / 10, 70, 450), on = (t % per) < per / 2; A.dot(x + sh + 14, y - 35, on ? 7 : 4, on ? GOLD : '#ff9a3c'); };
    return {
    frame(t) {
      while (alive.length > 1 && t >= blastT + SETTLE) resolve(t);
      // robots (solo practice): hold it a moment, then throw to someone at random
      if (solo && alive.length > 1 && t < blastT && t >= rStart) { const h = holder(); const p = ps.find(q => q.pid === h.pid);
        if (p && p.cpu && t >= h.since) { if (cpuNext[p.pid + round + (h.b ? h.b.n : 0)] == null) cpuNext[p.pid + round + (h.b ? h.b.n : 0)] = h.since + 400 + Math.random() * 1100;
          if (t >= cpuNext[p.pid + round + (h.b ? h.b.n : 0)]) { const opts = alive.filter(q => q !== p.pid); throwTo(p.pid, opts[Math.random() * opts.length | 0], t); } } }
      const c = A.c; c.fillStyle = '#3a2350'; c.fillRect(0, 0, A.W, A.H); A.dot(180, 260, 150, '#452a5e');
      for (const p of ring) { const [x, y] = seat(p.pid); face(x, y, 36, p.col, gone.includes(p.pid), p.pid === ME ? 'You' : p.n, p.pid === ME); }
      const live = alive.length > 1 && t >= rStart && t < blastT;
      if (live) { const h = holder(), b = h.b;
        if (b && t < b.at + FLY) { const f = clamp((t - b.at) / FLY, 0, 1), [x1, y1] = seat(b.by), [x2, y2] = seat(b.to); bomb(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f - 40 - Math.sin(f * Math.PI) * 60, t, blastT - t); }
        else { const [x, y] = seat(h.pid); bomb(x, y - 56, t, blastT - t); }
        const mine = h.pid === ME; A.txt(mine ? (t >= h.since + HOLD ? 'Throw it! Tap a player' : 'Catch!') : out ? 'Watching…' : nameOf(h.pid) + ' has it', 180, 28, mine ? 26 : 20, mine ? (Math.floor(t / 200) % 2 ? GOLD : BAD) : INK); }
      else if (alive.length > 1 && t < rStart) {
        if (boom && t - boom.t < 1400) { const [x, y] = seat(boom.pid), k = (t - boom.t) / 1400; A.c.globalAlpha = 1 - k; A.dot(x, y, 40 + k * 90, '#ff9a3c'); A.dot(x, y, 30 + k * 60, GOLD); A.c.globalAlpha = 1; A.txt('BOOM!', x, y - 70, 34, BAD); }
        A.txt(boom ? nameOf(boom.pid) + (boom.pid === ME ? ' are out!' : ' is out!') : 'Get ready…', 180, 28, 22, INK); A.txt('Next bomb coming…', 180, 470, 15, MUTE, 'center', 1); }
      else if (alive.length <= 1) { if (boom && t - boom.t < 1400) { const [x, y] = seat(boom.pid), k = (t - boom.t) / 1400; A.c.globalAlpha = 1 - k; A.dot(x, y, 40 + k * 90, '#ff9a3c'); A.c.globalAlpha = 1; }
        A.txt(nameOf(alive[0]) + (alive[0] === ME ? ' win!' : ' wins!'), 180, 28, 26, GOLD); }
    },
    down(x, y, t) { if (out || t < rStart || t >= blastT) return; const h = holder(); if (h.pid !== ME || t < h.since + HOLD) return;
      const to = alive.filter(p => p !== ME).find(p => { const [sx, sy] = seat(p); return dist(x, y, sx, sy) < 56; }); if (to) { throwTo(ME, to, t); A.buzz(15); } },
    peek(t) { return { alive, round, blastT, rStart, holder: holder(), seats: ps.map(p => [p.pid, seat(p.pid)]) }; }, // for test bots
    end() { if (!out && !won) A.done(Math.round(blastT === Infinity ? 50000 : 50000), alive.length > 1 ? 'Still going at the end' : 'Last one standing!'); } }; } },
// 31: a live game. Each phone shares its roller's recent path; every phone paints everyone's path,
// and a tile belongs to whoever painted it last (by their own round clock), so all phones end up with the same floor.
{ id: 'grab', t: 'Paint grab', r: 'Drag to steer your paint roller. Paint the floor your colour, and paint over everyone else! Most floor wins.', dur: 20000,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', col: '#4fe0c6', cpu: true }] : A.players.map(p => ({ ...p }));
    const C = 12, R = 16, TS = 30, own = new Int8Array(C * R).fill(-1), when = new Float64Array(C * R).fill(-1), SPEED = 0.2;
    const STARTS = [[45, 45], [315, 455], [315, 45], [45, 455]], mi = Math.max(0, ps.findIndex(p => p.pid === ME));
    const paint = (pi, x, y, t) => { const gx = Math.floor(x / TS), gy = Math.floor(y / TS);
      for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) { if (i < 0 || j < 0 || i >= C || j >= R) continue; const k = i + j * C;
        if (dist(x, y, i * TS + TS / 2, j * TS + TS / 2) <= 24 && t >= when[k]) { when[k] = t; own[k] = pi; } } };
    const seg = (pi, a, b) => { const st = Math.max(1, Math.ceil(dist(a[1], a[2], b[1], b[2]) / 6)); for (let s = 1; s <= st; s++) paint(pi, a[1] + (b[1] - a[1]) * s / st, a[2] + (b[2] - a[2]) * s / st, a[0] + (b[0] - a[0]) * s / st); };
    // movers: me and (solo) robots, simulated here; everyone else comes from their shared path
    const mk = i => ({ x: STARTS[i][0], y: STARTS[i][1], tx: STARTS[i][0], ty: STARTS[i][1], last: null });
    const mov = ps.map((p, i) => mk(i)), seen = ps.map(() => -1), trail = []; let lastShare = -999, started = false, held = false;
    const step = (m, dt) => { const d = dist(m.x, m.y, m.tx, m.ty), s = Math.min(d, SPEED * dt); if (d > 0.5) { m.x += (m.tx - m.x) / d * s; m.y += (m.ty - m.y) / d * s; } m.x = clamp(m.x, 10, 350); m.y = clamp(m.y, 10, 490); };
    const count = pi => { let n = 0; for (let k = 0; k < own.length; k++) if (own[k] === pi) n++; return n; };
    return {
    frame(t, dt) {
      if (!started) { started = true; ps.forEach((p, i) => { if (p.pid === ME || p.cpu) paint(i, mov[i].x, mov[i].y, 0); }); }
      ps.forEach((p, i) => { if (p.pid !== ME && !p.cpu) return; const m = mov[i];
        if (p.cpu) { if (dist(m.x, m.y, m.tx, m.ty) < 8 || Math.random() < 0.004) { m.tx = 20 + Math.random() * 320; m.ty = 20 + Math.random() * 460; } }
        const prev = [t - dt, m.x, m.y]; step(m, dt); seg(i, prev, [t, m.x, m.y]); });
      // my path, shared a few times a second (the last few points, in case a message is missed)
      trail.push([Math.round(t), Math.round(mov[mi].x), Math.round(mov[mi].y)]); if (trail.length > 40) trail.shift();
      if (!solo && t - lastShare > 80) { lastShare = t; const pts = trail.filter((_, k) => k % 3 === trail.length % 3 || k === trail.length - 1).slice(-10); A.share({ tr: pts }); }
      if (!solo) for (const o of A.others()) { const i = ps.findIndex(p => p.pid === o.pid); if (i < 0 || !o.s || !o.s.tr) continue; const tr = o.s.tr;
        for (let k = 0; k < tr.length; k++) { if (tr[k][0] <= seen[i]) continue; const prev = mov[i].last; if (prev) seg(i, prev, tr[k]); else paint(i, tr[k][1], tr[k][2], tr[k][0]); mov[i].last = tr[k]; seen[i] = tr[k][0]; mov[i].x = tr[k][1]; mov[i].y = tr[k][2]; } }
      // floor
      const c = A.c; c.fillStyle = '#efe7d6'; c.fillRect(0, 0, A.W, A.H);
      for (let k = 0; k < own.length; k++) if (own[k] >= 0) { c.fillStyle = ps[own[k]].col || '#ff6b8b'; c.fillRect((k % C) * TS, (k / C | 0) * TS, TS + 0.5, TS + 0.5); }
      c.strokeStyle = '#00000014'; c.lineWidth = 1; for (let i = 1; i < C; i++) { c.beginPath(); c.moveTo(i * TS, 0); c.lineTo(i * TS, 480); c.stroke(); } for (let j = 1; j < R; j++) { c.beginPath(); c.moveTo(0, j * TS); c.lineTo(360, j * TS); c.stroke(); }
      ps.forEach((p, i) => { const m = mov[i]; if (!solo && p.pid !== ME && !p.cpu && seen[i] < 0) return; A.box(m.x - 18, m.y - 10, 36, 20, 8, '#3a2d68'); A.box(m.x - 15, m.y - 7, 30, 14, 6, p.col || '#ff6b8b');
        if (p.pid === ME) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(m.x - 19, m.y - 11, 38, 22); } A.txt(p.pid === ME ? 'You' : p.n, m.x, m.y - 20, 12, '#1d1433', 'center', 1); });
      // scores
      const bars = ps.map((p, i) => [p, count(i)]); let bx = 8; A.box(0, 480, 360, 20, 0, '#1d1433');
      for (const [p, n] of bars) { const w = n / own.length * 344; A.box(bx, 484, Math.max(0, w), 12, 4, p.col || '#ff6b8b'); bx += w; }
      if (!held && t < 1500) A.txt('Drag to steer!', 180, 240, 26, '#1d1433');
    },
    down(x, y) { held = true; mov[mi].tx = x; mov[mi].ty = y; }, move(x, y) { mov[mi].tx = x; mov[mi].ty = y; },
    peek() { return { own: Array.from(own) }; }, // for tests
    end() { const n = count(mi); A.done(n, n + ' tiles (' + Math.round(n / own.length * 100) + '%)'); } }; } },
// 32: a live game. Each phone moves its own ball and shares where it is and how fast it's going.
// When balls touch, each phone bounces its own ball off the other one (same rule on both sides), and each phone decides its own fall.
{ id: 'sumo', t: 'Bumper sumo', r: 'Drag to roll your ball. Bump everyone else off the ice before it melts away! Last one on wins.', dur: 40000, watch: true,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', col: '#4fe0c6', cpu: true }] : A.players.map(p => ({ ...p }));
    const N = ps.length, CX = 180, CY = 260, BR = 22, ACC = 0.0011, MAXV = 0.42, mi = Math.max(0, ps.findIndex(p => p.pid === ME));
    const rad = t => t < 6000 ? 165 : Math.max(58, 165 - (t - 6000) * 0.0042); // the ice melts from 6s on
    const balls = ps.map((p, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N + Math.PI; return { x: CX + Math.cos(a) * 110, y: CY + Math.sin(a) * 110, vx: 0, vy: 0, out: false, outT: 0, fx: 0, fy: 0, bump: {}, seen: false }; });
    let fx = null, fy = null, lastShare = -999, won = false;
    const me = balls[mi];
    const control = (b, tx, ty, dt) => { const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy); if (d > 4) { const k = Math.min(1, d / 90) * ACC * dt; b.vx += dx / d * k; b.vy += dy / d * k; } };
    const physics = (b, dt) => { const f = Math.exp(-dt * 0.0013); b.vx *= f; b.vy *= f; const v = Math.hypot(b.vx, b.vy); if (v > MAXV) { b.vx *= MAXV / v; b.vy *= MAXV / v; } b.x += b.vx * dt; b.y += b.vy * dt; };
    // bounce ball b off ball o (equal weights): b takes o's speed along the line between them, plus a little kick
    const bounce = (b, o, key, t) => { const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy); if (d >= BR * 2 || d < 0.01) return; const nx = dx / d, ny = dy / d;
      b.x += nx * (BR * 2 - d) / 2; b.y += ny * (BR * 2 - d) / 2; if (t - (b.bump[key] || -999) < 150) return;
      const vb = b.vx * nx + b.vy * ny, vo = o.vx * nx + o.vy * ny; if (vb - vo >= 0) return; b.bump[key] = t; const dv = (vo - vb) * 1.25 + 0.03; b.vx += nx * dv; b.vy += ny * dv; A.buzz(20); };
    const face = (b, p, t) => { const c = A.c; let r = BR, x = b.x, y = b.y; if (b.out) { const k = clamp((t - b.outT) / 600, 0, 1); r = BR * (1 - k); if (r <= 1) return; }
      A.dot(x, y + 4, r, '#00000044'); A.dot(x, y, r, p.col || '#ff6b8b'); if (p.pid === ME) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); }
      const v = Math.hypot(b.vx, b.vy) || 1, lx = b.vx / v * 4, ly = b.vy / v * 4; A.dot(x - 7 * r / BR + lx, y - 4 + ly, 5 * r / BR, '#fff'); A.dot(x + 7 * r / BR + lx, y - 4 + ly, 5 * r / BR, '#fff');
      A.dot(x - 7 * r / BR + lx * 1.5, y - 4 + ly * 1.5, 2.5 * r / BR, '#1d1433'); A.dot(x + 7 * r / BR + lx * 1.5, y - 4 + ly * 1.5, 2.5 * r / BR, '#1d1433'); A.txt(p.pid === ME ? 'You' : p.n, x, y - r - 10, 12, INK, 'center', 1); };
    const fall = (b, t) => { b.out = true; b.outT = t; };
    return {
    frame(t, dt) {
      dt = Math.min(dt, 40); const R = rad(t);
      // other phones' balls: their last shared spot, moved on by their speed (a short guess, to cover the network gap)
      if (!solo) for (const o of A.others()) { const i = ps.findIndex(p => p.pid === o.pid), b = balls[i]; if (i < 0) continue;
        if (!o.here || (o.s && o.s.out)) { if (!b.out) fall(b, t); continue; } if (!o.s || o.s.x == null) continue; b.seen = true;
        const ahead = clamp(t - o.s.t, 0, 150); b.x = o.s.x + o.s.vx * ahead; b.y = o.s.y + o.s.vy * ahead; b.vx = o.s.vx; b.vy = o.s.vy; }
      // my ball (and the robots in practice)
      balls.forEach((b, i) => { const p = ps[i]; if (b.out || (p.pid !== ME && !p.cpu)) return;
        if (p.pid === ME) { if (fx != null) control(b, fx, fy, dt); }
        else { const tgt = balls.map((o, j) => [o, j]).filter(([o, j]) => j !== i && !o.out).sort((a, c) => dist(a[0].x, a[0].y, b.x, b.y) - dist(c[0].x, c[0].y, b.x, b.y))[0];
          const edge = dist(b.x, b.y, CX, CY) > R - 40; if (edge) control(b, CX, CY, dt); else if (tgt) control(b, tgt[0].x + (Math.random() - 0.5) * 30, tgt[0].y + (Math.random() - 0.5) * 30, dt * 0.8); }
        physics(b, dt);
        balls.forEach((o, j) => { if (j !== i && !o.out && (o.seen || ps[j].cpu || ps[j].pid === ME || solo)) bounce(b, o, j, t); });
        if (dist(b.x, b.y, CX, CY) > R) { fall(b, t); if (p.pid === ME) { A.share({ out: 1 }); A.done(Math.round(t), 'Fell off at ' + s1(t)); } } });
      if (!solo && !me.out && t - lastShare > 50) { lastShare = t; A.share({ t: Math.round(t), x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, vx: Math.round(me.vx * 1000) / 1000, vy: Math.round(me.vy * 1000) / 1000 }); }
      const left = balls.filter(b => !b.out).length;
      if (!me.out && !won && N > 1 && left === 1) { won = true; A.done(40001, 'Last one on the ice!'); /* above any fall time, whatever the phones' clocks say */ }
      // draw
      const c = A.c; c.fillStyle = '#1f4f72'; c.fillRect(0, 0, A.W, A.H); A.dot(CX, CY, R + 6, '#9fd3f0'); A.dot(CX, CY, R, '#e6f6ff'); A.dot(CX - R * 0.3, CY - R * 0.3, R * 0.25, '#ffffff88');
      if (t > 5000) { c.strokeStyle = BAD; c.lineWidth = 3; c.setLineDash([8, 8]); c.beginPath(); c.arc(CX, CY, R, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); }
      balls.forEach((b, i) => { if (!solo && ps[i].pid !== ME && !b.seen && !b.out) return; face(b, ps[i], t); });
      A.txt(N > 1 ? left + ' on the ice' : s1(t), 180, 24, 20, INK);
      if (fx == null && t < 2000) A.txt('Drag to roll!', 180, 470, 20, INK); },
    down(x, y) { fx = x; fy = y; }, move(x, y) { fx = x; fy = y; }, up() { fx = fy = null; },
    peek() { return { balls }; }, // for tests
    end() { if (!me.out && !won) A.done(40000, 'Still on at the end!'); } }; } },
// 33: a live game. Each phone shares how many times its player has tapped; the knot's position comes from everyone's taps,
// so every phone shows the same tug. 2 players: one on one. 4: teams of two. 3: a three-way pull.
{ id: 'tug', t: 'Tug of war', r: 'Tap anywhere, as fast as you can, to pull the knot your way! Drag it over your line to win.', dur: 10000,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }] : A.players.map(p => ({ ...p }));
    const N = ps.length, CX = 180, CY = 250, STEP = 5, WIN = 90, mi = Math.max(0, ps.findIndex(p => p.pid === ME));
    // which way each player pulls: two sides (2 or 4 players, teams alternate) or three ways (3 players)
    const dirs = ps.map((_, i) => N === 3 ? [Math.cos(-Math.PI / 2 + i * 2 * Math.PI / 3), Math.sin(-Math.PI / 2 + i * 2 * Math.PI / 3)] : (i % 2 ? [1, 0] : [-1, 0]));
    const team = i => N === 3 ? [i] : ps.map((_, j) => j).filter(j => j % 2 === i % 2);
    const counts = ps.map(() => 0), robotRate = 0.0062 + Math.random() * 0.002; let mine = 0, lastShare = -999, over = false, hit = -999;
    const knot = () => { let x = 0, y = 0; ps.forEach((_, i) => { const k = counts[i] * STEP / team(i).length; x += dirs[i][0] * k; y += dirs[i][1] * k; }); return [x, y]; };
    const proj = (i, [x, y]) => x * dirs[i][0] + y * dirs[i][1];
    const finish = why => { if (over) return; over = true; const k = knot(), v = Math.round(proj(mi, k)); const best = Math.max(...ps.map((_, i) => proj(i, k)));
      A.done(v, (proj(mi, k) >= best - 0.01 ? (team(mi).length > 1 ? 'Your team won' : 'You won') : 'Pulled away') + ' · ' + mine + ' taps'); };
    const seat = i => [CX + dirs[i][0] * 150, CY + dirs[i][1] * 150 + (N === 4 ? (i < 2 ? -40 : 40) : 0)];
    return {
    frame(t, dt) {
      counts[mi] = mine;
      if (solo) ps.forEach((p, i) => { if (p.cpu) counts[i] += robotRate * dt * (0.8 + Math.random() * 0.4); });
      else { for (const o of A.others()) { const i = ps.findIndex(p => p.pid === o.pid); if (i >= 0 && o.s && o.s.c != null) counts[i] = Math.max(counts[i], o.s.c); }
        if (t - lastShare > 60) { lastShare = t; A.share({ c: mine }); } }
      const k = knot(); if (!over && ps.some((_, i) => proj(i, k) >= WIN)) finish();
      // draw: ropes from each player to the knot, the win lines, the players
      const c = A.c, kx = CX + clamp(k[0], -WIN - 10, WIN + 10), ky = CY + clamp(k[1], -WIN - 10, WIN + 10);
      ps.forEach((p, i) => { const [x, y] = seat(i), lx = CX + dirs[i][0] * WIN, ly = CY + dirs[i][1] * WIN;
        c.strokeStyle = (p.col || '#ff6b8b') + '88'; c.lineWidth = 4; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(lx - dirs[i][1] * 30, ly + dirs[i][0] * 30); c.lineTo(lx + dirs[i][1] * 30, ly - dirs[i][0] * 30); c.stroke(); c.setLineDash([]);
        c.strokeStyle = '#c98a4a'; c.lineWidth = 7; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.stroke(); });
      A.dot(kx, ky, 14, BAD); A.dot(kx, ky, 7, GOLD);
      ps.forEach((p, i) => { const [x, y] = seat(i), lean = Math.sin(t / 60 + i) * (t - hit < 120 && i === mi ? 4 : 1.5);
        A.dot(x + lean, y, 24, p.col || '#ff6b8b'); if (i === mi) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x + lean, y, 24, 0, Math.PI * 2); c.stroke(); }
        A.dot(x + lean - 7, y - 4, 4, '#fff'); A.dot(x + lean + 7, y - 4, 4, '#fff'); A.txt(i === mi ? 'You' : p.n, x, y + 38, 13, INK, 'center', 1); });
      A.txt(String(mine), 180, 40, 34, INK); A.txt('TAP TAP TAP!', 180, 470, 22, Math.floor(t / 150) % 2 ? GOLD : '#ff9a3c'); },
    down(x, y, t) { if (over) return; mine++; hit = t; },
    end() { finish(); } }; } },
// 34: a live game. Each phone shares whether its player is pressing, where, and their points.
// A slap is shared by the slapper; the slapped player's own phone checks it was really pressing there at that moment, so everyone agrees.
{ id: 'slap', t: 'Slap!', r: 'Hold your finger down to earn points, faster the longer you hold. But everyone can see you: tap someone else to slap them out!', dur: 20000, watch: true,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', col: '#4fe0c6', cpu: true }] : A.players.map(p => ({ ...p }));
    const HAND = 38, COOL = 1000, rate = hold => (10 + hold * 0.006) / 1000; // points per ms: 10 a second, rising the longer you hold
    // everyone's state as this phone sees it; mine (and the robots') are simulated here
    const st = Object.fromEntries(ps.map(p => [p.pid, { on: false, x: 0, y: 0, hs: 0, pts: 0, out: false, by: '', outT: 0, hist: [], slaps: 0, seen: {} }]));
    const me = st[ME]; let won = false, lastShare = -999, coolUntil = 0, pending = null, flash = null;
    const nameOf = pid => pid === ME ? 'You' : ps.find(p => p.pid === pid)?.n || '?';
    // was this player pressing near (x, y) at time 'at'? (a little slack for network timing)
    const wasThere = (s, at, x, y) => s.hist.some(h => h[0] <= at + 60 && (h[1] < 0 || h[1] >= at - 120) && dist(h[2], h[3], x, y) < HAND + 30);
    const knockOut = (pid, by, t) => { const s = st[pid]; if (s.out) return; s.out = true; s.by = by; s.outT = t; s.on = false;
      if (pid === ME) { A.share(share(t)); A.buzz(300); A.done(null, 'Slapped by ' + nameOf(by)); } };
    const share = t => ({ on: me.on ? 1 : 0, x: Math.round(me.x), y: Math.round(me.y), pts: Math.round(me.pts), out: me.out ? 1 : 0, by: me.by, sl: me.lastSlap || null, t: Math.round(t) });
    const press = (s, x, y, t) => { s.on = true; s.x = x; s.y = y; s.hs = t; s.hist.push([t, -1, x, y]); };
    const lift = (s, t) => { if (!s.on) return; s.on = false; const h = s.hist[s.hist.length - 1]; if (h) h[1] = t; };
    const slapAt = (from, to, x, y, t) => { const s = st[from]; s.slaps++; const sl = { to, at: Math.round(t), x: Math.round(x), y: Math.round(y), n: s.slaps }; if (from === ME) { me.lastSlap = sl; A.share(share(t)); pending = { to, t }; } return sl; };
    const robots = {}; for (const p of ps) if (p.cpu) robots[p.pid] = { next: 600 + Math.random() * 1500, holdFor: 0, greed: 0.6 + Math.random() * 1.2 };
    return {
    frame(t, dt) {
      // points for whoever is pressing (mine and robots' here; others' come in their shares)
      for (const p of ps) { const s = st[p.pid]; if ((p.pid === ME || p.cpu) && s.on && !s.out) s.pts += rate(t - s.hs) * dt; }
      if (!solo) {
        for (const o of A.others()) { const s = st[o.pid]; if (!s) continue; if (!o.here) { if (!s.out) { s.out = true; s.by = ''; s.on = false; } continue; } const v = o.s; if (!v) continue;
          if (v.out && !s.out) { s.out = true; s.by = v.by; s.outT = t; if (v.by && v.by !== ME) flash = { x: s.x, y: s.y, t, ok: true, msg: nameOf(v.by) + ' got ' + nameOf(o.pid) + '!' }; } if (s.out) { s.on = false; s.pts = v.pts; continue; }
          if (v.on && !s.on) press(s, v.x, v.y, v.t); else if (!v.on && s.on) lift(s, v.t); s.on = !!v.on; s.x = v.x; s.y = v.y; s.pts = v.pts;
          // someone slapped me: my phone decides if my hand was really there
          if (v.sl && v.sl.to === ME && !s.seen[v.sl.n]) { s.seen[v.sl.n] = 1; if (!me.out && wasThere(me, v.sl.at, v.sl.x, v.sl.y)) knockOut(ME, o.pid, t); } }
        if (t - lastShare > (me.on ? 70 : 150)) { lastShare = t; A.share(share(t)); }
      } else {
        // robots: press for a while, lift, and sometimes slap a player who has been holding a long time
        for (const p of ps) { if (!p.cpu) continue; const s = st[p.pid], r = robots[p.pid]; if (s.out || t < r.next) continue;
          const target = ps.filter(q => q.pid !== p.pid && !st[q.pid].out && st[q.pid].on && t - st[q.pid].hs > 900 * r.greed).sort(() => Math.random() - 0.5)[0];
          if (target && Math.random() < 0.5) { lift(s, t); const q = st[target.pid], at = t; slapAt(p.pid, target.pid, q.x, q.y, at);
            if (wasThere(q, at, q.x, q.y)) { knockOut(target.pid, p.pid, t); if (target.pid !== ME) flash = { x: q.x, y: q.y, t, ok: true, msg: p.n + ' got ' + target.n + '!' }; } r.next = t + 1200; continue; }
          if (s.on) { lift(s, t); r.next = t + 300 + Math.random() * 900; } else { press(s, 40 + Math.random() * 280, 70 + Math.random() * 380, t); r.next = t + 800 + Math.random() * 2600 * r.greed; } }
      }
      if (pending && st[pending.to].out) { const q = st[pending.to]; flash = { x: q.x, y: q.y, t, ok: true }; pending = null; }
      else if (pending && t - pending.t > 600) { flash = { x: 180, y: 250, t, ok: false }; pending = null; }
      // draw: black board, glowing hands
      const c = A.c; c.fillStyle = '#050308'; c.fillRect(0, 0, A.W, A.H);
      for (const p of ps) { const s = st[p.pid]; const col = p.col || '#ff6b8b';
        if (s.out) { if (t - s.outT < 900) { c.globalAlpha = 1 - (t - s.outT) / 900; A.dot(s.x, s.y, HAND + 20 * (t - s.outT) / 900, '#ffffff'); A.txt('SLAP!', s.x, s.y, 28, BAD); c.globalAlpha = 1; } continue; }
        if (!s.on) continue; const held = t - s.hs, glow = HAND + 6 + Math.sin(t / 120) * 3;
        c.globalAlpha = 0.25; A.dot(s.x, s.y, glow + Math.min(30, held / 150), col); c.globalAlpha = 1; // a soft halo that grows the longer they hold
        A.dot(s.x, s.y, HAND, col); if (p.pid === ME) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(s.x, s.y, HAND, 0, Math.PI * 2); c.stroke(); }
        A.dot(s.x - 13, s.y - 8, 8, '#fff'); A.dot(s.x + 13, s.y - 8, 8, '#fff'); A.dot(s.x - 12, s.y - 7, 4, '#1d1433'); A.dot(s.x + 14, s.y - 7, 4, '#1d1433'); A.box(s.x - 10, s.y + 11, 20, 5, 3, '#1d1433');
        A.txt(p.pid === ME ? 'You' : p.n, s.x, s.y + HAND + 16, 15, INK, 'center', 1); }
      // everyone else is out: the last one standing banks their points and the round ends
      if (!me.out && !won && ps.length > 1 && ps.every(p => p.pid === ME || st[p.pid].out)) { won = true; lift(me, t); if (!solo) A.share(share(t)); A.buzz([60, 60, 60]); const n = Math.floor(me.pts); A.done(n, n + ' points · last one standing'); }
      if (won) A.txt('Last one standing!', 180, 250, 30, GOLD);
      if (flash && t - flash.t < 700) A.txt(flash.msg || (flash.ok ? 'Got them!' : 'Missed!'), flash.x, flash.y - 60, 26, flash.ok ? OK : BAD);
      // scoreboard: everyone's points
      ps.forEach((p, i) => { const s = st[p.pid], x = 45 + i * (270 / Math.max(1, ps.length - 1 || 1)); A.txt((p.pid === ME ? 'You' : p.n), x, 16, 13, s.out ? '#55507a' : p.col || INK, 'center', 1);
        A.txt(s.out ? 'out' : String(Math.floor(s.pts)), x, 36, 20, s.out ? '#55507a' : INK); });
      if (!me.out) A.txt(me.on ? 'Earning… tap someone to slap (lifts you)' : t < coolUntil ? 'Wait…' : 'Press to earn · tap someone to slap', 180, 485, 14, MUTE, 'center', 1);
    },
    down(x, y, t) { if (me.out) return;
      const hit = ps.find(p => p.pid !== ME && !st[p.pid].out && st[p.pid].on && dist(x, y, st[p.pid].x, st[p.pid].y) < HAND + 14);
      if (hit) { if (t < coolUntil) return; coolUntil = t + COOL; lift(me, t); const q = st[hit.pid];
        slapAt(ME, hit.pid, x, y, t); A.buzz(30); if (solo && wasThere(q, t, x, y)) { knockOut(hit.pid, ME, t); flash = { x: q.x, y: q.y, t, ok: true }; pending = null; } return; }
      press(me, x, y, t); if (!solo) A.share(share(t)); },
    move(x, y, t) { if (me.on && !me.out) { me.x = x; me.y = y; const h = me.hist[me.hist.length - 1]; if (h && h[1] < 0) me.hist.push([t, -1, x, y]) && (h[1] = t); } },
    up(x, y, t) { if (me.on) { lift(me, t); if (!solo) A.share(share(t)); } },
    peek() { return { st }; }, // for tests
    end() { if (!me.out && !won) { const n = Math.floor(me.pts); A.done(n, n + ' points'); } } }; } },
// 35: one hand of blackjack. Every phone shuffles the same shoe, so everyone faces the same dealer;
// each player draws from their own stretch of the shoe. Ranked: blackjack > win > push > lose, then by how close to 21.
{ id: 'blackjack', t: 'Blackjack', r: 'One hand against the dealer. Get closer to 21 than the dealer without going over. Hit for a card, Stand to stop.', dur: 25000,
  make(A) {
    const SU = ['♠', '♥', '♦', '♣'], RK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const shoe = []; for (let d = 0; d < 4; d++) for (let s = 0; s < 4; s++) for (let r = 0; r < 13; r++) shoe.push([r, s]);
    for (let i = shoe.length - 1; i > 0; i--) { const j = A.rng() * (i + 1) | 0; [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; }
    const idx = Math.max(0, A.me ? A.me.idx : 0); let mp = 20 + idx * 12; // my stretch of the shoe (the dealer uses the first 20 cards)
    const total = h => { let n = 0, a = 0; for (const [r] of h) { n += r === 0 ? 11 : Math.min(10, r + 1); if (r === 0) a++; } while (n > 21 && a) { n -= 10; a--; } return n; };
    const soft = h => { let n = 0, a = 0; for (const [r] of h) { n += r === 0 ? 11 : Math.min(10, r + 1); if (r === 0) a++; } while (n > 21 && a) { n -= 10; a--; } return a > 0; };
    const dealer = [shoe[0], shoe[1]]; let dp = 2; while (total(dealer) < 17 || (total(dealer) === 17 && soft(dealer))) dealer.push(shoe[dp++]); // dealer hits soft 17
    const me = [shoe[mp++], shoe[mp++]]; let state = 'play', doneAt = 0, shown = 1, outcome = '', sent = false, press = null;
    const bj = h => h.length === 2 && total(h) === 21, dBJ = bj(dealer);
    if (bj(me) || dBJ) { state = 'reveal'; doneAt = 600; }
    const settle = () => { const m = total(me), d = total(dealer);
      let o, v; if (m > 21) { o = 'Bust!'; v = 0; } else if (bj(me) && !dBJ) { o = 'Blackjack!'; v = 300 + m; } else if (dBJ && !bj(me)) { o = 'Dealer blackjack'; v = 100 + m; }
      else if (d > 21 || m > d) { o = 'You win!'; v = 200 + m; } else if (m === d) { o = 'Push'; v = 100 + m; } else { o = 'Dealer wins'; v = m; }
      outcome = o; return [v, o + ' · ' + (m > 21 ? 'bust' : m) + ' vs ' + (d > 21 ? 'bust' : d)]; };
    const card = (x, y, c, up) => { A.box(x + 3, y + 5, 62, 88, 9, '#00000055'); if (!up) { A.box(x, y, 62, 88, 9, '#4a3aa0'); A.box(x + 6, y + 6, 50, 76, 6, '#6b55d6'); A.txt('★', x + 31, y + 46, 26, '#4a3aa0'); return; }
      const red = c[1] === 1 || c[1] === 2, col = red ? '#d8344f' : '#1d1433'; A.box(x, y, 62, 88, 9, '#fffdf6');
      A.txt(RK[c[0]], x + 14, y + 18, 17, col, 'center', 1); A.txt(SU[c[1]], x + 14, y + 36, 15, col, 'center', 1); A.txt(SU[c[1]], x + 31, y + 56, 34, col); };
    const row = (h, y, n) => { const w = Math.min(70, 280 / Math.max(1, h.length - 1 || 1)), x0 = 180 - ((h.length - 1) * w + 62) / 2; h.forEach((c, i) => card(x0 + i * w, y, c, i < n)); };
    const BTN = [[30, 400, 140, 60, 'Hit', '#4fc3ff'], [190, 400, 140, 60, 'Stand', '#ffcc33']];
    return {
    frame(t) {
      if (state === 'play' && t > 20000) { state = 'reveal'; doneAt = t; }
      if (state === 'reveal') { shown = 2 + Math.floor((t - doneAt) / 700); if (shown >= dealer.length + 1 && !sent) { sent = true; const [v, x] = settle(); A.done(v, x); A.buzz(outcome.includes('win') || outcome === 'Blackjack!' ? 80 : 30); } }
      const c = A.c; c.fillStyle = '#145c3a'; c.fillRect(0, 0, A.W, A.H); A.dot(180, 250, 230, '#18704a');
      A.txt('Dealer', 180, 26, 16, '#ffffffaa', 'center', 1); row(dealer.slice(0, state === 'play' ? 2 : Math.min(dealer.length, shown)), 40, state === 'play' ? 1 : 99);
      if (state !== 'play') { const sh = dealer.slice(0, Math.min(dealer.length, shown)), d = total(sh); A.txt(d > 21 ? 'Bust ' + d : String(d), 180, 150, 22, d > 21 ? BAD : '#fff'); }
      A.txt('You', 180, 196, 16, '#ffffffaa', 'center', 1); row(me, 210, 99); const m = total(me);
      A.txt(m > 21 ? 'Bust ' + m : (bj(me) ? 'Blackjack!' : String(m)), 180, 330, 26, m > 21 ? BAD : bj(me) ? GOLD : '#fff');
      if (state === 'play') { for (const [x, y, w, h, s, col] of BTN) { A.box(x, y + (press === s ? 3 : 0), w, h, 14, col); A.txt(s, x + w / 2, y + h / 2 + 1 + (press === s ? 3 : 0), 26, '#1d1433'); }
        A.txt(Math.ceil((20000 - t) / 1000) + 's', 180, 480, 14, '#ffffff88', 'center', 1); }
      else if (sent) A.txt(outcome, 180, 410, 36, outcome.includes('win') || outcome === 'Blackjack!' ? GOLD : outcome === 'Push' ? '#fff' : BAD);
      else A.txt('Dealer plays…', 180, 410, 22, '#ffffffcc'); },
    down(x, y, t) { if (state !== 'play') return; const b = BTN.find(([bx, by, w, h]) => x >= bx && x <= bx + w && y >= by && y <= by + h); if (!b) return; press = b[4]; setTimeout(() => press = null, 120); A.buzz(10);
      if (b[4] === 'Hit') { me.push(shoe[mp++]); if (total(me) >= 21) { state = 'reveal'; doneAt = t; } } else { state = 'reveal'; doneAt = t; } },
    end() { if (!sent) { sent = true; const [v, x] = settle(); A.done(v, x); } } }; } },
// 36: a live game, red light green light. The spook's turns are seeded, so he turns at the same moment on every phone.
// Each phone moves its own runner and shares how far along it is; finishing order decides the places.
{ id: 'spook', t: 'Spooky steps', r: 'Hold to creep toward the finish, let go to freeze. When the spook shakes he might turn… or he might be faking! Caught moving and you get spooked backwards!', dur: 40000, lower: true, watch: true,
  make(A) {
    const solo = !A.players || A.players.length === 1, ME = A.me ? A.me.pid : 'me';
    const ps = solo ? [{ pid: ME, n: 'You', col: '#ff6b8b' }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', col: '#4fe0c6', cpu: true }] : A.players.map(p => ({ ...p }));
    const N = ps.length, SPEED = 0.00008, BACK = 0.22, STUN = 900, GRACE = 180, TOP = 120, BOT = 440, mi = Math.max(0, ps.findIndex(p => p.pid === ME));
    // the spook's plan: away (random), shake (warning), watching, and back again
    // about 1 shake in 3 is a fake: he shakes just the same, then settles back without turning
    const plan = []; let tt = 1500; while (tt < 42000) { const away = 1100 + A.rng() * 2600, shake = 450 + A.rng() * 350, look = 1300 + A.rng() * 1000, fake = A.rng() < 0.33;
      plan.push(['away', tt, tt + away]); plan.push(['shake', tt + away, tt + away + shake]);
      if (fake) { plan.push(['fake', tt + away + shake, tt + away + shake + 500]); tt += away + shake + 500; continue; }
      plan.push(['look', tt + away + shake, tt + away + shake + look]); tt += away + shake + look; }
    const phase = t => t < 1500 ? ['away', 0, 1500] : plan.find(p => t >= p[1] && t < p[2]) || ['away', 0, 0];
    const run = ps.map(p => ({ p: 0, hold: false, stun: 0, fin: 0, spooks: 0, spT: -9999, react: 0 }));
    const me = run[mi]; let lastShare = -999, sent = false;
    const laneX = i => 360 / (N + 1) * (i + 1);
    const finish = (r, t) => { r.fin = Math.round(t); r.hold = false; };
    const step = (r, i, t, dt) => { if (r.fin) return; const ph = phase(t);
      if (r.hold && t > r.stun) { r.p = Math.min(1, r.p + SPEED * dt); if (r.p >= 1) { finish(r, t); return; } }
      if (ph[0] === 'look' && t - ph[1] > GRACE && r.hold && t > r.stun) { r.p = Math.max(0, r.p - BACK); r.stun = t + STUN; r.spooks++; r.spT = t; r.hold = false; if (i === mi) A.buzz(250); } };
    const result = t => { if (sent) return; sent = true; if (me.fin) A.done(me.fin, 'Finished in ' + s2(me.fin) + (me.spooks ? ' · spooked ' + me.spooks + (me.spooks === 1 ? ' time' : ' times') : ''));
      else A.done(40000 + Math.round((1 - me.p) * 10000), 'Got ' + Math.round(me.p * 100) + '% of the way'); };
    // scare: { x, k } when he has just caught someone: he leans toward their lane and pulls a scary face at them
    const ghost = (x, y, ph, t, scare) => { const c = A.c, sh = ph[0] === 'shake' ? Math.sin(t / 22) * 5 : 0, lean = scare ? clamp((scare.x - x) * 0.18, -26, 26) * Math.min(1, scare.k * 4) : 0, gx = x + sh + lean, big = scare ? 1 + 0.15 * Math.sin(Math.min(1, scare.k * 3) * Math.PI) : 1;
      if (scare) { c.save(); c.translate(gx, y); c.scale(big, big); c.translate(-gx, -y); }
      c.fillStyle = '#efeaff'; c.beginPath(); c.arc(gx, y, 34, Math.PI, 0); c.lineTo(gx + 34, y + 36);
      for (let k = 0; k < 4; k++) c.quadraticCurveTo(gx + 34 - k * 17 - 8, y + 48, gx + 34 - (k + 1) * 17, y + 36); c.closePath(); c.fill();
      if (scare) { const dx = clamp((scare.x - gx) / 40, -1, 1) * 3; // angry brows, glowing eyes looking at them, a wide jagged mouth
        c.strokeStyle = '#1d1433'; c.lineWidth = 4; c.beginPath(); c.moveTo(gx - 22, y - 18); c.lineTo(gx - 6, y - 10); c.moveTo(gx + 22, y - 18); c.lineTo(gx + 6, y - 10); c.stroke();
        A.dot(gx - 12, y - 3, 7, '#1d1433'); A.dot(gx + 12, y - 3, 7, '#1d1433'); A.dot(gx - 12 + dx, y - 3, 3.5, BAD); A.dot(gx + 12 + dx, y - 3, 3.5, BAD);
        c.fillStyle = '#1d1433'; c.beginPath(); c.ellipse(gx, y + 17, 17, 11, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); for (let k = 0; k < 4; k++) { c.moveTo(gx - 14 + k * 7, y + 8); c.lineTo(gx - 10.5 + k * 7, y + 15); c.lineTo(gx - 7 + k * 7, y + 8); } c.fill();
        c.beginPath(); for (let k = 0; k < 3; k++) { c.moveTo(gx - 10 + k * 7, y + 27); c.lineTo(gx - 6.5 + k * 7, y + 20); c.lineTo(gx - 3 + k * 7, y + 27); } c.fill();
        c.restore(); const bx = clamp(gx + (scare.x < gx ? -62 : 62), 40, 320); A.box(bx - 34, y - 34, 68, 32, 12, '#fff'); A.txt('BOO!', bx, y - 11, 22, BAD); return; }
      if (ph[0] === 'look') { A.dot(gx - 12, y - 4, 9, '#1d1433'); A.dot(gx + 12, y - 4, 9, '#1d1433'); A.dot(gx - 10, y - 6, 3, '#fff'); A.dot(gx + 14, y - 6, 3, '#fff'); A.dot(gx, y + 18, 8, '#1d1433'); }
      else { c.strokeStyle = '#c9bfef'; c.lineWidth = 3; c.beginPath(); c.arc(gx, y - 4, 16, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } // the back of his head
      if (ph[0] === 'shake') A.txt('!', gx + 44, y - 20, 30, GOLD);
      if (ph[0] === 'fake') A.txt('hehe', gx + 50, y - 22, 14, '#c9bfef', 'center', 1); };
    return {
    frame(t, dt) {
      dt = Math.min(dt, 120);
      run.forEach((r, i) => { const p = ps[i];
        if (p.cpu) { const ph = phase(t); if (r.fin) return;
          // robots: walk while he's away, stop when he shakes (after a reaction time), sometimes too slowly
          if (ph[0] === 'away' || ph[0] === 'fake') { r.react = 0; r.hold = true; } else { if (!r.react) r.react = ph[1] + 120 + Math.random() * (ph[0] === 'shake' ? 650 : 200); if (t >= r.react) r.hold = false; } }
        if (i === mi || p.cpu) step(r, i, t, dt); });
      if (!solo) { for (const o of A.others()) { const i = ps.findIndex(p => p.pid === o.pid); if (i < 0 || !o.s) continue; const r = run[i], s = o.s;
          if (s.sp > r.spooks) r.spT = t; r.p = s.p; r.hold = !!s.h; r.fin = s.f || 0; r.spooks = s.sp || 0; }
        if (t - lastShare > 60) { lastShare = t; A.share({ p: Math.round(me.p * 1000) / 1000, h: me.hold && t > me.stun ? 1 : 0, f: me.fin, sp: me.spooks }); } }
      if (me.fin && !sent) result(t);
      // draw
      const c = A.c, ph = phase(t); c.fillStyle = ph[0] === 'look' ? '#2a1238' : '#1f1a3a'; c.fillRect(0, 0, A.W, A.H);
      for (let k = 0; k < 24; k++) for (let j = 0; j < 2; j++) A.box(k * 15, TOP - 8 + j * 8, 15, 8, 0, (k + j) % 2 ? '#ffffff' : '#3a3560'); // checkered finish line
      // the most recent catch (within the last second) gets the spooky face
      let scare = null; run.forEach((r, i) => { const k = (t - r.spT) / 1000; if (k >= 0 && k < 1 && (!scare || k < scare.k)) scare = { x: laneX(i), k }; });
      ghost(180, 52, ph, t, scare);
      run.forEach((r, i) => { const p = ps[i], x = laneX(i), y = BOT - (BOT - TOP) * r.p, spk = t - r.spT < 700;
        c.strokeStyle = '#ffffff14'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, TOP + 10); c.lineTo(x, BOT + 30); c.stroke();
        const bob = r.hold && !r.fin ? Math.sin(t / 70 + i) * 3 : 0, wob = spk ? Math.sin(t / 30) * 6 : 0;
        A.dot(x + wob, y + 4 + bob, 18, '#00000055'); A.dot(x + wob, y + bob, 18, p.col || '#ff6b8b');
        if (i === mi) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x + wob, y + bob, 18, 0, Math.PI * 2); c.stroke(); }
        A.dot(x + wob - 6, y + bob - 4, 4, '#fff'); A.dot(x + wob + 6, y + bob - 4, 4, '#fff'); A.dot(x + wob - 6, y + bob - 4, 2, '#1d1433'); A.dot(x + wob + 6, y + bob - 4, 2, '#1d1433');
        if (spk) { A.dot(x + wob, y + bob + 8, 4, '#1d1433'); A.txt('SPOOKED!', x, y - 28, 14, BAD, 'center', 1); }
        A.txt(r.fin ? '🏁 ' + s1(r.fin) : (i === mi ? 'You' : p.n), x, Math.min(BOT + 40, y + 34), 12, INK, 'center', 1); });
      const msg = me.fin ? 'Finished!' : t < me.stun ? 'Spooked!' : ph[0] === 'look' ? 'FREEZE!' : ph[0] === 'shake' ? 'He\'s turning…?' : ph[0] === 'fake' ? 'Fake out!' : 'Hold to creep!';
      A.txt(msg, 180, 484, 20, ph[0] === 'look' ? BAD : ph[0] === 'shake' ? GOLD : MUTE, 'center', 1); },
    down(x, y, t) { if (!me.fin) me.hold = true; }, up() { me.hold = false; },
    peek() { return { run, phase }; }, // for tests
    end() { result(30000); } }; } },
// 37: live Pong. Team 0 defends the bottom, team 1 the top; each phone turns the court so your team is at the bottom.
// One phone (the first player still here and still sending) runs the ball and shares it; the others draw it moving on from that.
// If that phone goes quiet (screen locked, app in the background, a stuck connection), the next active phone takes the ball over;
// a phone that was frozen first catches up from whoever is running the ball before it runs it again.
// Every phone shares its own paddle. 4 players: 2 v 2 with front and back paddles. 3: 2 v 1, the 1 gets a double paddle. First to 2 wins.
{ id: 'pong', t: 'Pong', r: 'Drag to move your paddle. Keep the ball out of your end! Tap GROW for a longer paddle, but don\'t touch SHRINK. First team to 2 points wins.', dur: 60000,
  make(A) {
    const solo = !A.players || A.players.length === 1, ME = A.me ? A.me.pid : 'me';
    const ps = (solo ? [{ pid: ME, n: 'You', col: '#ff6b8b' }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }] : A.players.map(p => ({ ...p }))).map((p, i) => ({ ...p, i }));
    const N = ps.length, PW = 72, BR = 8, WIN = 2, mi = Math.max(0, ps.findIndex(p => p.pid === ME));
    // teams and paddle spots
    const teamOf = i => N === 3 ? (i < 2 ? 0 : 1) : i % 2, teams = [ps.filter(p => teamOf(p.i) === 0), ps.filter(p => teamOf(p.i) === 1)];
    const lineY = p => { const tm = teamOf(p.i), k = teams[tm].indexOf(p), d = teams[tm].length > 1 ? [436, 468][k] : 452; return tm === 0 ? d : 500 - d; };
    // power-ups: seeded, so they appear at the same time and place on every phone. Grow (green) or shrink (red), for whoever taps first.
    const PU = []; { let tt = 4000; while (tt < 60000) { PU.push({ k: PU.length, t: tt, x: 60 + A.rng() * 240, y: 170 + A.rng() * 160, grow: A.rng() < 0.6 }); tt += 5000 + A.rng() * 3000; } }
    const PU_LIFE = 4000, PU_FOR = 8000, claims = {}, myClaims = [];
    const addClaim = (k, pid, at) => { const c = claims[k] || (claims[k] = {}); if (c[pid] == null || at < c[pid]) c[pid] = at; };
    const winnerOf = k => { const c = claims[k]; if (!c) return null; let w = null; for (const pid in c) if (!w || c[pid] < w.at || (c[pid] === w.at && pid < w.pid)) w = { pid, at: c[pid] }; return w; };
    const mult = (p, t) => { let m = 1; for (const u of PU) { if (u.t > t) break; const w = winnerOf(u.k); if (w && w.pid === p.pid && t >= w.at && t < w.at + PU_FOR) m *= u.grow ? 1.6 : 0.55; } return clamp(m, 0.45, 2.2); };
    const baseW = p => teams[teamOf(p.i)].length === 1 && N === 3 ? PW * 2 : PW;
    let nowT = 0; const wOf = p => baseW(p) * mult(p, nowT);
    const px = ps.map(() => 180), myTeam = teamOf(mi), flip = myTeam === 1;
    let ball = { x: 180, y: 250, vx: 0, vy: 0 }, sc = [0, 0], ph = 'serve', phT = 0, serveTo = A.rng() < 0.5 ? 0 : 1, lastShare = -999, sent = false, hits = 0, lastHit = -1, flash = null, acc = 0, seenT = -1;
    // who runs the ball: the first player who is here and has sent something in the last 0.7 s (at the very start, everyone counts)
    const seen = {}; let stale = false, staleT = 0, lastFrameT = null, wasRun = false;
    const active = (pid, t) => pid === ME ? !stale : seen[pid] ? !seen[pid].st && t - seen[pid].at < 700 : t < 2000; // a phone still catching up doesn't count
    const boss = t => { if (solo) return ME; const here = new Set([ME, ...A.others().filter(o => o.here).map(o => o.pid)]); return (ps.find(p => here.has(p.pid) && active(p.pid, t)) || ps[mi]).pid; };
    // ball physics: walls always; paddles and goals only on the phone running the ball
    const sub = (b, full, t) => { b.x += b.vx * 4; b.y += b.vy * 4; if (b.x < BR) { b.x = BR; b.vx = Math.abs(b.vx); } if (b.x > 360 - BR) { b.x = 360 - BR; b.vx = -Math.abs(b.vx); }
      if (!full) return;
      for (const p of ps) { const ly = lineY(p), down = teamOf(p.i) === 0; if (down ? b.vy <= 0 : b.vy >= 0) continue; const prevY = b.y - b.vy * 4;
        if (down ? (prevY <= ly - BR && b.y > ly - BR) : (prevY >= ly + BR && b.y < ly + BR)) { const w = wOf(p) / 2 + BR + 4, off = b.x - px[p.i];
          if (Math.abs(off) <= w) { const sp = Math.min(0.66, Math.hypot(b.vx, b.vy) * 1.09), ang = clamp(off / w, -1, 1) * 1.0;
            b.vx = Math.sin(ang) * sp; b.vy = (down ? -1 : 1) * Math.cos(ang) * sp; b.y = down ? ly - BR : ly + BR; hits++; lastHit = p.i; flash = { i: p.i, t }; A.buzz(p.i === mi ? 25 : 0); return; } } }
      if (b.y > 520) point(1, t); else if (b.y < -20) point(0, t); };
    const point = (team, t) => { sc[team]++; ph = sc[team] >= WIN ? 'over' : 'serve'; phT = t; serveTo = 1 - team; ball = { x: 180, y: 250, vx: 0, vy: 0 }; hits = 0; };
    const serve = t => { const a = (Math.random() - 0.5) * 0.9, sp = 0.31; ball = { x: 180, y: 250, vx: Math.sin(a) * sp, vy: (serveTo === 0 ? 1 : -1) * Math.cos(a) * sp }; ph = 'play'; phT = t; };
    const finish = () => { if (sent) return; sent = true; const m = sc[myTeam], o = sc[1 - myTeam], won = m > o, tie = m === o, pl = teams[myTeam].length > 1;
      A.done((won ? 1000 : tie ? 500 : 0) + m * 10 - o, (won ? (pl ? 'Your team won ' : 'You won ') : tie ? 'Draw ' : (pl ? 'Your team lost ' : 'You lost ')) + m + '-' + o); };
    const V = (x, y) => flip ? [360 - x, 500 - y] : [x, y]; // to screen
    return {
    frame(t, dt) {
      nowT = t;
      // a long gap between frames means this phone was frozen: follow whoever runs the ball until we've caught up
      if (!solo && lastFrameT != null && t - lastFrameT > 400) { stale = true; staleT = t; } lastFrameT = t;
      if (!solo) for (const o of A.others()) { const v = o.s; if (v && v.hb != null && (!seen[o.pid] || seen[o.pid].hb !== v.hb)) seen[o.pid] = { hb: v.hb, at: t, st: !!v.st }; }
      if (stale && t - staleT > 1500) stale = false; // nobody else is running it: carry on
      const bossNow = boss(t), iRun = bossNow === ME;
      // taking the ball over: if it was already past a paddle on this phone's guess, serve again rather than give a point nobody played
      if (iRun && !wasRun && !solo && ph === 'play' && (ball.y > 425 || ball.y < 75)) { ph = 'serve'; phT = t; ball = { x: 180, y: 250, vx: 0, vy: 0 }; }
      wasRun = iRun;
      // robot paddle (practice): follows the ball, a bit slow and a bit off
      for (const p of ps) if (p.cpu) { for (const u of PU) if (u.grow && t > u.t + 900 && t < u.t + PU_LIFE && !winnerOf(u.k) && Math.random() < 0.002) addClaim(u.k, p.pid, Math.round(t));
        { const goal = ball.x + Math.sin(t / 700) * 22, d = goal - px[p.i]; px[p.i] += clamp(d, -0.3 * dt, 0.3 * dt); px[p.i] = clamp(px[p.i], 20, 340); } }
      if (!solo) for (const o of A.others()) { const p = ps.find(q => q.pid === o.pid); if (!p || !o.s) continue; if (o.s.px != null) px[p.i] = o.s.px; for (const [k, at] of o.s.cl || []) addClaim(k, o.pid, at);
        if (!iRun && o.pid === bossNow && o.s.b && o.s.t !== seenT) { const s = o.s, b = s.b; seenT = s.t; stale = false; sc = s.sc.slice(); if (s.ph !== ph) { ph = s.ph; phT = t; } ball = { x: b[0], y: b[1], vx: b[2], vy: b[3] };
          // move it on by the time since it was sent
          const ahead = clamp(t - s.t, 0, 200); for (let k = 0; k < ahead / 4; k++) sub(ball, false, t); } }
      if (iRun && ph !== 'over' && t > 59200) { ph = 'over'; phT = t; } // stop just before time runs out, so the final score reaches every phone
      if (iRun) { if (ph === 'serve' && t - phT > 1300) serve(t); if (ph === 'play') { acc += Math.min(dt, 100); while (acc >= 4 && ph === 'play') { acc -= 4; sub(ball, true, t); } } }
      else if (ph === 'play') { acc += Math.min(dt, 100); while (acc >= 4) { acc -= 4; sub(ball, false, t); } }
      if (!solo && t - lastShare > 45) { lastShare = t; const o = { px: Math.round(px[mi]), cl: myClaims.slice(-6), hb: Math.round(t), st: stale ? 1 : 0 }; if (iRun) Object.assign(o, { b: [Math.round(ball.x * 10) / 10, Math.round(ball.y * 10) / 10, Math.round(ball.vx * 1e4) / 1e4, Math.round(ball.vy * 1e4) / 1e4], sc, ph, t: Math.round(t) }); A.share(o); }
      if (ph === 'over') finish();
      // draw
      const c = A.c; c.fillStyle = '#10142a'; c.fillRect(0, 0, A.W, A.H);
      c.strokeStyle = '#ffffff22'; c.lineWidth = 3; c.setLineDash([10, 10]); c.beginPath(); c.moveTo(0, 250); c.lineTo(360, 250); c.stroke(); c.setLineDash([]);
      A.box(0, 0, 360, 4, 0, '#ff6b8b55'); A.box(0, 496, 360, 4, 0, '#4fc3ff55');
      A.txt(String(sc[1 - myTeam]), 330, 225, 40, '#ffffff44'); A.txt(String(sc[myTeam]), 330, 300, 40, '#ffffff44');
      for (const p of ps) { const [sx, sy] = V(px[p.i], lineY(p)), w = wOf(p), mine = p.i === mi, ally = teamOf(p.i) === myTeam, hit = flash && flash.i === p.i && t - flash.t < 120;
        A.box(sx - w / 2, sy - 6, w, 12, 6, hit ? '#fff' : p.col || (ally ? '#4fc3ff' : '#ff6b8b'));
        A.txt(mine ? 'You' : p.n, sx, sy + (sy > 250 ? 24 : -14), 11, ally ? INK : MUTE, 'center', 1); }
      for (const u of PU) { if (t < u.t || t > u.t + PU_LIFE || winnerOf(u.k)) continue; const [x, y] = V(u.x, u.y), pulse = 1 + Math.sin(t / 120) * 0.08, fade = t > u.t + PU_LIFE - 800 && Math.floor(t / 100) % 2;
        if (fade) continue; A.dot(x, y, 24 * pulse, u.grow ? '#3ddc84' : '#ff4d6d'); A.dot(x, y, 18 * pulse, u.grow ? '#1f8a50' : '#a3203a');
        A.box(x - 11, y - 3, 22, 6, 3, '#fff'); if (u.grow) A.box(x - 3, y - 11, 6, 22, 3, '#fff'); A.txt(u.grow ? 'GROW' : 'SHRINK', x, y + 38, 11, u.grow ? '#3ddc84' : '#ff4d6d', 'center', 1); }
      for (const u of PU) { const w = winnerOf(u.k); if (w && t - w.at < 900 && t >= w.at) { const p = ps.find(q => q.pid === w.pid); if (!p) continue; const [x, y] = V(px[p.i], lineY(p));
        A.txt((p.i === mi ? 'You' : p.n) + (u.grow ? ' grew!' : ' shrank!'), x, y + (y > 250 ? -22 : 34), 15, u.grow ? '#3ddc84' : '#ff4d6d', 'center', 1); } }
      if (ph === 'play') { const [bx, by] = V(ball.x, ball.y); A.dot(bx, by, BR + 4, '#ffffff22'); A.dot(bx, by, BR, '#fff'); }
      else if (ph === 'serve') { const k = Math.ceil((1300 - (t - phT)) / 433); A.dot(180, 250, BR, '#ffffff88'); if (sc[0] + sc[1] > 0 || t > 200) A.txt(k > 0 ? String(k) : '', 180, 215, 30, GOLD); }
      if (ph === 'over') { const won = sc[myTeam] > sc[1 - myTeam]; A.txt(won ? 'You win!' : 'They win!', 180, 200, 34, won ? GOLD : BAD); }
      if (t < 2500 && ph !== 'over') A.txt(teams[myTeam].length > 1 ? 'Your team: bottom · ' + (lineY(ps[mi]) === 436 || lineY(ps[mi]) === 64 ? 'you\'re in front' : 'you\'re at the back') : 'Drag to move!', 180, 330, 15, MUTE, 'center', 1); },
    down(x, y, t) { const wx = flip ? 360 - x : x, wy = flip ? 500 - y : y;
      const u = PU.find(u => t >= u.t && t <= u.t + PU_LIFE && !winnerOf(u.k) && dist(wx, wy, u.x, u.y) < 34);
      if (u) { const at = Math.round(t); myClaims.push([u.k, at]); addClaim(u.k, ME, at); A.buzz(u.grow ? 20 : 120); if (!solo) { lastShare = -999; } return; }
      px[mi] = clamp(wx, wOf(ps[mi]) / 2, 360 - wOf(ps[mi]) / 2); }, move(x) { px[mi] = clamp(flip ? 360 - x : x, wOf(ps[mi]) / 2, 360 - wOf(ps[mi]) / 2); },
    peek() { return { sc, ph, ball, px, teams: ps.map(p => teamOf(p.i)), lineY: ps.map(lineY), PU, winnerOf, widths: ps.map(wOf) }; }, // for tests
    end() { finish(); } }; } },
// 38: live spaceship duel. Teams like Pong (your team at the bottom of your screen). Each phone flies its own ship and shares
// where it is and the shots it fired; each phone decides whether its own ship got hit, so everyone agrees.
{ id: 'ships', t: 'Star duel', r: 'Drag to fly left and right. Swipe up to fire! Knock out the other side\'s ships before they get yours.', dur: 45000, watch: true,
  make(A) {
    const solo = !A.players || A.players.length === 1, ME = A.me ? A.me.pid : 'me';
    const ps = (solo ? [{ pid: ME, n: 'You', col: '#ff6b8b' }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }] : A.players.map(p => ({ ...p }))).map((p, i) => ({ ...p, i }));
    const N = ps.length, mi = Math.max(0, ps.findIndex(p => p.pid === ME)), BS = 0.42, COOL = 320, INV = 1000, SHIP = 18;
    const teamOf = i => N === 3 ? (i < 2 ? 0 : 1) : i % 2, teams = [ps.filter(p => teamOf(p.i) === 0), ps.filter(p => teamOf(p.i) === 1)];
    const lineY = p => { const tm = teamOf(p.i), k = teams[tm].indexOf(p), d = teams[tm].length > 1 ? [420, 462][k] : 440; return tm === 0 ? d : 500 - d; };
    const myTeam = teamOf(mi), flip = myTeam === 1, V = (x, y) => flip ? [360 - x, 500 - y] : [x, y];
    const startLives = p => N === 3 && teams[teamOf(p.i)].length === 1 ? 5 : 3;
    const sh = ps.map(p => ({ x: 180 + (teams[teamOf(p.i)].indexOf(p) ? 60 : -60) * (teams[teamOf(p.i)].length > 1 ? 1 : 0), tx: 180, lives: startLives(p), inv: 0, hitT: -9999, outT: 0, seen: false, shots: [], n: 0, last: -999, gone: new Set() }));
    const stars = Array.from({ length: 40 }, () => [A.rng() * 360, A.rng() * 500, 0.5 + A.rng() * 1.5]);
    const me = sh[mi], local = p => p.i === mi || p.cpu; let lastShare = -999, sent = false, anchorY = null, robo = { next: 800, goal: 180 }, endAt = null;
    const fire = (p, t) => { const s = sh[p.i]; if (s.lives <= 0 || t - s.last < COOL) return; s.last = t; s.n++; s.shots.push({ n: s.n, x: Math.round(s.x), t0: Math.round(t) }); if (s.shots.length > 8) s.shots.shift(); if (p.i === mi) A.buzz(12); };
    const shotPos = (p, b, t) => { const y0 = lineY(p), dir = teamOf(p.i) === 0 ? -1 : 1; return [b.x, y0 + dir * (SHIP + (t - b.t0) * BS)]; };
    const alive = tm => teams[tm].some(p => sh[p.i].lives > 0);
    const finish = () => { if (sent) return; sent = true; const mine = teams[myTeam].reduce((a, p) => a + Math.max(0, sh[p.i].lives), 0), theirs = teams[1 - myTeam].reduce((a, p) => a + Math.max(0, sh[p.i].lives), 0);
      const won = alive(myTeam) && (!alive(1 - myTeam) || mine > theirs), tie = !won && (alive(myTeam) ? mine === theirs : !alive(1 - myTeam)), pl = teams[myTeam].length > 1;
      A.done((won ? 1000 : tie ? 500 : 0) + Math.max(0, me.lives) * 10, (won ? (pl ? 'Your team won' : 'You won') : tie ? 'Draw' : (pl ? 'Your team lost' : 'You lost')) + ' · ' + Math.max(0, me.lives) + ' lives left'); };
    // classic arcade look: ships are pixel sprites (B body, W white, C cockpit, E engine), 3px per pixel
    const SPR = ['......W......', '.....WBW.....', '.....BBB.....', '....BBCBB....', '.W..BBCBB..W.', '.B.BBBBBBB.B.', 'BBBBBWBWBBBBB', 'BBB.BBBBB.BBB', 'B...BB.BB...B', '....E...E....'], PX = 3;
    const sprite = (x, y, up, col, t) => { const c = A.c, h = SPR.length, w = SPR[0].length;
      for (let r = 0; r < h; r++) for (let k = 0; k < w; k++) { const ch = SPR[r][k]; if (ch === '.') continue; if (ch === 'E' && Math.floor(t / 70) % 2) continue;
        c.fillStyle = ch === 'B' ? col : ch === 'W' ? '#ffffff' : ch === 'C' ? '#7df9ff' : '#ffb13c';
        const ry = up ? r : h - 1 - r; c.fillRect(Math.round(x - w * PX / 2 + k * PX), Math.round(y - h * PX / 2 + ry * PX), PX, PX); } };
    const ship = (x, y, up, col, lives, max, t, s, label) => { const c = A.c, d = up ? -1 : 1;
      if (lives <= 0) { const k = (t - s.outT) / 900; if (k < 1) { for (let q = 0; q < 14; q++) { const a = q * 2.4, r = 6 + k * (30 + (q % 3) * 14), sz = q % 2 ? 6 : 3;
          c.fillStyle = q % 3 === 0 ? '#ffffff' : q % 3 === 1 ? GOLD : '#ff5c2a'; c.globalAlpha = 1 - k; c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), sz, sz); } c.globalAlpha = 1; }
        A.txt(label + ' ✗', x, y + (up ? 30 : -22), 11, MUTE, 'center', 1); return; }
      if (t < s.inv && Math.floor(t / 90) % 2) return;
      sprite(x, y, up, col, t);
      for (let k = 0; k < max; k++) { c.fillStyle = k < lives ? '#ff3c6e' : '#ffffff22'; c.fillRect(Math.round(x - (max - 1) * 4.5 + k * 9 - 3), Math.round(y - d * 24 - 3), 6, 6); }
      A.txt(label, x, y + (up ? 34 : -32), 11, INK, 'center', 1); };
    return {
    frame(t, dt) {
      // other phones' ships and shots
      if (!solo) for (const o of A.others()) { const p = ps.find(q => q.pid === o.pid); if (!p) continue; const s = sh[p.i];
        if (!o.here && s.lives > 0) { s.lives = 0; s.outT = t; continue; } if (!o.s) continue; s.seen = true; if (o.s.x != null) s.tx = o.s.x; s.shots = o.s.sh || [];
        if (o.s.l != null && o.s.l < s.lives) { s.lives = o.s.l; s.hitT = t; s.inv = t + INV; if (s.lives <= 0) s.outT = t; }
        for (const g of o.s.g || []) sh[ps.findIndex(q => q.pid === g[0])]?.gone.add(g[1]); } // shots that hit them stop for everyone
      // move: my ship toward my finger, robots on their own
      for (const p of ps) { const s = sh[p.i]; if (s.lives <= 0) continue;
        if (p.cpu) { if (t > robo.next) { robo.goal = 30 + Math.random() * 300; robo.next = t + 500 + Math.random() * 900; } s.tx = robo.goal;
          const foe = sh[mi]; if (foe.lives > 0 && Math.abs(foe.x - s.x) < 40 && Math.random() < 0.05) fire(p, t); }
        const d = s.tx - s.x, sp = local(p) ? 0.5 : 1.2; s.x += clamp(d, -sp * dt, sp * dt); s.x = clamp(s.x, 20, 340); }
      // my ship (and robots): was it hit by an enemy shot?
      const hits = [];
      for (const p of ps) { if (!local(p)) continue; const s = sh[p.i]; if (s.lives <= 0 || t < s.inv) continue; const sy = lineY(p);
        for (const q of ps) { if (teamOf(q.i) === teamOf(p.i)) continue; for (const b of sh[q.i].shots) { if (sh[q.i].gone.has(b.n) || t < b.t0) continue; const [bx, by] = shotPos(q, b, t);
          if (Math.abs(bx - s.x) < 18 && Math.abs(by - sy) < 14) { s.lives--; s.hitT = t; s.inv = t + INV; sh[q.i].gone.add(b.n); hits.push([q.pid, b.n]); A.buzz(p.i === mi ? 200 : 0); if (s.lives <= 0) s.outT = t; break; } } if (t < s.inv) break; } }
      if (hits.length) me.g = [...(me.g || []), ...hits].slice(-10);
      if (!solo && t - lastShare > 50) { lastShare = t; A.share({ x: Math.round(me.x), sh: me.shots.filter(b => t - b.t0 < 1600), l: me.lives, g: me.g || [] }); }
      // when a side is wiped out, wait a moment for any last hit still on its way from another phone
      if (!alive(0) || !alive(1)) { if (endAt == null) endAt = t + 1200; if (t >= endAt) finish(); }
      // draw
      const c = A.c; c.fillStyle = '#070816'; c.fillRect(0, 0, A.W, A.H);
      for (const s of stars) { const y = (s[1] + t * 0.02 * s[2]) % 500, sz = s[2] > 1.4 ? 2 : 1; c.fillStyle = s[2] > 1.7 && Math.floor(t / 300 + s[0]) % 4 === 0 ? '#ffe066' : '#ffffffaa'; c.fillRect(Math.round(s[0]), Math.round(flip ? 500 - y : y), sz, sz); }
      for (const p of ps) { const s = sh[p.i]; for (const b of s.shots) { if (s.gone.has(b.n) || t < b.t0) continue; const [wx, wy] = shotPos(p, b, t); if (wy < -10 || wy > 510) continue; const [x, y] = V(wx, wy);
        c.fillStyle = teamOf(p.i) === myTeam ? '#7df9ff' : '#ff3c6e'; c.fillRect(Math.round(x) - 1, Math.round(y) - 6, 3, 12); c.fillStyle = '#ffffff'; c.fillRect(Math.round(x) - 1, Math.round(y) + (teamOf(p.i) === myTeam ? -6 : 3), 3, 3); } }
      for (const p of ps) { const s = sh[p.i]; if (!solo && !local(p) && !s.seen) continue; const [x, y] = V(s.x, lineY(p)); const up = teamOf(p.i) === myTeam;
        if (t - s.hitT < 250 && s.lives > 0) { c.fillStyle = '#ffffff55'; c.fillRect(x - 24, y - 18, 48, 36); } ship(x, y, up, p.col || (up ? '#4fc3ff' : '#ff6b8b'), s.lives, startLives(p), t, s, p.i === mi ? 'You' : p.n); }
      if (t < 2500) A.txt('Swipe up to fire!', 180, 260, 20, GOLD);
      if (sent) { const d = !alive(0) && !alive(1); A.txt(d ? 'Both wiped out!' : alive(myTeam) ? 'Victory!' : 'Defeated', 180, 230, 32, d ? INK : alive(myTeam) ? GOLD : BAD); } },
    down(x, y) { anchorY = y; me.tx = flip ? 360 - x : x; },
    move(x, y, t) { me.tx = flip ? 360 - x : x; if (anchorY == null) anchorY = y; if (y > anchorY) anchorY = y; else if (anchorY - y > 36) { fire(ps[mi], t); anchorY = y; } },
    up(x, y, t) { if (anchorY != null && anchorY - y > 25) fire(ps[mi], t); anchorY = null; },
    peek() { return { sh, teams: ps.map(p => teamOf(p.i)), lineY: ps.map(lineY) }; }, // for tests
    end() { finish(); } }; } },
// 39: downhill bike. A side view of one long road down a mountain with a speed bump partway, and your handlebars below, front brake on the right, rear on the left.
// Pull a lever back (drag down) to brake. Too much front: you go over the bars. Too much rear: the back wheel locks and you skid out.
// Your time is when you come to a stop in the gravel at the bottom: brake late to be quick, but too late and you hit the wall.
// Everyone rides the same seeded hill; others show as ghosts.
{ id: 'bike', t: 'Downhill', r: 'Bomb down the hill and stop in the gravel at the bottom, as quick as you can! Pull the brake levers back with a finger on each. Slow down for the speed bump. Too much front brake flips you, too much back brake skids you, too late and you hit the wall!', dur: 45000, lower: true, watch: true, multi: true,
  make(A) {
    const PX = 5, TH = 0.17, SCN = 330, KMH = 3.6, F_MAX = 10, R_MAX = 6, F_SAFE = 0.62, R_LOCK = 0.58, DRAG = 0.0075;
    // the hill: about 350 m in four stretches of different steepness, then a flat gravel stop zone and a wall
    const fin = 360 + A.rng() * 40, wall = fin + 45, slope = [0, 1, 2, 3].map(() => 2.4 + A.rng() * 1.2), turns = [];
    // one speed bump partway down, with a speed limit: over it too fast and you're thrown off
    const bump = { s: 140 + A.rng() * 40, max: [20, 25, 30][A.rng() * 3 | 0] }; let bumped = false;
    const slopeAt = x => slope[Math.min(3, x / (fin / 4) | 0)];
    const trees = Array.from({ length: 18 }, () => [A.rng() * 700, 30 + A.rng() * 40, A.rng()]);
    let s = 0, v = 0, sec = 0, pitch = 0, skid = 0, crash = null, finT = 0, stopT = 0, simT = 0, front = 0, rear = 0, lastShare = -999, flash = null, marks = [], ended = false, result = null, sent = false;
    const fingers = new Map(); // pointer id -> { lever: 'f' | 'r', y0 }
    const others = A.players && A.players.length > 1;
    const dir = () => sec % 2 ? -1 : 1;
    // the result waits until the crash (or the stop) has played out, then goes in
    const report = (val, txt, at) => { if (ended) return; ended = true; result = { val, txt, at }; };
    const send = () => { if (result && !sent) { sent = true; A.done(result.val, result.txt); } };
    const wreck = (type, msg, t) => { if (crash) return; crash = { type, msg, t, s, v }; v = 0; A.buzz(200); report(null, msg, t + 2400); };
    function step(dt, t) { // dt in seconds
      const sl = finT ? 0 : slopeAt(s), fb = F_MAX * front, rb = R_MAX * Math.min(rear, R_LOCK);
      v = Math.max(0, v + (sl - DRAG * v * v - (v > 0.05 ? fb + rb : 0)) * dt); if (finT && v < 0.05 && front + rear > 0.05) v = 0;
      s += v * dt;
      if (front > F_SAFE && v > 1.5) pitch += (front - F_SAFE) * 7 * dt * (0.6 + v / 25); else pitch = Math.max(0, pitch - 1.5 * dt);
      if (rear > R_LOCK && v > 1.5) { skid += (rear - R_LOCK) * 6 * dt * (0.5 + v / 20); if (Math.random() < 0.5) marks.push([s, sec]); } else skid = Math.max(0, skid - 1.5 * dt);
      if (pitch >= 1) return wreck('flip', 'Over the bars!', t);
      if (skid >= 1) return wreck('skid', 'Skidded out!', t);
      if (!bumped && s >= bump.s) { bumped = true; if (v * KMH > bump.max + 0.5) { s = bump.s; return wreck('bump', 'Too fast over the bump!', t); } flash = { t, txt: 'Over the bump!' }; A.buzz(25); }
      if (!finT && s >= fin) finT = t;
      if (s >= wall) { s = wall; if (v * KMH > 8) return wreck('wall', 'Hit the wall!', t); v = 0; }
      // stopped in the gravel: that's your time
      if (finT && v === 0 && !ended) { stopT = t; report(Math.round(t), 'Stopped in ' + s2(t), t + 1800); flash = { t, txt: 'Stopped in ' + s2(t) + '!' }; A.buzz([40, 60, 40]); }
    }
    // ---- drawing ----
    const c = A.c, BX = 90, BY = 190;
    const X = lx => dir() > 0 ? lx : 360 - lx;                 // local x (road always runs to the right) to screen x
    const at = ds => [BX + ds * PX * Math.cos(TH), BY + ds * PX * Math.sin(TH)];
    function bikeShape(x, y, alpha, col, t, me) {
      c.save(); c.globalAlpha = alpha; c.translate(X(x), y); c.scale(dir(), 1); c.rotate(TH);
      if (me) { const wob = skid > 0.05 ? Math.sin(t / 25) * skid * 0.08 : 0; c.translate(15, 0); c.rotate(-pitch * 0.75 + wob); c.translate(-15, 0); }
      const wheel = wx => { c.strokeStyle = '#1d1433'; c.lineWidth = 3.5; c.beginPath(); c.arc(wx, -9, 8.5, 0, Math.PI * 2); c.stroke(); c.strokeStyle = '#8a7bb8'; c.lineWidth = 1; c.beginPath(); c.arc(wx, -9, 5, 0, Math.PI * 2); c.stroke(); };
      wheel(-15); wheel(15);
      c.strokeStyle = col; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-15, -9); c.lineTo(-3, -9); c.lineTo(9, -22); c.lineTo(-6, -22); c.lineTo(-3, -9); c.moveTo(-6, -22); c.lineTo(-15, -9); c.moveTo(9, -22); c.lineTo(15, -9); c.moveTo(9, -22); c.lineTo(10, -28); c.lineTo(14, -29); c.stroke();
      // the rider
      c.strokeStyle = '#2c2150'; c.lineWidth = 4; c.beginPath(); c.moveTo(-6, -25); c.lineTo(2, -36); c.lineTo(12, -30); c.moveTo(-6, -25); c.lineTo(0, -15); c.stroke();
      c.fillStyle = col; c.beginPath(); c.arc(4, -42, 5.5, Math.PI, 0); c.fill(); c.fillStyle = '#f2d0a4'; c.beginPath(); c.arc(5, -40, 3.5, 0, Math.PI); c.fill();
      c.restore(); c.globalAlpha = 1; }
    function scene(t) {
      let g = c.createLinearGradient(0, 0, 0, SCN); g.addColorStop(0, '#5b7fd6'); g.addColorStop(1, '#bfe0f5'); c.fillStyle = g; c.fillRect(0, 0, 360, SCN);
      // far mountains, sliding a little as you ride
      c.fillStyle = '#8aa6c9'; c.beginPath(); c.moveTo(0, 170); for (let x = 0; x <= 360; x += 30) { const k = x + s * 0.6 * dir(); c.lineTo(x, 120 + Math.sin(k / 70) * 26 + Math.sin(k / 23) * 9); } c.lineTo(360, SCN); c.lineTo(0, SCN); c.fill();
      // the hillside and the road
      const p0 = at(-40), p1 = at(80); c.fillStyle = '#5e8f4a'; c.beginPath(); c.moveTo(X(p0[0]), p0[1]); c.lineTo(X(p1[0]), p1[1]); c.lineTo(X(p1[0]), SCN); c.lineTo(X(p0[0]), SCN); c.fill();
      for (const tr of trees) { const ds = ((tr[0] - s * 2) % 700 + 700) % 700 - 120, q = at(ds / 2); c.fillStyle = tr[2] < 0.5 ? '#3f6e3a' : '#4d7f3f'; c.beginPath(); c.moveTo(X(q[0]), q[1] + 18 + tr[1] * 0.3); c.lineTo(X(q[0] - 9), q[1] + 40 + tr[1]); c.lineTo(X(q[0] + 9), q[1] + 40 + tr[1]); c.fill(); }
      c.strokeStyle = '#4a4a55'; c.lineWidth = 7; c.beginPath(); c.moveTo(X(p0[0]), p0[1]); c.lineTo(X(p1[0]), p1[1]); c.stroke();
      c.strokeStyle = '#ffffffaa'; c.lineWidth = 1.5; c.setLineDash([8, 10]); c.lineDashOffset = s * PX * dir(); c.beginPath(); c.moveTo(X(p0[0]), p0[1] - 1); c.lineTo(X(p1[0]), p1[1] - 1); c.stroke(); c.setLineDash([]);
      // marker posts every 10 m
      for (let m = Math.ceil((s - 20) / 10) * 10; m < s + 80; m += 10) { const q = at(m - s); c.fillStyle = '#ffffffcc'; c.fillRect(X(q[0]) - 1, q[1] - 14, 2, 10); }
      // skid marks
      c.strokeStyle = '#1d1433aa'; c.lineWidth = 2.5; for (const mk of marks) if (mk[1] === sec) { const q = at(mk[0] - s - 3); c.beginPath(); c.moveTo(X(q[0]) - 2, q[1] - 2); c.lineTo(X(q[0]) + 2, q[1] - 2); c.stroke(); }
      // the speed bump and its speed limit sign
      if (Math.abs(bump.s - s) < 90) { const q = at(bump.s - s), sg = at(bump.s - s - 12);
        c.save(); c.translate(X(q[0]), q[1] - 3); c.scale(dir(), 1); c.rotate(TH); c.beginPath(); c.ellipse(0, 0, 14, 8, 0, Math.PI, 0); c.closePath(); c.save(); c.clip(); for (let k = -4; k < 4; k++) { c.fillStyle = k % 2 ? '#1d1433' : GOLD; c.beginPath(); c.moveTo(k * 5, 0); c.lineTo(k * 5 + 5, -9); c.lineTo(k * 5 + 10, -9); c.lineTo(k * 5 + 5, 0); c.fill(); } c.restore(); c.restore();
        c.fillStyle = '#ddd'; c.fillRect(X(sg[0]) - 1, sg[1] - 40, 2, 38); A.dot(X(sg[0]), sg[1] - 48, 13, '#fff'); c.strokeStyle = BAD; c.lineWidth = 3; c.beginPath(); c.arc(X(sg[0]), sg[1] - 48, 11, 0, Math.PI * 2); c.stroke();
        A.txt(String(bump.max), X(sg[0]), sg[1] - 47, 13, '#1d1433'); A.box(X(sg[0]) - 14, sg[1] - 30, 28, 11, 3, GOLD); A.txt('BUMP', X(sg[0]), sg[1] - 24, 8, '#1d1433', 'center', 1); }
      // the gravel stop zone and the wall
      if (fin - s < 120) { const q = at(fin - s), w = at(wall - s), gq = at(fin - s);
        c.strokeStyle = '#c9b58a'; c.lineWidth = 7; c.beginPath(); c.moveTo(X(gq[0]), gq[1]); c.lineTo(X(w[0]), w[1]); c.stroke();
        for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? '#1d1433' : '#fff'; c.fillRect(X(q[0]) - 2, q[1] - 46 + k * 7, 4, 7); }
        c.fillStyle = '#fff'; c.fillRect(X(q[0]) - 1, q[1] - 52, 2, 52); A.txt('STOP ZONE', X(q[0]) + 6, q[1] - 60, 12, INK);
        c.fillStyle = '#a5523a'; c.fillRect(X(w[0] + 4) - 8, w[1] - 40, 16, 44); A.dot(X(w[0]) , w[1] - 6, 7, '#e8c46a'); A.dot(X(w[0]) , w[1] - 18, 7, '#e8c46a'); }
      // ghosts of the other riders on the same stretch
      if (others) for (const o of A.others()) { const sh = o.s; if (!sh || sh.sec !== sec || Math.abs(sh.s - s) > 70) continue; const q = at(sh.s - s);
        if (sh.st === 'x') { A.txt('✗', X(q[0]), q[1] - 20, 18, o.col); continue; } bikeShape(q[0], q[1], 0.35, o.col, t, false); A.txt(o.n, X(q[0]), q[1] - 58, 11, o.col, 'center', 1); }
      // you
      if (crash) { const k = clamp((t - crash.t) / 700, 0, 1), q = at(0);
        c.save(); c.translate(X(q[0]), q[1]); c.scale(dir(), 1); c.rotate(TH + (crash.type === 'flip' || crash.type === 'bump' ? -1.4 : crash.type === 'skid' ? 1.3 : 0.6) * k);
        c.strokeStyle = '#4fc3ff'; c.lineWidth = 3; c.beginPath(); c.arc(-12, -9, 8.5, 0, Math.PI * 2); c.arc(18, -9, 8.5, 0, Math.PI * 2); c.stroke(); c.restore();
        const rx = X(q[0] + (crash.type === 'wall' ? 4 : 10 + k * (crash.type === 'bump' ? 60 : 34))), ry = q[1] - 30 + 26 * k + Math.sin(k * Math.PI) * (crash.type === 'bump' ? -70 : -30);
        c.save(); c.translate(rx, ry); c.rotate(k * 7 * dir()); c.fillStyle = '#2c2150'; c.fillRect(-4, -8, 8, 16); A.dot(0, -12, 6, '#4fc3ff'); c.restore();
        A.dot(X(q[0] + 4), q[1] - 20, 22 * (1 - k), '#ffcc3388');
      } else { bikeShape(BX, BY, 1, '#4fc3ff', t, true);
        if (skid > 0.05) for (let k = 0; k < 3; k++) A.dot(X(BX - 16 - k * 7 - Math.random() * 4), BY - 6 - k * 4, 3 + k * 2 + skid * 3, 'rgba(230,230,230,' + (0.5 * skid) + ')'); }
      // speed, time and what's next
      const kmh = Math.round(v * KMH);
      A.box(8, 8, 112, 50, 12, '#1d1433cc'); A.txt(String(kmh), 52, 32, 30, !bumped && kmh > bump.max ? BAD : INK, 'center'); A.txt('km/h', 96, 36, 12, MUTE, 'center', 1);
      A.box(250, 8, 102, 30, 10, '#1d1433cc'); A.txt(s1(stopT || t), 301, 24, 18, INK);
      if (!crash && !bumped) { A.box(126, 8, 118, 50, 12, '#1d1433cc'); A.txt('Speed bump in ' + Math.max(0, Math.round(bump.s - s)) + ' m', 185, 24, 12, INK, 'center', 1); A.txt('max ' + bump.max + ' km/h', 185, 43, 14, kmh > bump.max ? BAD : GOLD, 'center', 1); }
      else if (!crash && !stopT) { A.box(126, 8, 118, 50, 12, '#1d1433cc'); A.txt(finT ? 'STOP before' : 'Gravel in ' + Math.max(0, Math.round(fin - s)) + ' m', 185, 24, 12, INK, 'center', 1); A.txt(finT ? 'the wall!' : 'wall ' + Math.round(wall - s) + ' m', 185, 43, 14, GOLD, 'center', 1); }
      if (flash && t - flash.t < 1200) A.txt(flash.txt, 180, 96, 26, OK);
      if (crash) { A.box(40, 80, 280, 56, 14, '#1d1433dd'); A.txt(crash.msg, 180, 108, 28, BAD); }
      if (!crash && pitch > 0.3) A.txt('Back wheel lifting!', 180, 290, 16, pitch > 0.65 ? BAD : GOLD);
      if (!crash && skid > 0.3) A.txt('Back wheel skidding!', 180, 310, 16, skid > 0.65 ? BAD : GOLD);
      // everyone's progress
      if (others) { c.fillStyle = '#ffffff55'; c.fillRect(20, 322, 320, 2); for (const o of A.others()) if (o.s) A.dot(20 + 320 * clamp(o.s.p, 0, 1), 323, 5, o.col); A.dot(20 + 320 * clamp(prog(), 0, 1), 323, 6, '#4fc3ff'); }
    }
    const prog = () => s / wall;
    // the handlebars, seen from the saddle: grips at each end, a lever in front of each, pulled back toward you
    function bars() {
      c.fillStyle = '#17112b'; c.fillRect(0, SCN, 360, 500 - SCN);
      c.strokeStyle = '#3a3a44'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(30, 430); c.quadraticCurveTo(180, 404, 330, 430); c.stroke();
      A.box(162, 404, 36, 40, 8, '#2a2a33'); A.txt(Math.round(v * KMH) + '', 180, 424, 14, INK);
      for (const [side, x0, label, val, lim] of [['r', 20, 'REAR', rear, R_LOCK], ['f', 220, 'FRONT', front, F_SAFE]]) {
        A.box(x0, 418, 120, 26, 13, '#111'); // grip
        const over = val > lim, col = val <= lim * 0.85 ? OK : over ? BAD : GOLD;
        // the lever sits in front of the grip and comes back as you pull
        const ly = 370 + val * 40, lx0 = side === 'r' ? x0 + 112 : x0 + 8, lx1 = side === 'r' ? x0 + 6 : x0 + 114;
        c.strokeStyle = '#9aa0aa'; c.lineWidth = 7; c.beginPath(); c.moveTo(lx0, 424); c.lineTo(lx0, ly); c.lineTo(lx1, ly + 6); c.stroke();
        c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(lx0, ly); c.lineTo(lx1, ly + 6); c.stroke();
        // how hard: a gauge with the danger line
        A.box(x0, 458, 120, 10, 5, PANEL); A.box(x0, 458, 120 * val, 10, 5, col); c.fillStyle = INK; c.fillRect(x0 + 120 * lim, 454, 2, 18);
        A.txt(label + (over ? (side === 'f' ? ' · flipping!' : ' · locked!') : ''), x0 + 60, 485, 13, over ? BAD : MUTE, 'center', 1); }
      A.txt('pull ↓', 180, 470, 12, MUTE, 'center', 1);
    }
    function setPull(id, y) { const f = fingers.get(id); if (!f) return; const k = clamp((y - f.y0) / 70, 0, 1); f.k = k;
      front = 0; rear = 0; for (const g of fingers.values()) { if (g.lever === 'f') front = Math.max(front, g.k || 0); else rear = Math.max(rear, g.k || 0); } }
    const grab = (id, x, y) => { if (y < SCN) return; fingers.set(id, { lever: x >= 180 ? 'f' : 'r', y0: y, k: 0 }); };
    return {
      frame(t, dt) {
        // the ride follows the round's clock, so a slow phone doesn't ride slower than its timer
        if (!crash && !(finT && v === 0)) { while (simT + 4 <= t && t - simT < 1000) { simT += 4; step(0.004, simT); if (crash) break; } simT = Math.max(simT, t - 4); }
        if (others && t - lastShare > 100) { lastShare = t; A.share({ s: Math.round(s * 10) / 10, sec, p: Math.round(prog() * 1000) / 1000, st: crash ? 'x' : finT ? 'f' : '' }); }
        scene(t); bars();
        if (result && t >= result.at) send();
      },
      down(x, y, t, id) { grab(id ?? 0, x, y); },
      move(x, y, t, id) { id = id ?? 0; if (!fingers.has(id)) grab(id, x, y); setPull(id, y); },  // a finger already resting on a lever when the round starts
      up(x, y, t, id) { fingers.delete(id ?? 0); setPull(-1, 0); front = 0; rear = 0; for (const g of fingers.values()) { if (g.lever === 'f') front = Math.max(front, g.k || 0); else rear = Math.max(rear, g.k || 0); } },
      peek() { return { s, v, sec, pitch, skid, crash, finT, stopT, bump, bumped, turns, fin, wall, front, rear }; }, // for tests
      end() { if (!ended) report(null, finT ? 'Didn\'t stop in time' : 'Didn\'t reach the bottom', 0); send(); } }; } },
// 40: musical chairs. Everyone walks round a ring of chairs (one fewer than players) while the music plays.
// When it stops, tap a chair: your avatar runs to it, and whoever gets there first sits. No chair: you're out.
// Sometimes the music only pauses: tap then and you're frozen for a moment. The schedule is seeded, so the music stops at
// the same moment on every phone; each phone shares its tap, and every phone works out the same seating from the taps.
{ id: 'chairs', t: 'Musical chairs', r: 'Walk round while the music plays. When it stops, tap a chair to run and sit in it! No chair and you\'re out. Careful: sometimes it only pauses, and tapping too early freezes you.', dur: 42000, watch: true,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', col: '#4fe0c6', cpu: true }, { pid: '~r3', n: 'Pip', col: '#ffcc33', cpu: true }]
      : A.players.map(p => ({ ...p }));
    const CX = 180, CY = 262, RW = 138, RC = 66, RUN = 0.3, STUN = 1300, PAUSE = 700, TAP_FOR = 2200, RESOLVE = 2900, BREAK = 1900, WALK = 0.0009;
    // the whole music schedule, the same on every phone
    const rounds = []; let at = 700;
    for (let k = 0; k < ps.length - 1; k++) { const len = 3800 + A.rng() * 4200, nf = A.rng() < 0.75 ? 1 + (A.rng() < 0.35 ? 1 : 0) : 0, fakes = [];
      for (let i = 0; i < nf; i++) { const f = at + 1300 + A.rng() * Math.max(0, len - 2600 - PAUSE); if (fakes.every(g => Math.abs(g - f) > PAUSE + 600)) fakes.push(f); }
      rounds.push({ start: at, stop: at + len, fakes, rot: A.rng() * Math.PI * 2, resolve: at + len + RESOLVE }); at = at + len + RESOLVE + BREAK; }
    const playing = t => rounds.some(r => t >= r.start && t < r.stop && !r.fakes.some(f => t >= f && t < f + PAUSE));
    const roundAt = t => { for (let k = rounds.length - 1; k >= 0; k--) if (t >= rounds[k].start) return k; return 0; };
    // how long the music has played up to t (everyone walks only while it plays)
    const played = t => { let ms = 0; for (const r of rounds) { const a = r.start, b = Math.min(t, r.stop); if (b <= a) continue; ms += b - a; for (const f of r.fakes) ms -= Math.max(0, Math.min(b, f + PAUSE) - Math.max(a, f)); } return ms; };
    const base = Object.fromEntries(ps.map((p, i) => [p.pid, -Math.PI / 2 + i * Math.PI * 2 / ps.length]));
    const walkPos = (pid, t) => { const a = base[pid] + played(t) * WALK; return [CX + Math.cos(a) * RW, CY + Math.sin(a) * RW]; };
    const st = Object.fromEntries(ps.map(p => [p.pid, { out: -1, seat: -1 }]));  // out: the round they went out in
    let alive = ps.map(p => p.pid), k0 = -1, chairs = [], claims = {}, stunUntil = 0, mine = null, msg = null, done = false, lastShare = -999, robotPlan = {}, resolved = -1, outFlash = [];
    const nameOf = pid => pid === ME ? 'You' : ps.find(p => p.pid === pid)?.n || '?';
    const finish = (pid, k) => { if (pid !== ME || done) return; done = true; const n = ps.length;
      if (st[ME].out < 0) { A.buzz([60, 60, 60]); A.done(n, 'Won musical chairs!'); } else { A.buzz(300); A.done(st[ME].out + 1, 'Out in round ' + (st[ME].out + 1)); } };
    const setupRound = k => { k0 = k; const r = rounds[k], n = Math.max(1, alive.length - 1);
      chairs = Array.from({ length: n }, (_, i) => { const a = r.rot + i * Math.PI * 2 / n; return { x: CX + Math.cos(a) * RC, y: CY + Math.sin(a) * RC, a }; });
      claims = {}; mine = null; robotPlan = {};
      for (const p of ps) if (p.cpu && alive.includes(p.pid)) { const early = r.fakes.length && Math.random() < 0.2;
        robotPlan[p.pid] = { tap: Math.max(r.stop + 230 + Math.random() * 520, early ? r.fakes[0] + 250 + STUN : 0), early }; } };
    const arrival = (pid, chair, tap) => { const r = rounds[k0], [x, y] = walkPos(pid, r.stop), c = chairs[chair]; return tap + dist(x, y, c.x, c.y) / RUN; };
    const takenBy = (chair, t) => { let best = null; for (const pid in claims) { const q = claims[pid]; if (q.c === chair && q.arr <= t && (!best || q.arr < best.arr)) best = q; } return best; };
    function claim(pid, chair, tap) { if (claims[pid] || !alive.includes(pid)) return; claims[pid] = { pid, c: chair, tap, arr: arrival(pid, chair, tap) }; }
    // seat everyone: earliest to arrive gets the chair (ties: smaller id). The same answer on every phone.
    function resolve(k, t) { resolved = k; const seated = new Set(), used = new Set();
      for (const q of Object.values(claims).sort((a, b) => a.arr - b.arr || (a.pid < b.pid ? -1 : 1))) { if (used.has(q.c) || seated.has(q.pid)) continue; used.add(q.c); seated.add(q.pid); st[q.pid].seat = q.c; }
      const outs = alive.filter(pid => !seated.has(pid)); for (const pid of outs) st[pid].out = k; outFlash = outs.map(pid => ({ pid, t }));
      alive = alive.filter(pid => seated.has(pid));
      if (outs.includes(ME)) finish(ME, k); else if (alive.length <= 1 && alive[0] === ME) finish(ME, k); }
    // a little tune, while the music plays
    const NOTES = [523, 659, 784, 659, 587, 698, 880, 698, 523, 784, 659, 523];
    let ni = 0, nextNote = 0;
    function tune(t) { if (!playing(t) || t < nextNote) return; nextNote = t + 230; beep(NOTES[ni++ % NOTES.length], 0.16); }
    function person(x, y, p, alpha, ring) { const c = A.c, col = p.col || '#ff6b8b'; c.globalAlpha = alpha; A.dot(x, y, 17, col);
      if (ring) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 17, 0, Math.PI * 2); c.stroke(); }
      A.dot(x - 6, y - 4, 4, '#fff'); A.dot(x + 6, y - 4, 4, '#fff'); A.dot(x - 5.5, y - 3.5, 2, '#1d1433'); A.dot(x + 6.5, y - 3.5, 2, '#1d1433'); A.box(x - 5, y + 6, 10, 3, 2, '#1d1433');
      A.txt(p.pid === ME ? 'You' : p.n, x, y + 28, 12, INK, 'center', 1); c.globalAlpha = 1; }
    function chairShape(ch, sat) { const c = A.c; c.save(); c.translate(ch.x, ch.y); c.rotate(ch.a + Math.PI / 2);
      A.box(-13, -11, 26, 22, 5, sat ? '#8a6a4a' : '#c9925a'); A.box(-15, 8, 30, 7, 3, '#7a5534'); c.restore(); }
    return {
    frame(t, dt) {
      const k = roundAt(t), r = rounds[k];
      if (k !== k0 && alive.length > 1) setupRound(k);
      tune(t);
      // robots tap when they've planned to, on the nearest chair nobody has reached yet
      if (r && k === k0) for (const pid in robotPlan) { const pl = robotPlan[pid]; if (pl.done || t < pl.tap) continue; pl.done = true;
        const [x, y] = walkPos(pid, r.stop); const free = chairs.map((ch, i) => i).filter(i => !takenBy(i, t)).sort((a, b) => dist(x, y, chairs[a].x, chairs[a].y) - dist(x, y, chairs[b].x, chairs[b].y));
        if (free.length) claim(pid, free[Math.random() < 0.8 ? 0 : free.length - 1], t); }
      // everyone else's taps, from their phones
      if (!solo && k === k0) for (const o of A.others()) { const s = o.s; if (s && s.r === k && s.c != null && !claims[o.pid]) claim(o.pid, s.c, s.tap); }
      if (mine && t - lastShare > 150) { lastShare = t; A.share({ r: k0, c: mine.c, tap: mine.tap }); }
      if (r && k === k0 && resolved < k && t >= r.resolve) resolve(k, t);
      // ---- draw ----
      const c = A.c; c.fillStyle = '#2a1f4c'; c.fillRect(0, 0, 360, 500);
      A.dot(CX, CY, RW + 26, '#33275e'); A.dot(CX, CY, RW - 26, '#2a1f4c');
      const on = playing(t);
      // the boombox and its notes
      A.box(CX - 22, CY - 13, 44, 26, 6, '#1d1433'); A.dot(CX - 10, CY, 8, on ? '#ff6b8b' : '#55507a'); A.dot(CX + 10, CY, 8, on ? '#ff6b8b' : '#55507a');
      if (on) for (let i = 0; i < 3; i++) { const q = ((t / 900) + i / 3) % 1; c.globalAlpha = 1 - q; A.txt(i % 2 ? '♫' : '♪', CX - 20 + i * 20 + Math.sin(t / 200 + i) * 6, CY - 24 - q * 40, 22, GOLD); c.globalAlpha = 1; }
      const seatedNow = new Set();
      if (alive.length > 1 || resolved === k0) for (let i = 0; i < chairs.length; i++) { const tb = takenBy(i, t); chairShape(chairs[i], tb); }
      // players: walking round, running to a chair, sitting, or out
      for (const p of ps) { const s = st[p.pid];
        if (s.out >= 0 && s.out < k0) continue;
        const outNow = outFlash.find(o => o.pid === p.pid);
        if (outNow && s.out === k0) { const q = clamp((t - outNow.t) / 1400, 0, 1), [x, y] = walkPos(p.pid, r.stop); person(x, y - q * 20, p, 1 - q * 0.8, false); A.txt('OUT!', x, y - 30 - q * 20, 20, BAD); continue; }
        const q = claims[p.pid];
        if (q && k === k0 && t >= q.tap) { const [x0, y0] = walkPos(p.pid, r.stop), ch = chairs[q.c], f = clamp((t - q.tap) / Math.max(1, q.arr - q.tap), 0, 1);
          const tb = takenBy(q.c, t), lost = f >= 1 && tb && tb.pid !== p.pid;
          const x = x0 + (ch.x - x0) * f + (lost ? Math.cos(ch.a) * 26 : 0), y = y0 + (ch.y - y0) * f + (lost ? Math.sin(ch.a) * 26 : 0);
          person(x, y, p, 1, p.pid === ME); if (lost && p.pid === ME && t - q.arr < 900) A.txt('Too slow!', 180, 470, 20, BAD); continue; }
        const [x, y] = walkPos(p.pid, t); person(x, y, p, p.pid === ME && t < stunUntil ? 0.45 : 1, p.pid === ME);
        if (p.pid === ME && t < stunUntil) A.txt('❄', x, y - 30, 20, '#9fd8ff'); }
      // what's going on
      const left = alive.length;
      if (left > 1 && r) A.txt(resolved === k ? 'Round ' + (k + 1) + ' done · next round soon' : 'Round ' + (k + 1) + ' · ' + chairs.length + (chairs.length === 1 ? ' chair' : ' chairs') + ' for ' + left, 180, 26, 18, MUTE, 'center', 1);
      else if (left === 1) A.txt((alive[0] === ME ? 'You win!' : nameOf(alive[0]) + ' wins!'), 180, 34, 30, OK);
      if (st[ME].out < 0 && left > 1 && r && k === k0) { if (on) A.txt('♪ Keep walking… ♪', 180, 470, 18, MUTE, 'center', 1);
        else if (t >= r.stop && !mine && t < r.stop + TAP_FOR) A.txt('SIT! Tap a chair!', 180, 470, 24, GOLD); }
      if (msg && t - msg.t < 1100) A.txt(msg.txt, 180, 440, 20, msg.bad ? BAD : OK);
    },
    down(x, y, t) { unlockAudio();
      const k = roundAt(t), r = rounds[k]; if (!r || k !== k0 || st[ME].out >= 0 || alive.length < 2 || mine) return;
      if (t < stunUntil) return;
      if (t < r.stop) { stunUntil = t + STUN; msg = { t, txt: 'Too early! Frozen!', bad: true }; A.buzz(150); return; } // the music only paused
      if (t > r.stop + TAP_FOR) return;
      let best = -1, bd = 40; chairs.forEach((ch, i) => { const d = dist(x, y, ch.x, ch.y); if (d < bd) { bd = d; best = i; } });
      if (best < 0) return;
      if (takenBy(best, t)) { msg = { t, txt: 'Taken!', bad: true }; return; }
      claim(ME, best, t); mine = claims[ME]; lastShare = -999; A.buzz(20); },
    peek() { return { st, alive, claims, rounds, chairs, k0 }; }, // for tests
    end() { if (!done) { done = true; const n = ps.length; if (st[ME].out >= 0) A.done(st[ME].out + 1, 'Out in round ' + (st[ME].out + 1)); else A.done(alive.length <= 1 ? n : st[ME].out + 1 || 1, alive.length <= 1 ? 'Won musical chairs!' : 'Still in'); } } }; } },
// 41: chicken. Everyone's car races at a cliff edge, each in its own lane, and everyone sees everyone else's car live.
// Hold to drive (you keep speeding up); let go and you brake hard, and you can't drive again. Closest to the edge without going over wins.
{ id: 'chicken', t: 'Chicken', r: 'Hold to drive at the cliff, faster and faster. Let go to brake, and you can\'t go again! Stop closest to the edge without going over.', dur: 16000, lower: true, watch: true,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', col: '#4fe0c6', cpu: true }, { pid: '~r3', n: 'Pip', col: '#ffcc33', cpu: true }]
      : A.players.map(p => ({ ...p }));
    const EDGE = 100, ACC = 6, VMAX = 27, BRAKE = 9, Y0 = 452, PXM = 3.55, EY = Y0 - EDGE * PXM, LIMIT = 11000;
    const yOf = d => Y0 - d * PXM, lw = 300 / ps.length, laneX = i => 30 + lw * (i + 0.5);
    // the brakes are a little different each round (the same on every phone): grip between 0.85 and 1.15
    const grip = 0.85 + A.rng() * 0.3, road = grip < 0.95 ? ['Wet road', '#7fc4ff'] : grip < 1.05 ? ['Damp road', '#c2e0ff'] : ['Dry road', GOLD];
    // each car: d metres driven, v m/s, st '' | 'go' | 'brake' | 'stop' | 'over'
    const cars = Object.fromEntries(ps.map(p => [p.pid, { d: 0, v: 0, st: '', at: 0 }]));
    const me = cars[ME]; let simT = 0, lastShare = -999, ended = false, result = null, sent = false, flash = null, holding = false;
    const robots = {}; for (const p of ps) if (p.cpu) robots[p.pid] = { start: 300 + Math.random() * 900, target: EDGE - (0.6 + Math.random() * 12), miss: Math.random() < 0.15 };
    const fmt = m => m.toFixed(1) + ' m';
    const report = (v, x, at) => { if (!ended) { ended = true; result = { v, x, at }; } };
    const send = () => { if (!sent && result) { sent = true; A.done(result.v, result.x); } };
    function step(c, dt, t) { // move one car (mine or a robot's)
      if (c.st === 'go') { c.v = Math.min(VMAX, c.v + ACC * dt); c.d += c.v * dt; }
      else if (c.st === 'brake') { c.v = Math.max(0, c.v - BRAKE * grip * dt); c.d += c.v * dt; if (c.v === 0) { c.st = 'stop'; c.at = t; } }
      if ((c.st === 'go' || c.st === 'brake') && c.d > EDGE) { c.st = 'over'; c.at = t; } }
    function car(x, y, col, c, t, mine, name) { const C = A.c; let tilt = 0, sc = 1, a = 1;
      if (c.st === 'over') { const k = clamp((t - c.at) / 1200, 0, 1); y -= k * 30; tilt = k * 0.9; sc = 1 - k * 0.6; a = 1 - k * 0.7; }
      C.save(); C.globalAlpha = a; C.translate(x, y + 18); C.rotate(tilt); C.scale(sc, sc);
      A.box(-13, -18, 26, 36, 7, col); A.box(-10, -12, 20, 8, 3, '#1d1433cc'); A.box(-10, 6, 20, 6, 3, '#1d1433aa');
      A.box(-16, -14, 4, 9, 2, '#111'); A.box(12, -14, 4, 9, 2, '#111'); A.box(-16, 6, 4, 9, 2, '#111'); A.box(12, 6, 4, 9, 2, '#111');
      if (c.st === 'brake' || c.st === 'stop') { A.dot(-8, 17, 3, '#ff3b3b'); A.dot(8, 17, 3, '#ff3b3b'); }
      if (mine) { C.strokeStyle = '#fff'; C.lineWidth = 2.5; C.beginPath(); C.roundRect ? C.roundRect(-14, -19, 28, 38, 8) : C.rect(-14, -19, 28, 38); C.stroke(); }
      C.restore(); C.globalAlpha = 1;
      if (c.st === 'brake' && c.v > 4) { C.strokeStyle = '#11111166'; C.lineWidth = 3; C.beginPath(); C.moveTo(x - 9, y + 36); C.lineTo(x - 9, y + 36 + c.v * 2); C.moveTo(x + 9, y + 36); C.lineTo(x + 9, y + 36 + c.v * 2); C.stroke(); }
      A.txt(name, x, Math.min(474, y + 48), 12, INK, 'center', 1);
      if (c.st === 'stop') A.txt(fmt(EDGE - c.d), x, y - 12, 14, GOLD, 'center', 1);
      if (c.st === 'over') A.txt('Over!', x, EY - 14, 16, BAD); }
    return {
    frame(t, dt) {
      // move on the round clock (the engine caps dt on slow frames)
      while (simT + 4 <= t) { simT += 4; step(me, 0.004, simT);
        if (simT > LIMIT && me.st === 'go') me.st = 'brake'; // out of fuel
        for (const p of ps) { if (!p.cpu) continue; const c = cars[p.pid], r = robots[p.pid];
          if (c.st === '' && simT > r.start) c.st = 'go';
          if (c.st === 'go' && c.d + (c.v * c.v) / (2 * BRAKE * grip * (r.miss ? 1.25 : 1)) >= r.target) c.st = 'brake';
          step(c, 0.004, simT); } }
      // everyone else, from their phones
      if (!solo) for (const o of A.others()) { const v = o.s, c = cars[o.pid]; if (!c || !v) continue; c.d = v.d; c.v = v.v; if (c.st !== v.st) { c.st = v.st; c.at = t; } }
      if (!solo && t - lastShare > 90) { lastShare = t; A.share({ d: Math.round(me.d * 100) / 100, v: Math.round(me.v * 10) / 10, st: me.st }); }
      if (me.st === 'stop' && !ended) { const gap = EDGE - me.d; report(Math.round(gap * 10) / 10, fmt(gap) + ' from the edge', t + 1200); flash = { t, txt: gap < 2 ? 'So close!' : 'Stopped!' }; A.buzz([30, 40, 30]); }
      if (me.st === 'over' && !ended) { report(null, 'Over the edge!', t + 1800); A.buzz(300); }
      if (result && t >= result.at) send();
      // ---- draw: top-down road to the cliff ----
      const C = A.c; C.fillStyle = '#3f8a4a'; C.fillRect(0, 0, 360, 500);
      for (let i = 0; i < 26; i++) { const gx = (i * 97) % 360, gy = EY + 10 + (i * 53) % (500 - EY); A.dot(gx, gy, 3, '#4f9c58'); }
      // the drop: sea far below
      C.fillStyle = '#1a3d6b'; C.fillRect(0, 0, 360, EY); C.fillStyle = '#2a5590';
      for (let i = 0; i < 8; i++) { const wx = ((i * 61 + t * 0.01) % 400) - 20, wy = 14 + (i * 23) % (EY - 30); C.fillRect(wx, wy, 26, 3); }
      C.fillStyle = '#7a6a55'; C.fillRect(0, EY - 2, 360, 8); C.fillStyle = '#5a4b3a'; for (let x = 0; x < 360; x += 18) C.fillRect(x, EY - 6, 10, 5);
      // lanes
      C.fillStyle = '#4a4a55'; C.fillRect(30, EY + 6, 300, Y0 + 40 - EY); C.strokeStyle = '#ffffff55'; C.lineWidth = 2; C.setLineDash([12, 12]);
      for (let i = 1; i < ps.length; i++) { C.beginPath(); C.moveTo(30 + lw * i, EY + 6); C.lineTo(30 + lw * i, 500); C.stroke(); } C.setLineDash([]);
      // distance marks
      for (const m of [10, 20, 30, 40, 50, 60, 70, 80, 90]) { const y = yOf(EDGE - m); C.fillStyle = '#ffffff33'; C.fillRect(30, y, 300, 1.5); A.txt(m + ' m', 16, y, 10, '#ffffffaa', 'center', 1); }
      // the closest stop so far
      let best = null; for (const p of ps) { const c = cars[p.pid]; if (c.st === 'stop' && (!best || c.d > best.d)) best = { d: c.d, p }; }
      if (best) { const y = yOf(best.d); C.strokeStyle = GOLD; C.lineWidth = 2; C.setLineDash([6, 5]); C.beginPath(); C.moveTo(30, y); C.lineTo(330, y); C.stroke(); C.setLineDash([]); A.txt('★', 344, y, 14, GOLD); }
      ps.forEach((p, i) => { const c = cars[p.pid]; car(laneX(i), yOf(c.d), p.col || '#ff6b8b', c, t, p.pid === ME, p.pid === ME ? 'You' : p.n); });
      // hud
      A.box(8, 8, 110, 44, 10, '#1d1433cc'); A.txt(String(Math.round(me.v * 3.6)), 46, 30, 24, INK); A.txt('km/h', 90, 32, 12, MUTE, 'center', 1);
      A.box(242, 8, 110, 44, 10, '#1d1433cc'); A.txt(me.d > EDGE ? 'over!' : fmt(Math.max(0, EDGE - me.d)), 297, 24, 16, me.st === 'over' ? BAD : INK); A.txt('to the edge', 297, 42, 11, MUTE, 'center', 1);
      A.txt(road[0] + (grip < 0.95 ? ': brakes slip' : grip < 1.05 ? '' : ': brakes grip'), 180, 30, 13, road[1], 'center', 1);
      if (me.st === '') A.txt('Hold to drive!', 180, 250, 30, GOLD);
      else if (me.st === 'go') A.txt('Let go to brake', 180, 70 + EY, 18, INK, 'center', 1);
      if (flash && t - flash.t < 1100) A.txt(flash.txt, 180, 250, 30, OK);
    },
    down(x, y, t) { holding = true; if (me.st === '') { me.st = 'go'; A.buzz(15); } },
    up(x, y, t) { holding = false; if (me.st === 'go') { me.st = 'brake'; A.buzz(25); } },
    peek() { return { cars, grip, simT }; }, // for tests
    end() { if (!ended) { if (me.st === 'stop') report(Math.round((EDGE - me.d) * 10) / 10, fmt(EDGE - me.d) + ' from the edge', 0); else report(null, me.st === 'over' ? 'Over the edge!' : me.st === '' ? 'Never drove' : 'Still rolling'); } send(); } }; } },
// 42: I spy, in the dark. A cluttered room (the same for everyone) lit only by your flashlight, which is on while you touch.
// The slider at the bottom sets the beam size: wider sees more but drains the battery much faster. Hold the beam steady on the thing named to spot it.
{ id: 'ispy', t: 'I spy', r: 'It\'s dark! Drag to shine your flashlight, and hold it on the thing I spy to find it. Slide the bar to widen the beam, but that drains the battery faster. Find all 5!', dur: 45000, multi: true,
  make(A) {
    const THINGS = [['🔑', 'a key'], ['🧦', 'a sock'], ['🍌', 'a banana'], ['🎈', 'a balloon'], ['🦆', 'a duck'], ['⏰', 'an alarm clock'], ['🎩', 'a top hat'], ['🍩', 'a doughnut'],
      ['📚', 'some books'], ['🧸', 'a teddy bear'], ['🌵', 'a cactus'], ['🎸', 'a guitar'], ['🍄', 'a mushroom'], ['🐟', 'a fish'], ['☂️', 'an umbrella'], ['🧲', 'a magnet'],
      ['🥕', 'a carrot'], ['⚽', 'a ball'], ['🔔', 'a bell'], ['🕯️', 'a candle'], ['👟', 'a shoe'], ['🍕', 'some pizza'], ['🐌', 'a snail'], ['🎁', 'a present']];
    const TOP = 44, BOT = 448, SL = 456, RMIN = 34, RMAX = 104, FIND = 22, HOLD = 450, FOUND_N = 5;
    // the room: the 5 things to find appear once each; decoys fill the rest. Spread out so nothing overlaps.
    const order = THINGS.map((x, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = A.rng() * (i + 1) | 0; [order[i], order[j]] = [order[j], order[i]]; }
    const want = order.slice(0, FOUND_N), decoy = order.slice(FOUND_N), items = [];
    const place = (k, sz) => { for (let n = 0; n < 200; n++) { const x = 22 + A.rng() * 316, y = TOP + 20 + A.rng() * (BOT - TOP - 40);
        if (items.every(o => dist(o.x, o.y, x, y) > (o.sz + sz) * 0.62)) { items.push({ k, x, y, sz, rot: (A.rng() - 0.5) * 0.9 }); return; } } };
    for (const k of want) place(k, 26 + A.rng() * 6);
    for (let i = 0; i < 46; i++) place(decoy[i % decoy.length], 22 + A.rng() * 14);
    // the floor pattern, so the beam shows a room and not a void
    const spots = Array.from({ length: 30 }, () => [A.rng() * 360, TOP + A.rng() * (BOT - TOP), 10 + A.rng() * 40]);
    let bat = 100, r = 52, light = null, sliderId = null, lightId = null, found = 0, over = false, still = null, flash = null, sent = false;
    const target = () => items.find(o => o.k === want[found]);
    const drain = rr => 1.1 + 3.1 * (rr / 60) ** 1.5; // battery % a second
    const finish = (why, t) => { if (over) return; over = true; flash = { t, txt: why }; const b = Math.round(bat);
      setTimeout(() => { if (!sent) { sent = true; A.done(found * 100 + b, found + ' found' + (found ? ', ' + b + '% battery left' : '')); } }, 900); };
    const setR = x => { r = RMIN + clamp((x - 40) / 280, 0, 1) * (RMAX - RMIN); };
    return {
    frame(t, dt) {
      const C = A.c;
      if (!over && light && bat > 0) { bat = Math.max(0, bat - drain(r) * dt / 1000); if (bat === 0) finish('Battery dead!', t); }
      // spotted? the beam's centre held on the thing for a moment
      const tg = target();
      if (!over && light && bat > 0 && tg && dist(light.x, light.y, tg.x, tg.y) < FIND) { if (!still) still = t; if (t - still > HOLD) { found++; still = null; A.buzz([30, 40, 30]); flash = { t, txt: 'Found ' + THINGS[tg.k][1] + '!', x: tg.x, y: tg.y }; tg.gone = t; if (found === FOUND_N) finish('All found!', t); } }
      else still = null;
      // the room
      C.fillStyle = '#5b4a3a'; C.fillRect(0, TOP, 360, BOT - TOP);
      for (const [x, y, s] of spots) { C.fillStyle = '#6a5845'; C.fillRect(x, y, s, s * 0.4); }
      C.textAlign = 'center'; C.textBaseline = 'middle';
      for (const o of items) { if (o.gone && t - o.gone > 500) continue; C.save(); C.translate(o.x, o.y); C.rotate(o.rot); if (o.gone) { const q = (t - o.gone) / 500; C.globalAlpha = 1 - q; C.scale(1 + q, 1 + q); }
        C.font = o.sz + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; C.fillText(THINGS[o.k][0], 0, 0); C.restore(); }
      // the dark, with a hole where the beam is
      const on = light && bat > 0;
      if (on) { const g = C.createRadialGradient(light.x, light.y, 0, light.x, light.y, r); g.addColorStop(0, 'rgba(8,6,14,0)'); g.addColorStop(0.72, 'rgba(8,6,14,0.08)'); g.addColorStop(1, 'rgba(8,6,14,0.985)'); C.fillStyle = g; }
      else C.fillStyle = 'rgba(8,6,14,0.985)';
      C.fillRect(0, TOP, 360, BOT - TOP);
      if (on && tg && still) { C.strokeStyle = OK; C.lineWidth = 3; C.beginPath(); C.arc(light.x, light.y, FIND + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, (t - still) / HOLD)); C.stroke(); }
      if (!on && !over) A.txt(bat > 0 ? 'Touch and drag to shine' : '', 180, (TOP + BOT) / 2, 20, '#ffffff55', 'center', 1);
      // top: what to find, and the battery
      C.fillStyle = '#1d1433'; C.fillRect(0, 0, 360, TOP);
      if (tg && !over) { A.txt('I spy…', 12, 22, 16, MUTE, 'left', 1); A.txt(THINGS[tg.k][1], 70, 22, 20, GOLD, 'left'); }
      A.txt(found + '/' + FOUND_N, 248, 22, 16, INK, 'center', 1);
      A.box(276, 12, 66, 20, 5, '#ffffff22'); A.box(342, 17, 4, 10, 2, '#ffffff44');
      A.box(278, 14, 62 * bat / 100, 16, 4, bat > 30 ? OK : bat > 12 ? GOLD : BAD); A.txt(Math.ceil(bat) + '%', 309, 23, 12, '#1d1433', 'center', 1);
      // bottom: the beam-size slider
      C.fillStyle = '#1d1433'; C.fillRect(0, BOT, 360, 500 - BOT);
      A.txt('Beam', 22, 478, 12, MUTE, 'center', 1); A.box(40, 474, 280, 8, 4, '#ffffff22');
      const sx = 40 + 280 * (r - RMIN) / (RMAX - RMIN); A.box(40, 474, sx - 40, 8, 4, GOLD); A.dot(sx, 478, 12, '#fff'); A.dot(sx, 478, 6, GOLD);
      A.txt('-' + drain(r).toFixed(1) + '%/s', 340, 478, 11, drain(r) > 5 ? BAD : MUTE, 'center', 1);
      if (flash && t - flash.t < 1200) A.txt(flash.txt, 180, (TOP + BOT) / 2 - 40, 26, flash.txt === 'Battery dead!' ? BAD : OK);
    },
    down(x, y, t, id) { if (over) return; if (y >= BOT) { sliderId = id; setR(x); return; } if (lightId == null) { lightId = id; light = { x, y: clamp(y, TOP, BOT) }; } },
    move(x, y, t, id) { if (over) return; if (id === sliderId) setR(x); else if (id === lightId) light = { x, y: clamp(y, TOP, BOT) }; },
    up(x, y, t, id) { if (id === sliderId) sliderId = null; if (id === lightId) { lightId = null; light = null; } },
    peek() { return { items, want, found, bat, r, target: target() }; }, // for tests
    end() { if (!sent) { sent = true; const b = Math.round(bat); A.done(found * 100 + b, found + ' found' + (found ? ', ' + b + '% battery left' : '')); } } }; } },
// 43: dodgeball. Two teams (1v1, 2v1 or 2v2; on your own, you and a robot against two robots), one each side of a centre line nobody
// can cross. Every phone turns the court so your side is at the bottom. Two balls start on the line. Drag to move (your player follows
// your finger's movement, wherever you touch); walk over a ball to pick it up; fling (a fast swipe) to throw it. Hit an opponent and
// they're out. Tap just before a ball reaches you (with empty hands) to catch it, and the thrower is out instead. Last team standing wins.
// Sync: every ball's story is a chain of events (pick, throw, hit, catch, drop), numbered per ball; each phone shares the events it made,
// and every phone keeps the same winner for each number. A throw flies the same path everywhere, replayed from when each phone hears
// of it, and only the phone of the player it reaches decides hit or catch, so lag never cheats the one being thrown at.
{ id: 'dodgeball', t: 'Dodgeball', r: 'Your side is the bottom; you can\'t cross the line. Drag to move, run over a ball to grab it, then fling to throw! Hit an opponent and they\'re out. Tap just as a ball reaches you to catch it, and the thrower is out instead!', dur: 60000, watch: true,
  make(A) {
    const solo = A.players.length === 1, ME = A.me.pid;
    const ps = solo ? [{ ...A.players[0] }, { pid: '~r1', n: 'Robo', col: '#c98bff', cpu: true }, { pid: '~r2', n: 'Bolt', col: '#4fe0c6', cpu: true }, { pid: '~r3', n: 'Pip', col: '#ffcc33', cpu: true }]
      : A.players.map(p => ({ ...p }));
    const X0 = 14, X1 = 346, Y0 = 34, Y1 = 470, PR = 14, BR = 7, SPEED = 0.32, CATCH = 280, STEP = 4;
    const MID = 252, team = Object.fromEntries(ps.map((p, i) => [p.pid, i % 2])), tm = pid => team[pid];
    // team 0 plays the bottom half, team 1 the top; nobody can cross the centre line
    const SPOTS = [[[110, 420], [250, 420]], [[250, 84], [110, 84]]], cnt = [0, 0];
    const pl = Object.fromEntries(ps.map((p, i) => { const k = i % 2, sp = SPOTS[k][cnt[k]++ % 2]; return [p.pid, { x: sp[0], y: sp[1], tap: -9999 }]; }));
    const yLo = pid => tm(pid) ? Y0 + PR : MID + PR + 2, yHi = pid => tm(pid) ? MID - PR - 2 : Y1 - PR;
    const keepIn = pid => { const P = pl[pid]; P.x = clamp(P.x, X0 + PR, X1 - PR); P.y = clamp(P.y, yLo(pid), yHi(pid)); };
    const me = pl[ME], flip = tm(ME) === 1, fx = x => flip ? 360 - x : x, fy = y => flip ? 504 - y : y;
    // ---- ball events ----
    // cands['b:n'] = every event heard for that step; each names the event it followed (pv), so only one chain counts per ball
    const cands = {}, mine = [], heard = {}, seen = new Set();
    const key = e => e.b + ':' + e.n, sig = e => e.n ? e.p + e.k + e.t : 'start';
    const judged = e => e.k === 'hit' || e.k === 'catch'; // decided by the player the ball reached: these always win their step
    const beats = (a, b) => judged(a) !== judged(b) ? judged(a) : judged(a) && a.s !== b.s ? a.s < b.s : a.t !== b.t ? a.t < b.t : a.p < b.p;
    let chains = null;
    function add(e, now) { const id = sig(e) + key(e); if (seen.has(id)) return; seen.add(id); (cands[key(e)] ||= []).push(e); chains = null;
      if (e.k === 'throw') heard[sig(e)] = e.p === ME || solo ? e.t : Math.max(e.t, now - 40); }
    function emit(e, now) { e.t = Math.round(now); e.pv = sig(head(e.b)); add(e, now); if (!solo) { mine.push(e); if (mine.length > 30) mine.shift(); } }
    function chain(b) { const start = { b, n: 0, k: 'ground', x: 120 + b * 120, y: MID }, out = [start]; let cur = start;
      for (;;) { const c = (cands[b + ':' + (cur.n + 1)] || []).filter(e => e.pv === sig(cur)); if (!c.length) break; cur = c.reduce((a, e) => beats(e, a) ? e : a); out.push(cur); } return out; }
    const head = b => { if (!chains) chains = [chain(0), chain(1)]; const c = chains[b]; return c[c.length - 1]; };
    // the flight of a throw, step by step (the same on every phone): cache per event
    const fl = {};
    function flight(e, ms) { const k = sig(e); let f = fl[k]; if (!f || f.ms > ms) f = fl[k] = { ms: 0, x: e.x, y: e.y, vx: e.vx, vy: e.vy, s: 0, wall: 0, rest: false };
      while (f.ms + STEP <= ms && !f.rest) { f.ms += STEP; const sp = Math.hypot(f.vx, f.vy), ns = Math.max(0, sp - 0.00022 * STEP);
        if (ns < 0.03) { f.rest = true; break; } f.vx *= ns / sp; f.vy *= ns / sp; f.x += f.vx * STEP; f.y += f.vy * STEP; f.s += ns * STEP;
        if (f.x < X0 + BR) { f.x = X0 + BR; f.vx = Math.abs(f.vx) * 0.6; f.wall++; } if (f.x > X1 - BR) { f.x = X1 - BR; f.vx = -Math.abs(f.vx) * 0.6; f.wall++; }
        if (f.y < Y0 + BR) { f.y = Y0 + BR; f.vy = Math.abs(f.vy) * 0.6; f.wall++; } if (f.y > Y1 - BR) { f.y = Y1 - BR; f.vy = -Math.abs(f.vy) * 0.6; f.wall++; } }
      return f; }
    const live = f => !f.rest && !f.wall && Math.hypot(f.vx, f.vy) > 0.16;
    // where a ball is now, and who has it
    function ball(b, t) { const e = head(b);
      if (e.k === 'pick' || e.k === 'catch') { const h = pl[e.p]; if (out(e.p)) return { b, e, x: h.x, y: h.y, ground: true, n: e.n }; return { b, e, x: h.x + 10, y: h.y - 10, held: e.p, n: e.n }; }
      if (e.k === 'throw') { const f = flight(e, Math.max(0, t - heard[sig(e)])); return { b, e, x: f.x, y: f.y, f, ground: f.rest, fly: !f.rest, danger: live(f), n: e.n }; }
      return { b, e, x: e.x, y: e.y, ground: true, n: e.n }; }
    // who is out: the winners of hit (the one hit) and catch (the thrower) events
    let outBy = {};
    function outs() { head(0); const o = {}; for (const c of chains) for (const e of c) { if (e.k === 'hit' && !o[e.p]) o[e.p] = { by: e.from, at: e.t }; if (e.k === 'catch' && !o[e.from]) o[e.from] = { by: e.p, at: e.t, caught: 1 }; } outBy = o; }
    const left = {}; const out = pid => !!outBy[pid] || !!left[pid];
    const alive = () => ps.filter(p => !out(p.pid)), aliveIn = k => alive().filter(p => tm(p.pid) === k);
    const holding = pid => [0, 1].find(b => { const e = head(b); return (e.k === 'pick' || e.k === 'catch') && e.p === pid; });
    const nameOf = pid => pid === ME ? 'You' : ps.find(p => p.pid === pid)?.n || '?';
    // a player's phone checks the balls against them: hit, or caught if they tapped just before
    function check(pid, t) { const P = pl[pid]; if (out(pid)) return;
      for (const b of [0, 1]) { const B = ball(b, t); if (!B.danger || tm(B.e.p) === tm(pid)) continue; // teammates' throws pass by
        if (dist(B.x, B.y, P.x, P.y) > PR + BR) continue;
        if (holding(pid) == null && t - P.tap < CATCH) { emit({ b, n: B.n + 1, k: 'catch', p: pid, from: B.e.p, s: Math.round(B.f.s) }, t); if (pid === ME) { flash = { t, txt: 'CAUGHT! ' + nameOf(B.e.p) + ' is out!', ok: 1 }; A.buzz([40, 40, 80]); } }
        else { emit({ b, n: B.n + 1, k: 'hit', p: pid, from: B.e.p, x: Math.round(B.x - B.f.vx * 40), y: Math.round(B.y - B.f.vy * 40), s: Math.round(B.f.s) }, t); if (pid === ME) A.buzz(250); } } }
    function grab(pid, t) { if (out(pid) || holding(pid) != null) return; for (const b of [0, 1]) { const B = ball(b, t); if (B.ground && dist(B.x, B.y, pl[pid].x, pl[pid].y) < PR + BR + 6) { emit({ b, n: B.n + 1, k: 'pick', p: pid }, t); if (pid === ME) A.buzz(20); return; } } }
    function fling(pid, vx, vy, t) { const b = holding(pid); if (b == null || out(pid) || t < 1500) return; const sp = Math.hypot(vx, vy), v = clamp(sp * 0.55, 0.38, 0.62), P = pl[pid], ux = vx / sp, uy = vy / sp;
      emit({ b, n: head(b).n + 1, k: 'throw', p: pid, x: Math.round(P.x + ux * (PR + BR + 3)), y: Math.round(P.y + uy * (PR + BR + 3)), vx: Math.round(ux * v * 1000) / 1000, vy: Math.round(uy * v * 1000) / 1000 }, t); if (pid === ME) A.buzz(15); }
    // robots, for playing on your own
    const bots = {}; for (const p of ps) if (p.cpu) bots[p.pid] = { hold: 0, wait: 1300 + Math.random() * 1400, react: {}, wob: Math.random() * 6 };
    function robot(p, t, dt) { const R = pl[p.pid], bt = bots[p.pid]; if (out(p.pid)) return; let tx = R.x, ty = R.y;
      // a ball coming: maybe catch it, else sidestep
      for (const b of [0, 1]) { const B = ball(b, t); if (!B.danger || tm(B.e.p) === tm(p.pid)) continue; const k = sig(B.e), d = dist(B.x, B.y, R.x, R.y);
        if (d < 120) { if (bt.react[k] == null) bt.react[k] = Math.random(); const along = (R.x - B.x) * B.f.vx + (R.y - B.y) * B.f.vy; if (along <= 0) continue;
          if (bt.react[k] < 0.25 && holding(p.pid) == null) { if (d < 34) R.tap = t; } else if (bt.react[k] < 0.85) { const sp = Math.hypot(B.f.vx, B.f.vy), side = ((R.x - B.x) * -B.f.vy + (R.y - B.y) * B.f.vx) >= 0 ? 1 : -1; tx = R.x - B.f.vy / sp * 60 * side; ty = R.y + B.f.vx / sp * 60 * side; } } }
      const hb = holding(p.pid);
      if (hb != null) { bt.hold += dt; const foes = alive().filter(q => tm(q.pid) !== tm(p.pid)).sort((a, b) => dist(pl[a.pid].x, pl[a.pid].y, R.x, R.y) - dist(pl[b.pid].x, pl[b.pid].y, R.x, R.y));
        const f = foes[0]; if (f && tx === R.x) { const F = pl[f.pid], d = dist(F.x, F.y, R.x, R.y); if (bt.hold < bt.wait) { tx = F.x; ty = clamp(F.y, yLo(p.pid), yHi(p.pid)); } else { const a = Math.atan2(F.y - R.y, F.x - R.x) + (Math.random() - 0.5) * 0.6; fling(p.pid, Math.cos(a), Math.sin(a), t); bt.hold = 0; bt.wait = 1300 + Math.random() * 1400; } } }
      else if (tx === R.x) { bt.hold = 0; const gs = [0, 1].map(b => ball(b, t)).filter(B => B.ground && B.y >= yLo(p.pid) - 22 && B.y <= yHi(p.pid) + 22).sort((a, b) => dist(a.x, a.y, R.x, R.y) - dist(b.x, b.y, R.x, R.y));
        if (gs[0]) { tx = gs[0].x; ty = gs[0].y; } else { tx = 180 + Math.cos(t / 900 + bt.wob) * 120; ty = (yLo(p.pid) + yHi(p.pid)) / 2 + Math.sin(t / 700 + bt.wob) * 70; } }
      const d = dist(tx, ty, R.x, R.y), sp = 0.13 * dt; if (d > 1) { R.x += (tx - R.x) / d * Math.min(d, sp); R.y += (ty - R.y) / d * Math.min(d, sp); }
      keepIn(p.pid); grab(p.pid, t); }
    let last = null, trail = [], lastShare = -999, flash = null, sentDone = false, lastT = 0;
    const place = pid => Object.keys(outBy).filter(k => outBy[k].at < outBy[pid].at || outBy[k].at === outBy[pid].at && k < pid).length;
    function settle(t) { if (sentDone) return;
      if (out(ME)) { sentDone = true; const o = outBy[ME], k = o ? place(ME) : 0; if (o) A.done(k, (o.caught ? 'Caught out by ' : 'Hit by ') + nameOf(o.by)); else A.done(0, 'Left'); return; }
      if (ps.length > 1 && !aliveIn(1 - tm(ME)).length) { sentDone = true; A.buzz([60, 60, 60]); A.done(ps.length, ps.filter(p => tm(p.pid) === tm(ME)).length > 1 ? 'Your team wins!' : 'You win!'); } }
    return {
    frame(t, dt) { lastT = t;
      if (!solo) for (const o of A.others()) { const P = pl[o.pid]; if (!P) continue; if (!o.here) { left[o.pid] = 1; continue; } const v = o.s; if (!v) continue; P.x = v.x; P.y = v.y; for (const e of v.ev || []) add(e, t); }
      outs();
      if (t > 0) { check(ME, t); grab(ME, t); for (const p of ps) if (p.cpu) { robot(p, t, dt); check(p.pid, t); } }
      outs();
      if (!solo && t - lastShare > 70) { lastShare = t; A.share({ x: Math.round(me.x), y: Math.round(me.y), ev: mine }); }
      if (out(ME) && !sentDone) { const o = outBy[ME]; if (o && !flash?.out) flash = { t, txt: o.caught ? 'Caught! You\'re out' : 'Hit! You\'re out', out: 1 }; if (!o || t - o.at > 500) settle(t); }
      else settle(t);
      // ---- draw ----
      const C = A.c; C.fillStyle = '#c98a4f'; C.fillRect(0, 0, 360, 500); C.fillStyle = '#d99a5c'; for (let x = X0; x < X1; x += 24) C.fillRect(x, Y0, 12, Y1 - Y0);
      C.fillStyle = '#ffffff14'; C.fillRect(X0, MID, X1 - X0, Y1 - MID); // my half
      C.strokeStyle = '#ffffffcc'; C.lineWidth = 3; C.strokeRect(X0, Y0, X1 - X0, Y1 - Y0); C.beginPath(); C.arc(180, MID, 40, 0, Math.PI * 2); C.stroke();
      C.strokeStyle = '#fff'; C.lineWidth = 5; C.beginPath(); C.moveTo(X0, MID); C.lineTo(X1, MID); C.stroke();
      for (const p of ps) { const P0 = pl[p.pid], P = { x: fx(P0.x), y: fy(P0.y) }, o = out(p.pid); C.globalAlpha = o ? 0.3 : 1; A.dot(P.x, P.y + 3, PR, '#00000033'); A.dot(P.x, P.y, PR, p.col || '#ff6b8b');
        if (p.pid === ME) { C.strokeStyle = '#fff'; C.lineWidth = 3; C.beginPath(); C.arc(P.x, P.y, PR, 0, Math.PI * 2); C.stroke(); }
        A.dot(P.x - 5, P.y - 3, 3.5, '#fff'); A.dot(P.x + 5, P.y - 3, 3.5, '#fff'); A.dot(P.x - 4.5, P.y - 2.5, 1.8, '#1d1433'); A.dot(P.x + 5.5, P.y - 2.5, 1.8, '#1d1433');
        if (t - P0.tap < CATCH && !o) { C.strokeStyle = OK; C.lineWidth = 2; C.beginPath(); C.arc(P.x, P.y, PR + 6, 0, Math.PI * 2); C.stroke(); }
        A.txt(o ? 'out' : p.pid === ME ? 'You' : p.n, P.x, P.y + PR + 10, 11, INK, 'center', 1); C.globalAlpha = 1; }
      for (const b of [0, 1]) { const B0 = ball(b, t), B = { ...B0, x: fx(B0.x), y: fy(B0.y), f: B0.f && { vx: flip ? -B0.f.vx : B0.f.vx, vy: flip ? -B0.f.vy : B0.f.vy } }; if (B.fly) { const sp = Math.hypot(B.f.vx, B.f.vy); C.strokeStyle = B.danger ? '#ff5d6c88' : '#ffffff44'; C.lineWidth = 4; C.beginPath(); C.moveTo(B.x, B.y); C.lineTo(B.x - B.f.vx / sp * 26, B.y - B.f.vy / sp * 26); C.stroke(); }
        A.dot(B.x, B.y + 2, BR, '#00000044'); A.dot(B.x, B.y, BR, B.danger ? '#ff3b3b' : '#ff6a3d'); A.dot(B.x - 2, B.y - 2, 2.5, '#ffffff88'); }
      A.txt('Them: ' + aliveIn(1 - tm(ME)).length + ' left', 180, 18, 14, '#1d1433', 'center', 1);
      if (!out(ME)) A.txt(t < 1500 ? 'Get a ball!' : holding(ME) != null ? 'Fling to throw!' : 'Grab a ball · tap to catch', 180, 486, 12, '#1d1433', 'center', 1);
      if (flash && t - flash.t < 1400) A.txt(flash.txt, 180, 252, 24, flash.ok ? OK : BAD);
      if (ps.length > 1 && (!aliveIn(0).length || !aliveIn(1).length)) A.txt(aliveIn(tm(ME)).length ? 'You win!' : 'They win!', 180, 210, 30, aliveIn(tm(ME)).length ? GOLD : BAD);
    },
    down(x, y, t) { if (out(ME)) return; last = { x, y, t }; trail = [{ x, y, t }]; me.tap = t; },
    move(x, y, t) { if (out(ME) || !last) return; const dx = x - last.x, dy = y - last.y, el = Math.max(1, t - last.t), sp = Math.hypot(dx, dy) / el;
      if (sp < 0.9) { const m = Math.min(1, SPEED * el / Math.max(1, Math.hypot(dx, dy))), k = flip ? -1 : 1; me.x += dx * m * k; me.y += dy * m * k; keepIn(ME); }
      last = { x, y, t }; trail.push({ x, y, t }); while (trail.length && t - trail[0].t > 90) trail.shift(); },
    up(x, y, t) { if (!last) return; trail.push({ x, y, t }); while (trail.length > 1 && t - trail[0].t > 90) trail.shift();
      const a = trail[0], dx = x - a.x, dy = y - a.y, el = Math.max(16, t - a.t), sp = Math.hypot(dx, dy) / el;
      if (sp > 0.7 && Math.hypot(dx, dy) > 25) fling(ME, (flip ? -dx : dx) / el, (flip ? -dy : dy) / el, t); last = null; trail = []; },
    peek() { return { pl, cands, outBy, left, team, ball: b => ball(b, lastT), holding }; }, // for tests
    end() { if (!sentDone) { sentDone = true; if (out(ME) && outBy[ME]) A.done(place(ME), 'Out'); else A.done(Object.keys(outBy).length, 'Survived!'); } } }; } },
// 44: spot the difference. Two copies of the same seeded meadow scene, the original on top and a changed copy below, with 3 changes:
// something gone, something recoloured, something resized, or something extra. Tap them on the bottom picture. A wrong tap costs
// 3 seconds and locks you out for a moment. Fastest to find all 3 wins; if time runs out, most found wins.
{ id: 'spot', t: 'Spot the difference', r: 'The bottom picture has 3 differences. Tap them on the bottom picture! Every wrong tap costs you 3 seconds.', dur: 45000, lower: true,
  make(A) {
    const PX = 4, PW = 352, PH = 232, TY = 8, BY = 260, PEN = 3000, LOCK = 600, N = 3;
    const R = A.rng, pick = a => a[R() * a.length | 0];
    const COLS = ['#ff6b8b', '#ffcc33', '#4fc3ff', '#c98bff', '#ff9a3c', '#4cd07d', '#ffffff', '#e8455a'];
    const SKY = 120; // sky above, meadow below (in picture coordinates)
    // the scene: everything has a kind, a spot, a size and a colour; placed apart so each change is a clear spot to tap
    const objs = [];
    const free = (x, y, r) => objs.every(o => dist(o.x, o.y, x, y) > o.r + r + 8);
    const put = (kind, x0, x1, y0, y1, r0, r1, cols) => { for (let n = 0; n < 60; n++) { const r = r0 + R() * (r1 - r0), x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0);
        if (x - r < 4 || x + r > PW - 4 || !free(x, y, r)) continue; const o = { kind, x, y, r, col: pick(cols), k: objs.length }; objs.push(o); return o; } return null; };
    put('sun', 30, PW - 30, 22, 50, 15, 19, ['#ffd84d', '#ffb347']);
    for (let i = 0; i < 2; i++) put('cloud', 30, PW - 30, 20, 70, 16, 22, ['#ffffff', '#e9e6ff']);
    for (let i = 0; i < 2; i++) put('bird', 20, PW - 20, 20, 95, 8, 10, ['#2a2140', '#4a3a7e']);
    put('house', 40, PW - 40, SKY - 4, SKY + 30, 26, 30, ['#e8455a', '#4fc3ff', '#ffcc33', '#c98bff']);
    for (let i = 0; i < 3; i++) put('tree', 20, PW - 20, SKY - 6, SKY + 40, 18, 24, ['#2f9e55', '#3fb868', '#258a49']);
    for (let i = 0; i < 2; i++) put('balloon', 20, PW - 20, 30, 100, 9, 11, COLS);
    for (let i = 0; i < 6; i++) put('flower', 12, PW - 12, SKY + 50, PH - 12, 8, 10, COLS);
    for (let i = 0; i < 2; i++) put('mushroom', 14, PW - 14, SKY + 45, PH - 14, 9, 12, ['#e8455a', '#ff9a3c', '#c98bff']);
    put('rock', 14, PW - 14, SKY + 40, PH - 14, 11, 14, ['#8a8aa0', '#9a8b7a']);
    put('cat', 20, PW - 20, SKY + 50, PH - 16, 12, 14, ['#ff9a3c', '#2a2140', '#ffffff', '#9a8b7a']);
    // the 3 changes, on 3 different things (an extra one goes in a clear spot of its own)
    const diffs = [], kinds = ['gone', 'color', 'size', 'extra'], used = new Set();
    for (let i = 0; i < N; i++) { let type = pick(kinds); if (type === 'extra' && diffs.some(d => d.type === 'extra')) type = 'color';
      if (type === 'extra') { const o = put(pick(['flower', 'mushroom', 'rock', 'balloon']), 14, PW - 14, 40, PH - 14, 9, 12, COLS); if (o) { o.extra = true; used.add(o.k); diffs.push({ type, o }); continue; } type = 'color'; }
      const cand = objs.filter(o => !used.has(o.k) && !o.extra && o.kind !== 'cloud'); const o = pick(cand); used.add(o.k);
      if (type === 'color') o.col2 = pick(COLS.filter(c => c !== o.col && c !== '#ffffff'));
      diffs.push({ type, o }); }
    // ---- drawing ----
    const c = A.c;
    function shape(o, alt) { const d = diffs.find(d => d.o === o); let col = o.col, r = o.r;
      if (alt && d) { if (d.type === 'gone') return; if (d.type === 'color') col = o.col2; if (d.type === 'size') r *= 1.45; }
      if (!alt && o.extra) return;
      const { x, y } = o;
      switch (o.kind) {
        case 'sun': A.dot(x, y, r + 5, col + '55'); A.dot(x, y, r, col); break;
        case 'cloud': A.dot(x - r * 0.7, y + 2, r * 0.6, col); A.dot(x + r * 0.7, y + 2, r * 0.6, col); A.dot(x, y - 2, r * 0.75, col); A.box(x - r * 1.2, y, r * 2.4, r * 0.55, r * 0.27, col); break;
        case 'bird': c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - r, y - r * 0.3); c.quadraticCurveTo(x - r * 0.4, y - r * 0.8, x, y); c.quadraticCurveTo(x + r * 0.4, y - r * 0.8, x + r, y - r * 0.3); c.stroke(); break;
        case 'house': A.box(x - r, y - r * 0.5, r * 2, r * 1.3, 2, col); c.fillStyle = '#7a3b2e'; c.beginPath(); c.moveTo(x - r * 1.15, y - r * 0.45); c.lineTo(x, y - r * 1.25); c.lineTo(x + r * 1.15, y - r * 0.45); c.fill();
          A.box(x - r * 0.2, y + r * 0.2, r * 0.42, r * 0.6, 2, '#5a3b2e'); A.box(x - r * 0.75, y - r * 0.2, r * 0.38, r * 0.34, 2, '#bfe6ff'); A.box(x + r * 0.37, y - r * 0.2, r * 0.38, r * 0.34, 2, '#bfe6ff'); break;
        case 'tree': A.box(x - r * 0.15, y, r * 0.3, r * 0.9, 2, '#6b4a2e'); A.dot(x, y - r * 0.2, r * 0.75, col); A.dot(x - r * 0.45, y + r * 0.1, r * 0.5, col); A.dot(x + r * 0.45, y + r * 0.1, r * 0.5, col); break;
        case 'balloon': c.strokeStyle = '#ffffffaa'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + r); c.lineTo(x + 2, y + r * 2.2); c.stroke(); c.save(); c.translate(x, y); c.scale(0.85, 1); A.dot(0, 0, r, col); c.restore(); A.dot(x - r * 0.3, y - r * 0.35, r * 0.2, '#ffffff88'); break;
        case 'flower': c.strokeStyle = '#2f7a3f'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + r * 1.3); c.stroke(); for (let k = 0; k < 5; k++) { const a = k * 1.2566; A.dot(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.42, col); } A.dot(x, y, r * 0.3, '#ffcc33'); break;
        case 'mushroom': A.box(x - r * 0.25, y, r * 0.5, r * 0.7, 2, '#f3e9d2'); c.fillStyle = col; c.beginPath(); c.arc(x, y + 1, r * 0.8, Math.PI, 0); c.fill(); A.dot(x - r * 0.3, y - r * 0.3, r * 0.14, '#fff'); A.dot(x + r * 0.25, y - r * 0.45, r * 0.12, '#fff'); break;
        case 'rock': c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r, r * 0.65, 0, 0, Math.PI * 2); c.fill(); A.dot(x - r * 0.3, y - r * 0.2, r * 0.2, '#ffffff33'); break;
        case 'cat': A.dot(x, y + r * 0.2, r * 0.7, col); A.dot(x, y - r * 0.55, r * 0.5, col); c.fillStyle = col; c.beginPath(); c.moveTo(x - r * 0.45, y - r * 0.75); c.lineTo(x - r * 0.3, y - r * 1.2); c.lineTo(x - r * 0.1, y - r * 0.85); c.moveTo(x + r * 0.45, y - r * 0.75); c.lineTo(x + r * 0.3, y - r * 1.2); c.lineTo(x + r * 0.1, y - r * 0.85); c.fill();
          const eye = col === '#2a2140' ? '#ffcc33' : '#2a2140'; A.dot(x - r * 0.18, y - r * 0.6, r * 0.09, eye); A.dot(x + r * 0.18, y - r * 0.6, r * 0.09, eye);
          c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(x + r * 0.6, y + r * 0.4); c.quadraticCurveTo(x + r * 1.2, y + r * 0.3, x + r * 1.0, y - r * 0.3); c.stroke(); break; } }
    function picture(oy, alt, t) { c.save(); c.beginPath(); c.rect(PX, oy, PW, PH); c.clip(); c.translate(PX, oy);
      const g = c.createLinearGradient(0, 0, 0, SKY); g.addColorStop(0, '#7cc8ff'); g.addColorStop(1, '#cfeaff'); c.fillStyle = g; c.fillRect(0, 0, PW, SKY);
      c.fillStyle = '#7fd06b'; c.fillRect(0, SKY, PW, PH - SKY); c.fillStyle = '#6cbf5a'; c.beginPath(); c.ellipse(PW * 0.3, SKY + 4, PW * 0.45, 14, 0, Math.PI, 0); c.fill(); c.beginPath(); c.ellipse(PW * 0.8, SKY + 6, PW * 0.35, 12, 0, Math.PI, 0); c.fill();
      for (const o of objs) shape(o, alt);
      // found: a ring on both pictures; at the end, the ones you missed in red
      for (const d of diffs) { const f = found.find(q => q.d === d); if (f || over) { c.strokeStyle = f ? OK : BAD; c.lineWidth = 3; c.beginPath(); c.arc(d.o.x, d.o.y, d.o.r * (d.type === 'size' ? 1.45 : 1) + 8, 0, Math.PI * 2); c.stroke(); } }
      c.restore(); c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.strokeRect(PX, oy, PW, PH); }
    let found = [], pen = 0, lockUntil = 0, miss = null, over = false, sent = false;
    const send = (t, all) => { if (sent) return; sent = true; over = true; const s = (t + pen * PEN) / 1000;
      if (all) A.done(Math.round(t + pen * PEN), 'All 3 in ' + s.toFixed(1) + 's' + (pen ? ' (' + pen + ' wrong tap' + (pen > 1 ? 's' : '') + ')' : ''));
      else A.done(100000 + (N - found.length) * 20000 + pen * PEN, 'Found ' + found.length + ' of 3' + (pen ? ', ' + pen + ' wrong' : '')); };
    return {
    frame(t) {
      c.fillStyle = '#1d1433'; c.fillRect(0, 0, A.W, A.H);
      picture(TY, false, t); picture(BY, true, t);
      A.box(128, TY + PH + 2, 104, 18, 9, '#2c2150'); A.txt(found.length + ' / 3 found', 180, TY + PH + 11, 12, found.length === N ? OK : INK, 'center', 1);
      A.txt('Original ↑', 52, TY + PH + 11, 11, MUTE, 'center', 1); A.txt('Tap here ↓', 308, TY + PH + 11, 11, GOLD, 'center', 1);
      if (pen) A.txt('+' + pen * 3 + 's', 330, BY + 14, 14, BAD, 'center', 1);
      if (miss && t - miss.t < 700) { const k = (t - miss.t) / 700; c.globalAlpha = 1 - k; c.strokeStyle = BAD; c.lineWidth = 4; c.beginPath(); c.moveTo(miss.x - 10, miss.y - 10); c.lineTo(miss.x + 10, miss.y + 10); c.moveTo(miss.x + 10, miss.y - 10); c.lineTo(miss.x - 10, miss.y + 10); c.stroke(); A.txt('+3s', miss.x, miss.y - 22, 16, BAD); c.globalAlpha = 1; }
      if (t < lockUntil) { c.fillStyle = '#1d143355'; c.fillRect(PX, BY, PW, PH); }
    },
    down(x, y, t) { if (over || t < lockUntil) return;
      if (y < BY || y > BY + PH) return; // only the bottom picture counts
      const px = x - PX, py = y - BY;
      const d = diffs.find(d => !found.some(q => q.d === d) && dist(px, py, d.o.x, d.o.y) <= d.o.r * (d.type === 'size' ? 1.45 : 1) + 12);
      if (d) { found.push({ d, t }); A.buzz(30); if (found.length === N) send(t, true); return; }
      if (diffs.some(d => found.some(q => q.d === d) && dist(px, py, d.o.x, d.o.y) <= d.o.r * 1.45 + 12)) return; // tapping one you already found is fine
      pen++; lockUntil = t + LOCK; miss = { x, y, t }; A.buzz(120); },
    peek() { return { objs, diffs, found, pen }; }, // for tests
    end() { send(45000, false); } }; } },
// 45: pearl grab. 9 clams on the sea floor open slowly, a few at a time (the same schedule on every phone, getting quicker).
// About a third of openings are biters: at some moment while opening, the clam gives a quick shake. Tap a wide-open clam that
// didn't shake to take its pearl; tap one that shook and it bites, costing you a pearl. A clam resets each time it shuts.
// Now and then a gold pearl is worth 3. Most pearls wins.
{ id: 'clams', t: 'Pearl grab', r: 'Tap open clams to grab their pearls. A clam that shakes while it opens will bite you, until it shuts again. Remember which ones shook!', dur: 30000,
  make(A) {
    const R = A.rng, END = 29200, OPEN = 900, SHAKE = 400, SHUT = 220, BITE = 450; // ms: slow opening (the shake happens in it), the shake, shutting
    const cells = []; for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) cells.push({ x: 70 + q * 110, y: 175 + r * 112 });
    // the schedule: each opening starts at t0, is wide open from t0+OPEN for w ms, then shuts. A biter shakes at sh..sh+SHAKE during its opening.
    const ev = [], busy = cells.map(() => 0);
    for (let t = 1200; t < END - OPEN - 1200;) { const p = (t - 1200) / (END - 3300); // 0 → 1 over the round
      const w = 1700 - 600 * p, gap = 520 - 220 * p + R() * 220;
      const free = cells.map((_, i) => i).filter(i => busy[i] < t - 200);
      if (free.length) { const i = free[R() * free.length | 0]; const biter = R() < 0.35;
        const e = { i, t0: t, w, gold: !biter && R() < 0.12, biter, sh: biter ? t + 120 + R() * (OPEN - SHAKE - 200) : null, taken: null, bit: null };
        ev.push(e); busy[i] = t + OPEN + e.w + SHUT; }
      t += gap; }
    let pearls = 0, gold = 0, bites = 0, sent = false, flash = null; const fx = [];
    const shutAt = e => e.taken ?? e.bit ?? e.t0 + OPEN + e.w;
    const evAt = (i, t) => ev.find(e => e.i === i && t >= e.t0 && t < shutAt(e) + SHUT);
    // how open a clam is (0 shut → 1 wide open)
    function state(i, t) { const e = evAt(i, t); if (!e) return { k: 0 }; const full = e.t0 + OPEN, close = shutAt(e);
      if (t >= close) return { e, k: Math.max(0, 1 - (t - close) / SHUT), phase: 'closing' };
      if (t < full) return { e, k: (t - e.t0) / OPEN, phase: 'opening' };
      return { e, k: 1, phase: 'open' }; }
    const c = A.c;
    function clam(x, y, k, pearl, goldP, bitT, t, shaking) { const bitten = bitT != null && t - bitT < 350; if (bitten) { x += Math.sin((t - bitT) / 18) * 4; k = Math.min(k, (t - bitT) / 350 * 0.3); }
      let tilt = 0; if (shaking) { x += Math.sin(t / 22) * 5; tilt = Math.sin(t / 31) * 0.12; }
      c.save(); c.translate(x, y); c.rotate(tilt); c.translate(-x, -y);
      c.fillStyle = '#00000033'; c.beginPath(); c.ellipse(x, y + 26, 40, 8, 0, 0, Math.PI * 2); c.fill();
      // top shell, behind: lies flat on the bottom one when shut (k 0), stands up when wide open (k 1)
      const ry = 6 + k * 34; c.fillStyle = k > 0.97 ? '#efb3c8' : '#e39ab4'; c.beginPath(); c.ellipse(x, y - 1, 38, ry, 0, Math.PI, 0); c.fill();
      c.strokeStyle = '#c47a96'; c.lineWidth = 2; for (let a = -2; a <= 2; a++) { c.beginPath(); c.moveTo(x + a * 6, y - 2); c.lineTo(x + a * 15, y - 1 - (ry - 3) * (1 - Math.abs(a) * 0.15)); c.stroke(); }
      // the open mouth, then the pearl sitting in it
      if (k > 0.05) { c.fillStyle = '#5a2340'; c.beginPath(); c.ellipse(x, y, 33, 2 + 13 * k, 0, 0, Math.PI * 2); c.fill();
        if (pearl && k > 0.35) { const pr = 10 * Math.min(1, (k - 0.35) / 0.45); A.dot(x, y - 4, pr + 4, goldP ? '#ffd84d66' : '#ffffff44'); A.dot(x, y - 4, pr, goldP ? '#ffcc33' : '#f4f1ff'); A.dot(x - pr * 0.35, y - 4 - pr * 0.35, pr * 0.3, '#ffffff'); } }
      // bottom shell, in front
      c.fillStyle = bitten ? '#e8455a' : '#d98fa8'; c.beginPath(); c.ellipse(x, y + 1, 38, 24, 0, 0, Math.PI); c.fill();
      c.strokeStyle = '#b26a86'; c.lineWidth = 2; for (let a = -2; a <= 2; a++) { c.beginPath(); c.moveTo(x + a * 6, y + 3); c.lineTo(x + a * 15, y + 22 - Math.abs(a) * 3); c.stroke(); }
      c.restore(); }
    return {
    frame(t) {
      const g = c.createLinearGradient(0, 0, 0, A.H); g.addColorStop(0, '#1d6fa3'); g.addColorStop(1, '#0d2c55'); c.fillStyle = g; c.fillRect(0, 0, A.W, A.H);
      for (let i = 0; i < 4; i++) { c.fillStyle = '#ffffff0d'; c.beginPath(); const sx = (i * 97 + t * 0.01) % 420 - 30; c.moveTo(sx, 0); c.lineTo(sx + 40, 0); c.lineTo(sx - 30, A.H); c.lineTo(sx - 60, A.H); c.fill(); }
      c.fillStyle = '#c9b27a'; c.beginPath(); c.moveTo(0, 120); c.quadraticCurveTo(180, 100, 360, 125); c.lineTo(360, 500); c.lineTo(0, 500); c.fill();
      for (let i = 0; i < 12; i++) { const bx = (i * 53) % 360, by = A.H - ((t * 0.04 + i * 83) % 520); A.dot(bx + Math.sin(t / 500 + i) * 4, by, 2 + i % 3, '#ffffff33'); }
      for (let i = 0; i < 9; i++) { const st = state(i, t), e = st.e; clam(cells[i].x, cells[i].y, st.k, e && !e.taken && !e.bit, e?.gold, cells[i].bit, t, e && e.biter && t >= e.sh && t < e.sh + SHAKE); }
      A.box(110, 50, 140, 40, 20, '#0d2c55cc'); A.dot(138, 70, 10, '#f4f1ff'); A.txt(String(pearls), 190, 71, 24, INK, 'center', 1);
      if (bites) A.txt(bites + ' bite' + (bites > 1 ? 's' : ''), 180, 106, 12, '#ffb3c1', 'center', 1);
      for (const f of fx) { const a = (t - f.t) / 800; if (a > 1) continue; c.globalAlpha = 1 - a; A.txt(f.s, f.x, f.y - 30 - a * 30, 20, f.col, 'center', 1); c.globalAlpha = 1; }
      if (flash && t - flash < 220) { c.fillStyle = '#ff3b5c33'; c.fillRect(0, 0, A.W, A.H); }
      if (t >= END && !sent) this.end();
    },
    down(x, y, t) { if (sent) return;
      const i = cells.findIndex(p => Math.abs(x - p.x) < 50 && y > p.y - 50 && y < p.y + 36); if (i < 0) return;
      const e = evAt(i, t); // only a wide-open clam does anything (a little grace just before, for the eye and the finger)
      if (!e || e.taken || e.bit || t < e.t0 + OPEN - 80 || t >= shutAt(e) + 50) return;
      if (e.biter) { e.bit = t; cells[i].bit = t; bites++; flash = t; const lost = pearls > 0 ? 1 : 0; pearls -= lost;
        fx.push({ x: cells[i].x, y: cells[i].y, t, s: lost ? 'Ouch! −1' : 'Ouch!', col: BAD }); A.buzz(150); return; }
      e.taken = t; const v = e.gold ? 3 : 1; pearls += v; if (e.gold) gold++;
      fx.push({ x: cells[i].x, y: cells[i].y, t, s: '+' + v, col: e.gold ? GOLD : OK }); A.buzz(20); },
    peek() { return { ev, cells, state }; },
    end() { if (sent) return; sent = true; A.done(pearls, pearls + ' pearl' + (pearls === 1 ? '' : 's') + (bites ? ', bitten ' + bites + '×' : '')); } }; } },
];
})();
