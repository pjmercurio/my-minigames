// Sub Hunt: the rules, with no drawing or networking, so the page and the test scripts share them.
// The sea is seen from the side: 360 wide by 600 tall. Sky above y 150, the surface at y 150, the sea below,
// with depth going down the screen (1.4 units a metre, so 300 m is y 570). Ships sail along the surface; subs move anywhere below.
// Times are in ms of the game clock, distances in screen units, speeds in units per ms.
(function () {
  const C = {
    W: 360, H: 600, DUR: 300000, SURF: 150, M: 1.4,     // 5 minutes
    SHIP_V: 0.018, SHIP_A: 0.0000055, HULL: 16,           // ~18 units a second; about 3 s to get up to speed or stop
    SUB_V: 0.011, SUB_TURN: 0.0014, DMIN: 20, DMAX: 300,  // subs are slower, but can stop and hover
    TORP_V: 0.05, TORP_RANGE: 420, ARM: 70, TORP_HIT: 21, TORPS: 3, TORP_CD: 6000,   // a torpedo can't hit anything until it has run 70
    CH_RATE: 0.08, CH_R: 40, CH_CD: 2500, CHARGES: 10,    // a charge sinks ~57 m a second
    PING: 4000, SONAR_R: 230, WAKE: 125,  // sonar reaches about 160 m straight down; ships only see a torpedo's wake in the top 125 (about 90 m)
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const yOf = d => C.SURF + d * C.M, dOf = y => (y - C.SURF) / C.M;
  const YMIN = yOf(C.DMIN), YMAX = yOf(C.DMAX);
  const rngOf = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  function makeWorld(seed) {
    const r = rngOf(seed);
    const ships = [0, 1, 2].map(i => { const x = 60 + i * 120 + (r() - 0.5) * 30; return { id: i, x, y: C.SURF, v: 0, tx: clamp(x + (r() < 0.5 ? -1 : 1) * (40 + r() * 60), 24, C.W - 24), alive: true, sunkT: 0, cd: 0, charges: C.CHARGES }; });
    const subs = [0, 1, 2].map(i => ({ id: i, x: 60 + i * 120 + (r() - 0.5) * 40, y: yOf(220 + r() * 50), h: r() < 0.5 ? 0 : Math.PI, route: [], alive: true, sunkT: 0, cd: 0, torps: C.TORPS, pingT: -1e9 }));
    return { t: 0, ships, subs, torps: [], charges: [], contacts: [], hitLog: [], sunkLog: [], lastPing: 0, pg: [0, []], rng: r };
  }

  // ships sail toward their mark (tx) and stop there, speeding up and slowing down gradually
  function moveShip(s, dt) {
    if (!s.alive) { s.v *= 0.98; return; }
    const gap = s.tx - s.x, stop = s.v * s.v / (2 * C.SHIP_A);
    let want = Math.abs(gap) < 1 ? 0 : Math.sign(gap) * C.SHIP_V;
    if (Math.sign(gap) === Math.sign(s.v) && Math.abs(gap) <= stop + 1) want = 0;
    s.v += clamp(want - s.v, -C.SHIP_A * dt, C.SHIP_A * dt);
    s.x += s.v * dt;
    if (s.x < 20 || s.x > C.W - 20) { s.x = clamp(s.x, 20, C.W - 20); s.v = 0; }
  }
  // where a ship will be in ms from now, if nobody changes its orders
  function shipAhead(s, ms) { const g = { x: s.x, v: s.v, tx: s.tx, alive: true }; for (let k = 0; k < ms; k += 50) moveShip(g, Math.min(50, ms - k)); return g.x; }

  // subs follow their drawn course, turning gradually, then stop and hover
  function moveSub(u, dt) {
    if (!u.alive) { u.y = Math.min(C.H - 20, u.y + 0.012 * dt); return; } // a sunk sub settles on the bottom
    if (!u.route.length) return;
    const p = u.route[0];
    if (dist(u.x, u.y, p[0], p[1]) < 6) { u.route.shift(); return; }
    const want = Math.atan2(p[1] - u.y, p[0] - u.x), d = wrapA(want - u.h);
    u.h = wrapA(u.h + clamp(d, -C.SUB_TURN * dt, C.SUB_TURN * dt));
    const speed = Math.abs(d) > 1.6 ? C.SUB_V * 0.5 : C.SUB_V;
    u.x = clamp(u.x + Math.cos(u.h) * speed * dt, 12, C.W - 12); u.y = clamp(u.y + Math.sin(u.h) * speed * dt, YMIN, YMAX);
  }
  const depthOf = s => dOf(s.y);

  // a torpedo runs straight; if it reaches the surface it either hits a ship there or breaks the surface and is spent
  function torpPos(tp, t) {
    let k = Math.max(0, t - tp.t0) * C.TORP_V, surf = false;
    const sn = Math.sin(tp.a);
    if (sn < 0) { const ks = (tp.y - C.SURF - 2) / -sn; if (k >= ks) { k = ks; surf = true; } }
    if (k >= C.TORP_RANGE) k = C.TORP_RANGE;
    return { x: tp.x + Math.cos(tp.a) * k, y: tp.y + sn * k, surf, done: surf || k >= C.TORP_RANGE, armed: k >= C.ARM, k };
  }
  // where (and when) a torpedo would come up, or null if it runs out first
  function torpSurface(tp) {
    const sn = Math.sin(tp.a); if (sn >= 0) return null;
    const ks = (tp.y - C.SURF - 2) / -sn; if (ks > C.TORP_RANGE) return null;
    return { x: tp.x + Math.cos(tp.a) * ks, t: tp.t0 + ks / C.TORP_V, armed: ks >= C.ARM };
  }
  const wakeSeen = (tp, t) => torpPos(tp, t).y < C.SURF + C.WAKE;
  // a depth charge sinks straight down from where it was dropped and goes off at its depth
  const boomT = c => c.t0 + c.d * C.M / C.CH_RATE;
  const chargeY = (c, t) => C.SURF + Math.min(c.d * C.M, Math.max(0, t - c.t0) * C.CH_RATE);

  function fireTorp(W, sub, a, t) {
    if (!sub.alive || sub.torps <= 0 || t < sub.cd) return null;
    sub.torps--; sub.cd = t + C.TORP_CD;
    const x = sub.x + Math.cos(a) * 12, y = Math.max(C.SURF + 4, sub.y + Math.sin(a) * 12);
    const tp = { id: 's' + sub.id + '-' + (C.TORPS - sub.torps), sub: sub.id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, a: Math.round(a * 1000) / 1000, t0: Math.round(t), dead: false, hitT: 0, endT: 0 };
    W.torps.push(tp); return tp;
  }
  function dropCharge(W, ship, depth, t) {
    if (!ship.alive || ship.charges <= 0 || t < ship.cd) return null;
    ship.charges--; ship.cd = t + C.CH_CD;
    const c = { id: 'c' + ship.id + '-' + (C.CHARGES - ship.charges), ship: ship.id, x: Math.round(ship.x), d: clamp(Math.round(depth), C.DMIN, C.DMAX), t0: Math.round(t), boomed: false };
    W.charges.push(c); return c;
  }

  // torpedoes against ships: run by whoever owns the ships. Returns the hits.
  function checkTorps(W, t) {
    const hits = [];
    for (const tp of W.torps) { if (tp.dead) continue; const p = torpPos(tp, t); if (!p.done) continue;
      tp.dead = true; tp.endT = t;
      if (p.surf && p.armed) for (const s of W.ships) if (s.alive && Math.abs(s.x - p.x) <= C.TORP_HIT) { s.alive = false; s.sunkT = t; tp.hitT = t; hits.push([tp.id, s.id]); break; } }
    return hits;
  }
  // depth charges going off: run by whoever owns the subs. Returns the subs sunk.
  function checkCharges(W, t) {
    const sunk = [];
    for (const c of W.charges) { if (c.boomed || t < boomT(c)) continue; c.boomed = true; const cy = yOf(c.d);
      for (const s of W.subs) if (s.alive && dist(s.x, s.y, c.x, cy) <= C.CH_R) { s.alive = false; s.sunkT = t; sunk.push([c.id, s.id]); } }
    return sunk;
  }
  // sonar: every ping, the ships hear any sub close enough. A contact is rough: where it is, give or take.
  function sonar(W, t, r) {
    const found = [];
    for (const s of W.subs) { if (!s.alive) continue;
      if (!W.ships.some(sh => sh.alive && dist(sh.x, C.SURF, s.x, s.y) < C.SONAR_R)) continue;
      const x = clamp(s.x + (r() - 0.5) * 30, 10, C.W - 10), y = clamp(s.y + (r() - 0.5) * 40, YMIN, YMAX);
      found.push({ sub: s.id, x, y, d: Math.round(dOf(y) / 10) * 10, t }); }
    return found;
  }

  // ---------- computer players ----------
  // computer ships know only what sonar and torpedo wakes tell them
  function cpuShips(W, t, dt, mem) {
    mem.next = mem.next || {};
    for (const s of W.ships) { if (!s.alive) continue;
      // a torpedo that will come up where this ship will be: get out of the way
      let danger = null;
      for (const tp of W.torps) { if (tp.dead || !wakeSeen(tp, t)) continue; const q = torpSurface(tp); if (!q || !q.armed || q.t < t) continue;
        if (Math.abs(shipAhead(s, q.t - t) - q.x) < C.TORP_HIT + 10) { danger = q; break; } }
      if (danger) { if (!(mem['ev' + s.id] > t)) { const dir = danger.x > s.x ? -1 : 1, out = clamp(s.x + dir * 110, 24, C.W - 24);
          s.tx = Math.abs(out - s.x) < 50 ? clamp(s.x - dir * 110, 24, C.W - 24) : out; mem['ev' + s.id] = t + 1200; } continue; }
      if (mem['ev' + s.id] > t - 1500) continue;
      // hunt the freshest lead: a sonar contact, or where a torpedo came from
      const leads = W.contacts.filter(c => t - c.t < 8000).map(c => ({ x: c.x, d: c.d }));
      for (const tp of W.torps) if (t - tp.t0 < 12000) leads.push({ x: tp.x, d: Math.round(dOf(tp.y) / 10) * 10 + 20 });
      const lead = leads.sort((a, b) => Math.abs(s.x - a.x) - Math.abs(s.x - b.x))[0];
      if (lead && Math.abs(lead.x - s.x) < 200) { s.tx = clamp(lead.x, 24, C.W - 24);
        if (Math.abs(s.x - lead.x) < 14 && t >= s.cd && s.charges > 0) { mem['n' + s.id] = (mem['n' + s.id] || 0) + 1;
          dropCharge(W, s, clamp(lead.d + [0, -30, 30][(s.id + mem['n' + s.id]) % 3], C.DMIN, C.DMAX), t); } }
      else if (Math.abs(s.v) < 0.002 || t > (mem.next[s.id] || 0)) { s.tx = 24 + W.rng() * (C.W - 48); mem.next[s.id] = t + 7000 + W.rng() * 4000; }
    }
  }
  // the surface point to aim at so the torpedo comes up under the ship
  function aimAt(s, tg) {
    let X = tg.x;
    for (let i = 0; i < 5; i++) { const L = dist(s.x, s.y, X, C.SURF + 2); X = shipAhead(tg, L / C.TORP_V); }
    return { X, L: dist(s.x, s.y, X, C.SURF + 2) };
  }
  // computer subs can see the ships: stalk one, fire with a lead, and dodge charges
  function cpuSubs(W, t, dt, mem) {
    mem.next = mem.next || {};
    for (const s of W.subs) { if (!s.alive) continue;
      const near = W.charges.find(c => !c.boomed && dist(s.x, s.y, c.x, yOf(c.d)) < C.CH_R + 30);
      if (near) { if (!(mem['dg' + s.id] > t)) { const cy = yOf(near.d), dx = s.x >= near.x ? 1 : -1, dy = s.y >= cy ? 1 : -1;
          s.route = [[clamp(s.x + dx * 70, 14, C.W - 14), clamp(s.y + dy * 60, YMIN, YMAX)]]; mem['dg' + s.id] = t + 2000; } continue; }
      if (mem['dive' + s.id] > t) continue; // just fired: slipping away
      const live = W.ships.filter(x => x.alive); if (!live.length) continue;
      const steady = x => Math.abs(x.tx - x.x) > 90 || (Math.abs(x.v) < 0.002 && Math.abs(x.tx - x.x) < 3);
      const tg = live.sort((a, b) => Math.abs(s.x - a.x) - (steady(a) ? 80 : 0) - Math.abs(s.x - b.x) + (steady(b) ? 80 : 0))[0];
      if (t > (mem.next[s.id] || 0)) { mem.next[s.id] = t + 3000 + W.rng() * 2500;
        const side = s.x < tg.x ? -1 : 1, want = s.torps > 0 ? 130 + W.rng() * 60 : 230 + W.rng() * 60;
        s.route = [[clamp(tg.x + side * (60 + W.rng() * 90), 14, C.W - 14), yOf(want)]]; }
      if (s.torps > 0 && t >= s.cd && t > 12000 && W.rng() < (steady(tg) ? 0.02 : 0.003) * dt / 16) {
        const { X, L } = aimAt(s, tg);
        if (L > C.ARM + 10 && L < C.TORP_RANGE - 20 && X > 10 && X < C.W - 10) {
          const ex = X + (W.rng() - 0.5) * 16;
          if (fireTorp(W, s, Math.atan2(C.SURF + 2 - s.y, ex - s.x), t)) {
            const a = s.x < tg.x ? -1 : 1; s.route = [[clamp(s.x + a * 90, 14, C.W - 14), clamp(s.y + 110, YMIN, YMAX)]]; mem['dive' + s.id] = t + 8000; } } }
    }
  }

  function ping(W, t, keep) { W.lastPing = t; const f = sonar(W, t, W.rng); for (const c of f) W.subs[c.sub].pingT = t; W.pg = [t, f.map(c => c.sub)];
    if (keep) { W.contacts.push(...f); W.contacts = W.contacts.filter(c => t - c.t < 12000); } }
  // one step of a whole game with both sides played by this phone (practice against the computer, and tests)
  function stepAll(W, dt, ctl) {
    const t = W.t + dt; W.t = t;
    if (ctl.ships) ctl.ships(W, t, dt); if (ctl.subs) ctl.subs(W, t, dt);
    for (const s of W.ships) moveShip(s, dt); for (const s of W.subs) moveSub(s, dt);
    const hits = checkTorps(W, t), sunk = checkCharges(W, t);
    if (t - W.lastPing >= C.PING) ping(W, t, true);
    return { hits, sunk };
  }
  // ---------- two phones: each runs its own side and shares it; the other side comes from the other phone ----------
  // The ships' phone decides torpedo hits on its ships and runs the sonar; the subs' phone decides depth-charge hits on its subs.
  const r1 = v => Math.round(v * 10) / 10, r5 = v => Math.round(v * 1e5) / 1e5;
  function shareOf(W, side) {
    if (side === 'ship') return { u: W.ships.map(s => [r1(s.x), r5(s.v), r1(s.tx), s.alive ? 1 : 0, s.charges]), ch: W.charges.map(c => [c.id, c.x, c.d, c.t0]), hit: W.hitLog, pg: W.pg, t: Math.round(W.t) };
    return { u: W.subs.map(s => [r1(s.x), r1(s.y), Math.round(s.h * 1000) / 1000, s.alive ? 1 : 0, s.route.length ? 1 : 0, s.torps]), tp: W.torps.map(tp => [tp.id, tp.x, tp.y, tp.a, tp.t0]), t: Math.round(W.t) };
  }
  function applyRemote(W, mySide, m) {
    if (!m || !Array.isArray(m.u)) return; const t = W.t, theirs = mySide === 'ship' ? W.subs : W.ships;
    m.u.forEach((v, i) => { const u = theirs[i]; if (!u || !Array.isArray(v)) return;
      if (mySide === 'ship') { u.net = { x: +v[0], y: +v[1], h: +v[2], m: !!v[4], at: t }; u.torps = +v[5]; if (!u.seen) { u.x = u.net.x; u.y = u.net.y; u.h = u.net.h; u.seen = true; } }
      else { u.net = { x: +v[0], v: +v[1], tx: +v[2], at: t }; u.tx = u.net.tx; u.v = u.net.v; u.charges = +v[4]; if (!u.seen) { u.x = u.net.x; u.seen = true; } }
      if (!v[3] && u.alive) { u.alive = false; u.sunkT = t; } });
    if (mySide === 'ship') { for (const q of m.tp || []) if (Array.isArray(q) && !W.torps.some(tp => tp.id === q[0])) W.torps.push({ id: String(q[0]), sub: +String(q[0]).slice(1, 2), x: +q[1], y: +q[2], a: +q[3], t0: +q[4], dead: false, hitT: 0, endT: 0 }); }
    else { for (const q of m.ch || []) if (Array.isArray(q) && !W.charges.some(c => c.id === q[0])) W.charges.push({ id: String(q[0]), ship: +String(q[0]).slice(1, 2), x: +q[1], d: +q[2], t0: +q[3], boomed: false });
      for (const h of m.hit || []) { const tp = W.torps.find(x => x.id === h[0]); if (tp && !tp.hitT) { tp.dead = true; tp.hitT = tp.endT || t; tp.endT = tp.hitT; } }
      if (Array.isArray(m.pg) && +m.pg[0] > (W.pgSeen || 0)) { W.pgSeen = +m.pg[0]; for (const id of m.pg[1] || []) if (W.subs[id]) W.subs[id].pingT = t; } }
  }
  // the other side's units glide toward where their phone last said they were (moved on a little for the delay)
  function remoteMove(W, mySide, t) {
    if (mySide === 'ship') { for (const u of W.subs) { if (!u.net || !u.alive) continue; const k = Math.min(400, t - u.net.at), sp = u.net.m ? C.SUB_V : 0;
        const tx = u.net.x + Math.cos(u.net.h) * sp * k, ty = u.net.y + Math.sin(u.net.h) * sp * k; u.x += (tx - u.x) * 0.25; u.y += (ty - u.y) * 0.25; u.h = u.net.h; } }
    else for (const u of W.ships) { if (!u.net) continue; const k = Math.min(400, t - u.net.at), tx = u.net.x + u.net.v * k; u.x += (tx - u.x) * 0.25; }
  }
  function step2(W, side, dt) {
    const t = W.t + dt; W.t = t;
    if (side === 'ship') { for (const s of W.ships) moveShip(s, dt); remoteMove(W, side, t);
      W.hitLog.push(...checkTorps(W, t)); for (const c of W.charges) if (!c.boomed && t >= boomT(c)) c.boomed = true;
      for (const s of W.subs) if (!s.alive) moveSub(s, dt);
      if (t - W.lastPing >= C.PING) ping(W, t, true); }
    else { for (const s of W.subs) moveSub(s, dt); remoteMove(W, side, t);
      W.sunkLog.push(...checkCharges(W, t)); for (const tp of W.torps) if (!tp.dead && torpPos(tp, t).done) { tp.dead = true; tp.endT = t; } }
  }
  const counts = W => ({ ships: W.ships.filter(s => s.alive).length, subs: W.subs.filter(s => s.alive).length });
  // who won: the subs must sink every ship before time runs out; the ships win by surviving, or by sinking every sub
  function winner(W) { const n = counts(W); if (!n.ships) return 'subs'; if (!n.subs) return 'ships'; return W.t >= C.DUR ? 'ships' : null; }

  const api = { shareOf, applyRemote, step2, C, YMIN, YMAX, yOf, dOf, depthOf, clamp, dist, wrapA, rngOf, makeWorld, moveShip, shipAhead, moveSub, torpPos, torpSurface, wakeSeen, boomT, chargeY, fireTorp, dropCharge, checkTorps, checkCharges, sonar, cpuShips, cpuSubs, aimAt, stepAll, counts, winner };
  if (typeof window !== 'undefined') window.SUBHUNT = api; if (typeof module !== 'undefined') module.exports = api;
})();
