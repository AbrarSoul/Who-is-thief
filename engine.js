// Game rules for "শহরে চোর কে?". Runs on the server for online play, and in the page for solo practice against bots.
(function (root) {
  const W = 1200, H = 800, C = 20, GW = W / C, GH = H / C, VIS = 170, SPD = 125, PR = 11;
  const T = { sabo: 2000, fix: 3000, dark: 40000, saboCd: 75000, task: 6000, steal: 2500, stealCd: 28000, first: 12000, shopCd: 30000, wit: 15000, loot: 60000, hole: 1200, holeCd: 5000, meetCd: 15000, game: 600000 };
  const SECS = { vote: 40, result: 14 }, MIN = 5, MISS = 3, NEAR = 34, DARKVIS = 85;
  const TUNE = Object.assign({ dmg: 2, gain: 0.2 }, root.TUNE || {}); // gain: points per task, times corrupt/honest count
  const DMG = TUNE.dmg; if (root.TUNE) Object.assign(T, root.TUNE.T || {});

  // ---------- The town ----------
  const B = [
    [30, 30, 85, 100, 'house', '', '#f47b2a'], [130, 40, 75, 90, 'house', '', '#8fdcd2'], [285, 25, 150, 105, 'school', 'স্কুল', '#f7a6b9'],
    [455, 45, 90, 85, 'shop', 'চায়ের দোকান', '#ffd03b'], [650, 25, 130, 105, 'bank', 'ব্যাংক', '#e8e2d0'], [800, 45, 100, 85, 'shop', 'সোনার দোকান', '#f0517c'],
    [980, 35, 85, 95, 'house', '', '#6fb7e9'], [1085, 45, 90, 85, 'house', '', '#f7a6b9'], [30, 210, 170, 95, 'shop', 'মুদি দোকান', '#14a3a8'],
    [690, 200, 170, 130, 'hall', 'শহর ভবন', '#fffdf7'], [980, 210, 100, 90, 'shop', 'মিষ্টির দোকান', '#f7a6b9'], [1100, 205, 80, 125, 'house', '', '#ffd03b'],
    [30, 455, 85, 120, 'house', '', '#b98ad0'], [130, 465, 75, 95, 'shop', 'ওষুধের দোকান', '#8fdcd2'], [290, 465, 65, 45, 'stall', '', '#c81e3a'],
    [385, 465, 65, 45, 'stall', '', '#14a3a8'], [290, 540, 65, 45, 'stall', '', '#f47b2a'], [470, 450, 80, 140, 'shop', 'কাপড়ের দোকান', '#4f7fd0'],
    [650, 450, 110, 110, 'shop', 'বইয়ের দোকান', '#f47b2a'], [785, 460, 115, 125, 'house', '', '#f0517c'], [980, 450, 85, 130, 'house', '', '#8fdcd2'],
    [1090, 460, 90, 120, 'house', '', '#ffd03b'], [30, 675, 170, 95, 'house', '', '#6fb7e9'], [785, 675, 115, 95, 'house', '', '#b98ad0'],
    [980, 675, 90, 95, 'house', '', '#f47b2a'], [1090, 680, 90, 90, 'house', '', '#14a3a8']
  ].map(([x, y, w, h, k, n, c]) => ({ x, y, w, h, k, n, c }));
  const POND = { x: 335, y: 240, w: 130, h: 70 };
  const SHOPS = B.filter(b => b.k === 'shop' || b.k === 'bank').map(b => ({ n: b.n, x: b.x + b.w / 2, y: b.y + b.h + 16 }));
  const TASKS = [
    ['lamp', 'বাতি ঠিক করুন', 240, 345], ['lamp', 'বাতি ঠিক করুন', 950, 345], ['lamp', 'বাতি ঠিক করুন', 555, 640],
    ['bin', 'ময়লা পরিষ্কার করুন', 530, 345], ['bin', 'ময়লা পরিষ্কার করুন', 915, 605], ['bin', 'ময়লা পরিষ্কার করুন', 215, 610],
    ['well', 'কল থেকে পানি তুলুন', 410, 720], ['well', 'কল থেকে পানি তুলুন', 1150, 165],
    ['tree', 'গাছে পানি দিন', 305, 222], ['tree', 'গাছে পানি দিন', 495, 330],
    ['drain', 'ড্রেন পরিষ্কার করুন', 45, 395], ['drain', 'ড্রেন পরিষ্কার করুন', 1155, 395],
    ['paint', 'দেয়ালে রং করুন', 360, 152], ['poster', 'পোস্টার লাগান', 612, 520], ['flower', 'ফুলগাছ লাগান', 520, 735]
  ].map(([k, n, x, y]) => ({ k, n, x, y }));
  const HOLES = [[715, 170, 'ব্যাংকের সামনে'], [300, 395, 'পুকুরের পাশে'], [1040, 395, 'মিষ্টির দোকানের কাছে'], [420, 630, 'বাজারের পেছনে'], [700, 700, 'রিকশা স্ট্যান্ডে'], [100, 630, 'ওষুধের দোকানের কাছে']].map(([x, y, n]) => ({ x, y, n }));
  const BELL = { x: 775, y: 352 }, SPAWN = { x: 775, y: 395 };
  const MAP = { W, H, VIS, B, POND, SHOPS, TASKS, HOLES, BELL, NEAR };

  // ---------- Walking: grid A* with straight-line smoothing ----------
  const blocked = new Uint8Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const cx = i * C + C / 2, cy = j * C + C / 2;
    blocked[j * GW + i] = (i === 0 || j === 0 || i === GW - 1 || j === GH - 1 || [...B, POND].some(o => cx > o.x - PR && cx < o.x + o.w + PR && cy > o.y - PR && cy < o.y + o.h + PR)) ? 1 : 0;
  }
  const cellOf = (x, y) => Math.max(0, Math.min(GH - 1, Math.floor(y / C))) * GW + Math.max(0, Math.min(GW - 1, Math.floor(x / C)));
  const center = c => ({ x: (c % GW) * C + C / 2, y: Math.floor(c / GW) * C + C / 2 });
  function nearestFree(c) {
    const seen = new Uint8Array(GW * GH), q = [c]; seen[c] = 1;
    for (let k = 0; k < q.length; k++) {
      const a = q[k]; if (!blocked[a]) return a;
      const i = a % GW, j = (a - i) / GW;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj; if (ni >= 0 && nj >= 0 && ni < GW && nj < GH && !seen[nj * GW + ni]) { seen[nj * GW + ni] = 1; q.push(nj * GW + ni); } }
    }
    return c;
  }
  function los(ax, ay, bx, by) {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 5);
    for (let k = 1; k < n; k++) if (blocked[cellOf(ax + (bx - ax) * k / n, ay + (by - ay) * k / n)]) return false;
    return true;
  }
  function astar(s, t) {
    const g = new Float32Array(GW * GH).fill(Infinity), from = new Int32Array(GW * GH).fill(-1), done = new Uint8Array(GW * GH);
    const hf = c => { const a = Math.abs(c % GW - t % GW), b = Math.abs(Math.floor(c / GW) - Math.floor(t / GW)); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const heap = [[hf(s), s]]; g[s] = 0;
    const push = e => { heap.push(e); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    while (heap.length) {
      const c = pop()[1]; if (done[c]) continue; done[c] = 1;
      if (c === t) { const out = []; for (let k = t; k !== -1; k = from[k]) out.push(k); return out.reverse(); }
      const i = c % GW, j = (c - i) / GW;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
        const n = nj * GW + ni; if (blocked[n] || done[n]) continue;
        if (di && dj && (blocked[j * GW + ni] || blocked[nj * GW + i])) continue;
        const ng = g[c] + (di && dj ? 1.414 : 1); if (ng < g[n]) { g[n] = ng; from[n] = c; push([ng + hf(n), n]); }
      }
    }
    return null;
  }
  function findPath(sx, sy, tx, ty) {
    tx = Math.max(C, Math.min(W - C, tx)); ty = Math.max(C, Math.min(H - C, ty));
    let t = cellOf(tx, ty); if (blocked[t]) { t = nearestFree(t); ({ x: tx, y: ty } = center(t)); }
    const s = nearestFree(cellOf(sx, sy));
    if (los(sx, sy, tx, ty)) return [{ x: tx, y: ty }];
    const cells = astar(s, t); if (!cells) return [];
    const pts = [{ x: sx, y: sy }, ...cells.slice(1, -1).map(center), { x: tx, y: ty }], out = [];
    for (let i = 0; i < pts.length - 1;) { let j = pts.length - 1; while (j > i + 1 && !los(pts[i].x, pts[i].y, pts[j].x, pts[j].y)) j--; out.push(pts[j]); i = j; }
    return out;
  }

  // ---------- Rooms ----------
  const rooms = new Map();
  const rnd = n => Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 * n);
  const pick = a => a[rnd(a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const corruptFor = n => Math.max(1, Math.round(n / 3)); // about a third of the room (30-35% where a whole number allows)
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const BOTS = ['টুনি', 'মন্টু', 'পল্টু', 'ঝুমু', 'বল্টু', 'মিনু', 'গাবলু', 'চুমকি', 'রতন', 'শেফালি', 'কালু', 'পুতুল'];
  const GIRLS = new Set(['টুনি', 'ঝুমু', 'মিনু', 'চুমকি', 'শেফালি', 'পুতুল']);
  const LINES = ['আমি তো সারাক্ষণ কাজ করছিলাম!', '{x} এত চুপ কেন?', 'আমার সন্দেহ {x}', '{x} মিথ্যা বলছে', 'আমাকে কেন দেখছ সবাই?', 'প্রমাণ কোথায়?', '{x} কে আমি বাজারের দিকে ঘুরঘুর করতে দেখেছি', '{x}, তুমি তখন কোথায় ছিলে?', 'চোর ধরা না পড়লে শহর শেষ!', 'আমি {x} কে বিশ্বাস করি'];
  // gone: this phone's seat or room no longer exists, so the page should go back to the start
  const fail = (m, gone) => { throw Object.assign(new Error(m), { user: true, gone: !!gone }); };
  const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u200b\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n);
  const room = c => rooms.get(String(c || '').toUpperCase()) || fail('এই কোডে কোনো রুম নেই', 1);
  const seat = (r, token) => r.players.find(p => p.token === token) || fail(r.moved && r.moved.has(token) ? 'আপনার আইডি দিয়ে অন্য ফোন বা ব্রাউজার থেকে খেলায় ঢোকা হয়েছে' : 'আপনি এই রুমে নেই', 1);
  const digits = s => String(s == null ? '' : s).replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '');
  function newPin(r) { let pin; do pin = String(1000 + rnd(9000)); while (r.players.some(p => p.pin === pin)); return pin; }
  const nameFree = (r, name) => !r.players.some(p => p.name === name) && !(r.wait || []).some(w => w.name === name && !w.no);
  const living = r => r.players.filter(p => p.alive);
  const mates = (a, b) => a.role === 'corrupt' && b.role === 'corrupt';
  const visOf = (r, p) => r.dark && p.alive && p.role !== 'corrupt' ? DARKVIS : VIS; // when the lights are out, honest people see less

  function say(r, by, text) {
    r.msgs.push({ i: ++r.seq, by, text }); if (r.msgs.length > 300) r.msgs.shift();
    if (by && r.stat && r.phase !== 'lobby' && r.phase !== 'end') for (const q of r.players) if (q.id !== by && text.includes(q.name)) { const m = r.stat.names[by] = r.stat.names[by] || {}; m[q.id] = (m[q.id] || 0) + 1; }
  }
  function addPlayer(r, name, bot, g, dev, any) {
    if (!any && r.phase !== 'lobby') fail('খেলা চলছে। শেষ হলে আবার চেষ্টা করুন');
    name = clean(name, 16) || fail('আগে নাম লিখুন');
    if (!nameFree(r, name)) fail('এই নাম নেওয়া হয়ে গেছে, অন্য নাম দিন');
    const p = { id: 'p' + (++r.pid), token: crypto.randomUUID(), name, bot: !!bot, dev: bot ? null : clean(dev, 64) || null, pin: bot ? null : newPin(r), alive: true, role: null, seen: Date.now(), lastMsg: 0, x: SPAWN.x, y: SPAWN.y, vx: 0, vy: 0, path: [], work: 0, steals: 0, pts: 0, tc: 0, g: g === 'f' ? 'f' : g === 'm' ? 'm' : rnd(2) ? 'f' : 'm' };
    r.players.push(p); return p;
  }
  function create(name, g, dev) {
    let code; do code = Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ'[rnd(23)]).join(''); while (rooms.has(code));
    const r = { code, players: [], pid: 0, phase: 'lobby', round: 0, town: 0, start: 0, goal: 35, adj: 0, mins: 2, msgs: [], seq: 0, log: [], until: 0, touched: Date.now(), wait: [], wid: 0, tries: [], moved: new Set() };
    const p = addPlayer(r, name, false, g === 'f' ? 'f' : 'm', dev); r.host = p.id; rooms.set(code, r);
    return { code, token: p.token };
  }
  function join(code, name, g, dev) {
    const r = room(code), d = clean(dev, 64), now = Date.now(); g = g === 'f' ? 'f' : 'm';
    if (d) { // the same phone asking again (its answer got lost, or the page reloaded): give back what it already has
      const old = r.players.find(p => !p.bot && !p.left && p.dev === d); if (old) { old.seen = now; return { code: r.code, token: old.token, back: old.name }; }
      const w = r.wait.find(w => w.dev === d && !w.no); if (w) { w.seen = now; return { code: r.code, token: w.token, wait: true }; }
    }
    if (r.phase === 'lobby') { const p = addPlayer(r, name, false, g, d); say(r, null, p.name + ' রুমে ঢুকেছে'); return { code: r.code, token: p.token }; }
    // A game is on: ask the room's owner
    name = clean(name, 16) || fail('আগে নাম লিখুন');
    if (!nameFree(r, name)) fail('এই নাম নেওয়া হয়ে গেছে, অন্য নাম দিন');
    if (r.wait.length >= 30) fail('অনেকে অপেক্ষায় আছে, একটু পরে চেষ্টা করুন');
    const w = { id: 'w' + (++r.wid), token: crypto.randomUUID(), name, g, dev: d || null, seen: now };
    r.wait.push(w); return { code: r.code, token: w.token, wait: true };
  }
  // Back into the same seat with the short id, from any phone. The old phone loses the seat.
  function rejoin(code, pin, dev, now = Date.now()) {
    const r = room(code); r.tries = r.tries.filter(t => now - t < 60000);
    if (r.tries.length >= 10) fail('অনেকবার ভুল আইডি দেওয়া হয়েছে। এক মিনিট পরে চেষ্টা করুন');
    pin = digits(pin);
    const p = pin && r.players.find(q => !q.bot && q.pin === pin);
    if (!p) { r.tries.push(now); fail('এই রুমে এই আইডির কেউ নেই'); }
    r.moved.add(p.token); if (r.moved.size > 200) r.moved.delete(r.moved.values().next().value);
    p.token = crypto.randomUUID(); p.left = false; p.seen = r.touched = now; if (dev) p.dev = clean(dev, 64);
    say(r, null, p.name + ' আবার খেলায় ফিরে এসেছে');
    return { code: r.code, token: p.token, back: p.name };
  }
  // A phone waiting for the owner's answer asks here
  function status(code, token, cancel) {
    const r = room(code);
    if (r.players.some(p => p.token === token)) return { ok: true };
    const w = r.wait.find(w => w.token === token) || fail('অনুরোধটা আর নেই', 1);
    if (cancel || w.no) { r.wait = r.wait.filter(x => x !== w); if (w.no) fail('রুমের মালিক এখন ঢুকতে দেননি', 1); return { gone: true }; }
    w.seen = Date.now(); return { wait: true, phase: r.phase };
  }
  // Someone the owner let in while a game is on gets a role by chance, with the same odds as everyone else
  // (about a third Durnitibaj). Nobody is told which, not even the owner.
  function enlist(r, p, now) {
    const L = r.players.filter(q => q !== p && q.alive), bad = L.filter(q => q.role === 'corrupt').length, n = r.players.length;
    const thief = 2 * (bad + 1) < L.length + 1 && rnd(n) < corruptFor(n); // never so many that the Durnitibaj win on the spot
    if (thief) p.tc = (p.tc || 0) + 1;
    r.late = true;
    Object.assign(p, { role: thief ? 'corrupt' : 'honest', alive: true, work: 0, steals: 0, pts: 0, bells: 1, stealCd: now + T.first, holeCd: 0, bon: { surv: 0, frame: 0, sabo: 0, fix: 0 }, vote: null, ready: false, act: null, under: null, exitAt: 0, wit: null, mem: null, b: {}, path: [], vx: 0, vy: 0, at: now + 3000, talk: now + 5000 });
    const q = center(nearestFree(cellOf(SPAWN.x + rnd(80) - 40, SPAWN.y + rnd(40) - 20))); p.x = q.x; p.y = q.y; p.task = pickTask(r, p);
  }
  const startFor = r => Math.max(8, Math.min(30, 20 + r.adj));

  function go(r, phase, now) {
    r.phase = phase; r.began = now;
    r.until = phase === 'roam' ? 0 : now + 1000 * (phase === 'chat' ? r.mins * 60 : SECS[phase] || 0);
    r.players.forEach(p => { p.vote = null; p.ready = false; p.at = now + 1500 + rnd(6000); p.talk = now + (p.mem ? 1500 + rnd(3000) : 3000 + rnd(14000)); p.claimed = false; });
  }
  function pickTask(r, p) {
    const busy = new Set(r.players.filter(q => q !== p && q.alive).map(q => q.task));
    const far = TASKS.map((t, i) => i).filter(i => i !== p.task && dist(TASKS[i], p) > 220);
    const free = far.filter(i => !busy.has(i));
    return pick(free.length ? free : far.length ? far : TASKS.map((t, i) => i));
  }
  function startRoam(r, now) {
    const n = r.players.length;
    r.players.forEach((p, k) => {
      const a = k / n * Math.PI * 2, c = nearestFree(cellOf(SPAWN.x + Math.cos(a) * 55, SPAWN.y + Math.sin(a) * 28)), q = center(c);
      Object.assign(p, { x: q.x, y: q.y, vx: 0, vy: 0, path: [], act: null, under: null, exitAt: 0, wit: null, mem: null, b: {} });
      p.task = pickTask(r, p);
      if (p.role === 'corrupt') p.stealCd = Math.max(p.stealCd || 0, now + 6000);
    });
    r.loot = SHOPS.map(() => 0); r.shopCd = SHOPS.map(() => 0); r.meetOk = now + T.meetCd; r.meet = null; r.dark = false;
    go(r, 'roam', now);
  }
  function begin(r, now) {
    const n = r.players.length;
    if (n < MIN) fail('কমপক্ষে ৫ জন লাগবে। বট যোগ করতে পারেন');
    // Whoever has been the thief least often goes first, so over a few games everyone gets a turn.
    const bad = new Set(shuffle(r.players.slice()).sort((a, b) => (a.tc || 0) - (b.tc || 0)).slice(0, corruptFor(n)).map(p => p.id));
    r.players.forEach(p => Object.assign(p, { role: bad.has(p.id) ? 'corrupt' : 'honest', alive: true, work: 0, steals: 0, pts: 0, bells: 1, stealCd: now + T.first, holeCd: 0, task: -1 }));
    r.players.forEach(p => { if (p.role === 'corrupt') p.tc = (p.tc || 0) + 1; });
    r.stat = { votes: {}, meets: [], near: {}, names: {} }; r.pend = r.pendLoss = 0; r.flushAt = now + 15000; r.saboOk = now + 30000;
    r.players.forEach(p => { p.bon = { surv: 0, frame: 0, sabo: 0, fix: 0 }; });
    r.start = r.town = startFor(r); r.gain = TUNE.gain * (1 + corruptFor(n)) / (n - corruptFor(n)); r.goal = r.start + 15; r.round = 0; r.roamLeft = T.game;
    r.log = []; r.winner = r.result = null; r.msgs = []; r.last = now; r.late = false;
    startRoam(r, now);
  }
  function end(r, winner, why, now) { r.winner = winner; r.why = why; go(r, 'end', now); }
  function witness(r, p, k, now) {
    for (const o of r.players) if (o !== p && o.alive && o.under == null && !mates(p, o) && dist(o, p) <= visOf(r, o)) { o.wit = { t: p.id, k, until: now + T.wit }; o.mem = { t: p.id, k }; }
  }
  function meeting(r, p, reason, info, now) {
    if (now < r.meetOk) fail('একটু আগেই মিটিং হয়েছে, কয়েক সেকেন্ড পরে চেষ্টা করুন');
    r.round++; r.meet = { by: p.id, reason, info }; r.pend = r.pendLoss = 0;
    r.log.push({ round: r.round, reason, by: p.name, info, out: null, role: null, town: r.town });
    r.players.forEach(q => { q.act = null; q.path = []; q.vx = q.vy = 0; });
    say(r, null, reason === 'bell' ? `${p.name} ঘণ্টা বাজিয়ে মিটিং ডেকেছে!` : reason === 'loot' ? `${p.name} খুঁজে পেয়েছে: ${info} লুট হয়েছে!` : `${p.name} রিপোর্ট করেছে! সে কিছু একটা দেখেছে।`);
    go(r, 'chat', now);
  }
  function closeVotes(r, now) {
    const tally = {}; let skip = 0;
    living(r).forEach(p => p.vote && p.vote !== 'skip' ? (tally[p.vote] = (tally[p.vote] || 0) + 1) : p.vote && skip++);
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    const out = top[0] && top[0][1] >= skip && (!top[1] || top[0][1] > top[1][1]) ? r.players.find(p => p.id === top[0][0]) : null;
    const mv = {};
    living(r).forEach(p => { if (p.vote && p.vote !== 'skip') { mv[p.id] = p.vote; const m = r.stat.votes[p.id] = r.stat.votes[p.id] || {}; m[p.vote] = (m[p.vote] || 0) + 1; } });
    r.stat.meets.push(mv);
    r.result = { votes: living(r).map(p => ({ by: p.id, for: p.vote || null })), why: out ? null : !top[0] || skip > top[0][1] ? 'skip' : 'tie', out: out && out.id, role: out && out.role };
    if (out) { out.alive = false; if (out.role === 'honest') r.town = Math.max(0, r.town - MISS); }
    const left = living(r).filter(p => p.role === 'corrupt').length;
    r.result.left = r.late && left ? null : left;
    // Thieves who got through the meeting +2; thieves who voted an honest person out +3
    living(r).forEach(p => { if (p.role === 'corrupt') { p.pts += 2; p.bon.surv += 2; } });
    if (out && out.role === 'honest') r.result.votes.forEach(v => { const q = r.players.find(x => x.id === v.by); if (q && q.role === 'corrupt' && v.for === out.id) { q.pts += 3; q.bon.frame += 3; } });
    Object.assign(r.log[r.log.length - 1] || {}, { out: out && out.name, role: out && out.role, town: r.town });
    say(r, null, out ? `${out.name} বের হয়েছে। সে ছিল ${out.role === 'honest' ? 'সৎ, শহর ' + MISS + ' পয়েন্ট হারাল' : 'দুর্নীতিবাজ!'}` : 'ভোটে কেউ বের হয়নি');
    go(r, 'result', now);
  }
  function verdict(r) {
    const L = living(r), bad = L.filter(p => p.role === 'corrupt').length;
    if (!bad) return ['honest', 'সব দুর্নীতিবাজ ধরা পড়েছে'];
    if (r.town <= 0) return ['corrupt', 'শহরের সব সম্পদ চুরি হয়ে গেছে'];
    if (bad >= L.length - bad) return ['corrupt', 'দুর্নীতিবাজরা সৎদের সমান হয়ে গেছে'];
    if (r.town >= r.goal - 1e-9) return ['honest', 'কাজ করে শহর ঝলমলে হয়ে গেছে'];
    return null;
  }
  function move(p, dt) {
    let d = SPD * dt / 1000; p.vx = p.vy = 0;
    while (d > 0 && p.path.length) {
      const t = p.path[0], k = Math.hypot(t.x - p.x, t.y - p.y);
      if (k <= d) { p.x = t.x; p.y = t.y; p.path.shift(); d -= k; }
      else { p.vx = (t.x - p.x) / k * SPD; p.vy = (t.y - p.y) / k * SPD; p.x += (t.x - p.x) / k * d; p.y += (t.y - p.y) / k * d; d = 0; }
    }
  }
  function finish(r, p, now) {
    const a = p.act; p.act = null;
    if (a.k === 'task') {
      if (p.role === 'honest' && a.id === p.task) { const g = Math.min(r.goal, r.town + r.gain) - r.town; r.town += g; r.pend += g; p.work++; p.pts++; }
      p.task = pickTask(r, p);
    } else if (a.k === 'sabo') {
      if (!r.dark) { r.dark = true; r.darkUntil = now + T.dark; r.saboOk = now + T.saboCd; p.pts++; p.bon.sabo++; say(r, null, 'শহরের বাতি নিভে গেছে! যেকোনো ল্যাম্পপোস্টে গিয়ে বাতি ঠিক করুন'); }
    } else if (a.k === 'fix') {
      if (r.dark) { r.dark = false; p.pts++; p.bon.fix++; say(r, null, `${p.name} বাতি ঠিক করেছে! শহর আবার আলোকিত`); }
    } else if (a.k === 'steal') {
      // Nobody is told. The loss shows in the town score only at the next 15-second update, mixed in with the work done;
      // honest people have to find the looted shop or catch the thief in the act.
      const lost = Math.min(DMG, r.town); r.town -= lost; r.pendLoss = (r.pendLoss || 0) + lost;
      p.steals++; p.pts += 2; p.stealCd = now + T.stealCd; r.shopCd[a.id] = now + T.shopCd; r.loot[a.id] = now + T.loot;
    }
  }
  function surface(r, p, now) { p.under = null; p.holeCd = now + T.holeCd; witness(r, p, 'hole', now); }
  function walkTo(p, x, y) { p.path = findPath(p.x, p.y, x, y); }
  function botRoam(r, p, now) {
    const b = p.b;
    const others = () => r.players.filter(o => o !== p && o.alive && o.under == null && !mates(p, o) && dist(o, p) <= VIS);
    if (p.act && p.act.k === 'steal' && others().length && rnd(100) < 70) { p.act = null; b.shop = null; return; } // someone is coming: stop and act normal
    if (p.act || p.exitAt) return;
    if (p.under != null) {
      if (b.exit != null && b.exit !== p.under) { p.exitTo = b.exit; p.exitAt = now + T.hole; b.exit = null; b.peek = 0; return; }
      if (!others().length) { surface(r, p, now); return; } // peeked, nobody around: come up
      if (!b.peek) b.peek = now + 2000 + rnd(4000);
      if (now > b.peek) { b.peek = 0; if (rnd(100) < 50) b.exit = pick(HOLES.map((h, i) => i).filter(i => i !== p.under)); else surface(r, p, now); }
      return;
    }
    const goTo = (t, near = 18) => { if (dist(p, t) <= near) return true; if (!p.path.length || b.dest !== t) { b.dest = t; walkTo(p, t.x, t.y); } return false; };
    if (p.role === 'honest' || !p.alive) {
      if (p.alive) {
        if (p.wit && p.wit.until > now && b.wt !== p.wit.until) { b.wt = p.wit.until; b.rep = rnd(100) < 60 ? now + 1500 + rnd(3000) : 0; }
        if (b.rep && now >= b.rep) { b.rep = 0; if (now >= r.meetOk) return meeting(r, p, 'saw', null, now); }
        const l = SHOPS.findIndex((s, i) => r.loot[i] > now && dist(s, p) <= VIS);
        if (l >= 0 && b.lootSeen !== r.loot[l]) { b.lootSeen = r.loot[l]; b.loot = rnd(100) < 60 ? l : null; }
        if (b.loot != null) { if (r.loot[b.loot] <= now) b.loot = null; else if (goTo(SHOPS[b.loot], 24)) { const nm = SHOPS[b.loot].n; b.loot = null; if (now >= r.meetOk) return meeting(r, p, 'loot', nm, now); } return; }
      }
      if (p.role === 'honest' && p.alive && r.dark) { const L = TASKS.map((t, i) => i).filter(i => TASKS[i].k === 'lamp'), li = L.reduce((m, i) => dist(TASKS[i], p) < dist(TASKS[m], p) ? i : m, L[0]); if (goTo(TASKS[li])) p.act = { k: 'fix', id: li, until: now + T.fix, dur: T.fix }; return; }
      if (p.role === 'honest' && p.alive) {
        if (b.shop == null && now >= p.stealCd && rnd(10000) < 1) b.shop = pick(SHOPS.map((s, i) => i).filter(i => r.shopCd[i] <= now));
        if (b.shop != null) { if (r.shopCd[b.shop] > now) b.shop = null; else if (goTo(SHOPS[b.shop], 20)) { if (!others().length) p.act = { k: 'steal', id: b.shop, until: now + T.steal, dur: T.steal }; b.shop = null; } return; }
      }
      if (p.role === 'honest' && goTo(TASKS[p.task])) p.act = { k: 'task', id: p.task, until: now + T.task, dur: T.task };
      return;
    }
    // corrupt
    if (now >= p.stealCd) {
      if (b.shop == null || r.shopCd[b.shop] > now) { b.shop = pick(SHOPS.map((s, i) => i).filter(i => r.shopCd[i] <= now)); b.hole = null; b.wait = 0; if (b.shop == null) return; }
      const s = SHOPS[b.shop];
      if (b.hole == null && dist(p, s) > 450 && rnd(100) < 60) {
        const hin = HOLES.reduce((m, h, i) => dist(h, p) < dist(HOLES[m], p) ? i : m, 0), hout = HOLES.reduce((m, h, i) => dist(h, s) < dist(HOLES[m], s) ? i : m, 0);
        b.hole = hin !== hout && dist(HOLES[hin], p) < 250 && now >= p.holeCd ? { in: hin, out: hout } : false;
      }
      if (b.hole) { if (goTo(HOLES[b.hole.in], 10)) { if (!others().length) { p.under = b.hole.in; p.x = HOLES[b.hole.in].x; p.y = HOLES[b.hole.in].y; p.path = []; witness(r, p, 'hole', now); b.exit = b.hole.out; b.hole = false; } else b.hole = false; } return; }
      if (goTo(s, 20)) {
        if (!others().length) { p.act = { k: 'steal', id: b.shop, until: now + T.steal, dur: T.steal }; b.shop = null; b.hole = null; }
        else { if (!b.wait) b.wait = now + 2500 + rnd(3000); if (now > b.wait) { b.shop = null; b.wait = 0; } }
      }
      return;
    }
    if (!r.dark && now >= r.saboOk && (b.sabo != null || rnd(1000) < 4)) { if (b.sabo == null) { const L = TASKS.map((t, i) => i).filter(i => TASKS[i].k === 'lamp'); b.sabo = L.reduce((m, i) => dist(TASKS[i], p) < dist(TASKS[m], p) ? i : m, L[0]); } if (goTo(TASKS[b.sabo])) { p.act = { k: 'sabo', id: b.sabo, until: now + T.sabo, dur: T.sabo }; b.sabo = null; } return; }
    b.sabo = null;
    if (goTo(TASKS[p.task]) && rnd(100) < 2) p.act = { k: 'task', id: p.task, until: now + T.task, dur: T.task };
  }
  function bots(r, now) {
    for (const p of r.players) {
      if (!p.bot) continue;
      if (r.phase === 'roam') { botRoam(r, p, now); if (r.phase !== 'roam') return; continue; }
      if (!p.alive) continue;
      if (r.phase === 'vote' && !p.vote && now > p.at) {
        const c = living(r).filter(q => q !== p && !mates(p, q)), ok = id => c.some(q => q.id === id);
        const claims = (r.claims || []).filter(x => x.t !== p.id && ok(x.t)), cast = living(r).map(q => q.vote).filter(ok);
        p.vote = p.role === 'honest' && p.mem && ok(p.mem.t) ? p.mem.t : claims.length && rnd(100) < 45 ? pick(claims).t : cast.length && rnd(100) < 45 ? pick(cast) : rnd(100) < 50 || !c.length ? 'skip' : pick(c).id;
      }
      if (r.phase === 'chat' && now > p.talk) {
        const o = living(r).filter(q => q !== p);
        let line = null;
        if (!p.claimed) {
          p.claimed = true;
          const lie = p.role === 'corrupt' && rnd(100) < 45 ? pick(o.filter(q => !mates(p, q))) : null;
          const t = p.role === 'honest' && p.mem ? r.players.find(q => q.id === p.mem.t) : lie;
          if (t && t.alive) { (r.claims = r.claims || []).push({ by: p.id, t: t.id }); line = `আমি ${t.name} কে ${p.role === 'honest' && p.mem.k === 'hole' ? 'ম্যানহোলে ঢুকতে' : 'চুরি করতে'} দেখেছি!`; }
        }
        if (!line && o.length) line = pick(LINES).replace('{x}', pick(o).name);
        if (line) say(r, p.id, line);
        p.talk = now + 12000 + rnd(25000);
      }
    }
  }
  function roam(r, now, dt) {
    r.roamLeft -= dt;
    if (now >= r.flushAt) { r.pend = r.pendLoss = 0; r.flushAt = now + 15000; }
    if (r.dark && now >= r.darkUntil) { r.dark = false; say(r, null, 'বাতি আবার নিজে থেকেই জ্বলে উঠেছে'); }
    bots(r, now); if (r.phase !== 'roam') return;
    for (const p of r.players) {
      if (p.exitAt && now >= p.exitAt) { const h = HOLES[p.exitTo]; p.exitAt = 0; p.under = p.exitTo; p.x = h.x; p.y = h.y; }
      if (p.act) {
        if (p.act.k === 'steal') witness(r, p, 'steal', now);
        if (now >= p.act.until) finish(r, p, now);
      } else if (p.under == null) move(p, dt);
    }
    const A = r.players.filter(p => p.alive && p.under == null);
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (dist(A[i], A[j]) <= VIS) { const k = [A[i].id, A[j].id].sort().join('|'); r.stat.near[k] = (r.stat.near[k] || 0) + dt; }
    const v = verdict(r);
    if (v) return end(r, v[0], v[1], now);
    if (r.roamLeft <= 0) end(r, r.town >= r.start ? 'honest' : 'corrupt', 'সময় শেষ', now);
  }
  function tick(now = Date.now()) {
    for (const r of rooms.values()) {
      const dt = Math.min(300, now - (r.last || now)); r.last = now;
      if (now - r.touched > 3600e3) { rooms.delete(r.code); continue; }
      if (r.wait.length) r.wait = r.wait.filter(w => now - w.seen < 30000);
      if (r.phase === 'lobby' || r.phase === 'end') continue;
      if (r.phase === 'roam') { roam(r, now, dt); continue; }
      bots(r, now);
      const L = living(r), over = now >= r.until, people = L.filter(p => !p.bot);
      if (r.phase === 'chat') { if (over || (people.length ? people.filter(p => p.ready).length * 2 > people.length : now - r.began > 8000)) go(r, 'vote', now); }
      else if (r.phase === 'vote') { if (over || L.every(p => p.vote)) closeVotes(r, now); }
      else if (r.phase === 'result' && over) { const v = verdict(r); v ? end(r, v[0], v[1], now) : startRoam(r, now); }
    }
  }
  function act(code, token, type, v, now = Date.now()) {
    const r = room(code), p = seat(r, token);
    const host = () => r.host === p.id || fail('শুধু রুমের মালিক এটা পারেন');
    const inLobby = () => r.phase === 'lobby' || fail('খেলা শুরু হয়ে গেছে');
    const roaming = () => r.phase === 'roam' || fail('এখন এটা করা যাবে না');
    const alive = () => p.alive || fail('আপনি এখন ভূত');
    const bad = () => (p.role === 'corrupt' && p.alive) || fail('এটা শুধু দুর্নীতিবাজরা পারে');
    const near = (t, d = NEAR) => dist(p, t) <= d || fail('আরও কাছে যান');
    const can = ph => (r.phase === ph || fail('এই ধাপ শেষ হয়ে গেছে')) && (p.alive || fail('আপনি এখন ভূত, শুধু দেখতে পারবেন'));
    if (type === 'move') {
      roaming(); if (p.under != null || !v) return;
      const x = Number(v.x), y = Number(v.y); if (!isFinite(x) || !isFinite(y)) return;
      p.act = null; walkTo(p, x, y);
    }
    else if (type === 'task') {
      roaming(); const t = TASKS[v] || fail('কাজ পাওয়া যায়নি'); near(t);
      if (p.under != null || p.act) return;
      if (p.role === 'honest' && v !== p.task) fail('এটা এখন আপনার কাজ নয়');
      if (!p.alive && p.role !== 'honest') fail('আপনি এখন ভূত');
      p.path = []; p.act = { k: 'task', id: v, until: now + T.task, dur: T.task };
    }
    else if (type === 'sabo') {
      roaming(); bad(); const t = TASKS[v]; (t && t.k === 'lamp') || fail('ল্যাম্পপোস্টের কাছে যান'); near(t);
      if (p.under != null || p.act) return;
      if (r.dark) fail('বাতি তো এখন নেভানোই আছে');
      if (now < r.saboOk) fail('একটু পরে আবার নাশকতা করা যাবে');
      p.path = []; p.act = { k: 'sabo', id: v, until: now + T.sabo, dur: T.sabo };
    }
    else if (type === 'fix') {
      roaming(); alive(); p.role === 'honest' || fail('এটা সৎদের কাজ'); const t = TASKS[v]; (t && t.k === 'lamp') || fail('ল্যাম্পপোস্টের কাছে যান'); near(t);
      if (p.under != null || p.act) return;
      if (!r.dark) fail('বাতি তো জ্বলছেই');
      p.path = []; p.act = { k: 'fix', id: v, until: now + T.fix, dur: T.fix };
    }
    else if (type === 'steal') {
      roaming(); alive(); const s = SHOPS[v] || fail('দোকান পাওয়া যায়নি'); near(s);
      if (p.under != null || p.act) return;
      if (now < p.stealCd) fail('এখনই আবার চুরি করা যাবে না');
      if (r.shopCd[v] > now) fail('এই দোকানে এখন নেওয়ার মতো কিছু নেই');
      p.path = []; p.act = { k: 'steal', id: v, until: now + T.steal, dur: T.steal };
    }
    else if (type === 'hole') {
      roaming(); bad(); const h = HOLES[v] || fail('ম্যানহোল পাওয়া যায়নি'); near(h, 30);
      if (p.under != null || p.act) return;
      if (now < p.holeCd) fail('একটু পরে আবার ঢোকা যাবে');
      p.path = []; p.vx = p.vy = 0; p.x = h.x; p.y = h.y; p.under = v; witness(r, p, 'hole', now);
    }
    else if (type === 'go') {
      roaming(); bad(); if (p.under == null || p.exitAt) return;
      if (!HOLES[v] || v === p.under) fail('অন্য একটা ম্যানহোল বাছুন');
      p.exitTo = v; p.exitAt = now + T.hole;
    }
    else if (type === 'up') { roaming(); bad(); if (p.under == null || p.exitAt) return; surface(r, p, now); }
    else if (type === 'report') {
      roaming(); alive(); if (p.under != null) return;
      if (p.wit && p.wit.until > now) return meeting(r, p, 'saw', null, now);
      const l = SHOPS.findIndex((s, i) => r.loot[i] > now && dist(s, p) <= NEAR + 10);
      if (l >= 0) return meeting(r, p, 'loot', SHOPS[l].n, now);
      fail('রিপোর্ট করার মতো কিছু দেখেননি');
    }
    else if (type === 'bell') {
      roaming(); alive(); near(BELL, 40);
      if (p.under != null) return;
      if (!p.bells) fail('আপনি আগেই ঘণ্টা বাজিয়েছেন');
      meeting(r, p, 'bell', null, now); p.bells--;
    }
    else if (type === 'ready') { can('chat'); p.ready = !!v; }
    else if (type === 'vote') { can('vote'); if (v === 'skip' || living(r).some(q => q.id === v && q !== p)) p.vote = v; }
    else if (type === 'say') {
      if (r.phase !== 'lobby' && r.phase !== 'end') can('chat');
      v = clean(v, 200); if (!v) return;
      if (now - p.lastMsg < 500) fail('একটু আস্তে লিখুন'); p.lastMsg = now; say(r, p.id, v);
    }
    else if (type === 'start') { host(); inLobby(); begin(r, now); }
    else if (type === 'again') {
      host(); if (r.phase === 'end') {
        r.phase = 'lobby'; r.msgs = [];
        // keep people whose phone only dropped for a while; they show as offline and the owner can remove them
        r.players = r.players.filter(q => q.bot || (!q.left && now - q.seen < 300000)); r.players.forEach(q => { q.alive = true; q.role = null; });
        const w = r.wait.filter(x => !x.no); r.wait = []; // the lobby is open again: everyone who was waiting comes in
        for (const x of w) { try { addPlayer(r, x.name, false, x.g, x.dev).token = x.token; } catch (e) {} }
      }
    }
    else if (type === 'admit') {
      host(); const w = r.wait.find(x => x.id === v && !x.no) || fail('অনুরোধটা আর নেই');
      r.wait = r.wait.filter(x => x !== w); // first, so the request does not hold its own name
      let q; try { q = addPlayer(r, w.name, false, w.g, w.dev, true); } catch (e) { r.wait.push(w); throw e; }
      q.token = w.token;
      if (r.phase !== 'lobby' && r.phase !== 'end') enlist(r, q, now);
      say(r, null, q.name + ' খেলায় যোগ দিয়েছে');
    }
    else if (type === 'deny') { host(); const w = r.wait.find(x => x.id === v); if (w) w.no = true; }
    else if (type === 'stop') { host(); (r.phase !== 'lobby' && r.phase !== 'end') || fail('এখন কোনো খেলা চলছে না'); r.players.forEach(q => { if (q.role === 'corrupt') q.tc = Math.max(0, (q.tc || 0) - 1); }); end(r, null, 'রুমের মালিক খেলা থামিয়ে দিয়েছেন। কেউ জেতেনি, কেউ হারেনি', now); }
    else if (type === 'bot') { host(); inLobby(); { const nm = shuffle(BOTS.filter(b => !r.players.some(q => q.name === b)))[0] || fail('আর বট নেই'); addPlayer(r, nm, true, GIRLS.has(nm) ? 'f' : 'm'); } }
    else if (type === 'kick') { host(); inLobby(); if (v !== p.id) r.players = r.players.filter(q => q.id !== v); }
    else if (type === 'set') { host(); inLobby(); if (v && Number.isInteger(v.adj)) r.adj = Math.max(-9, Math.min(15, v.adj)); if (v && Number.isInteger(v.mins)) r.mins = Math.max(1, Math.min(8, v.mins)); }
    else if (type === 'leave') {
      if (r.phase === 'lobby') r.players = r.players.filter(q => q !== p); else { p.seen = 0; p.left = true; }
      // Only the room's creator runs the room. The job passes on only if the creator leaves on purpose.
      if (r.host === p.id) { const n = r.players.find(q => q !== p && !q.bot && now - q.seen < 15000); if (n) { r.host = n.id; say(r, null, `রুমের মালিক চলে গেছে। এখন রুমের মালিক ${n.name}`); } }
    }
  }
  const rd = v => Math.round(v);
  // Only what this one player is allowed to know leaves here: others' positions only within sight.
  function view(code, token, since = 0, now = Date.now()) {
    const r = room(code), me = seat(r, token);
    me.seen = r.touched = now; const fin = r.phase === 'end', lob = r.phase === 'lobby', n = r.players.length, ghost = !me.alive, roam = r.phase === 'roam';
    const blind = roam && me.alive && me.under != null && !!me.exitAt, mv = visOf(r, me);
    return {
      code: r.code, phase: r.phase, round: r.round, left: Math.max(0, r.until - now), host: r.host, mins: r.mins, adj: r.adj,
      town: lob ? startFor(r) : Math.floor(Math.max(0, r.town - (roam ? (r.pend || 0) - (r.pendLoss || 0) : 0)) + 1e-9), start: lob ? startFor(r) : r.start, goal: lob ? startFor(r) + 15 : r.goal, roamLeft: Math.max(0, r.roamLeft || 0), meetOk: Math.max(0, (r.meetOk || 0) - now),
      corrupt: corruptFor(n), min: MIN, maxBots: BOTS.length, winner: fin ? r.winner : null, why: fin ? r.why : null, result: r.phase === 'result' ? r.result : null, log: r.log,
      meet: !lob && !roam && !fin ? r.meet : null,
      me: {
        id: me.id, pin: me.pin, role: me.role, alive: me.alive, vote: me.vote, ready: me.ready, work: me.work, steals: me.steals, pts: me.pts || 0,
        x: rd(me.x), y: rd(me.y), vx: rd(me.vx || 0), vy: rd(me.vy || 0), task: me.task, under: me.under, travel: !!me.exitAt, to: me.exitAt ? me.exitTo : null,
        act: me.act ? { k: me.act.k, id: me.act.id, left: Math.max(0, me.act.until - now), dur: me.act.dur } : null,
        vis: mv, stealCd: Math.max(0, (me.stealCd || 0) - now), holeCd: Math.max(0, (me.holeCd || 0) - now), bells: me.bells || 0,
        wit: me.alive && me.wit && me.wit.until > now ? { t: me.wit.t, k: me.wit.k, left: me.wit.until - now } : null
      },
      seen: roam && !blind ? r.players.filter(p => p !== me && p.under == null && (ghost || (p.alive && dist(p, me) <= mv))).map(p => ({ id: p.id, x: rd(p.x), y: rd(p.y), vx: rd(p.vx || 0), vy: rd(p.vy || 0), act: p.act ? (p.act.k === 'steal' ? 'steal' : 'task') : null, ghost: !p.alive })) : [],
      loot: roam && !blind ? SHOPS.map((s, i) => i).filter(i => r.loot[i] > now && (ghost || dist(SHOPS[i], me) <= mv)) : [],
      dark: roam && !!r.dark, darkLeft: roam && r.dark ? Math.max(0, r.darkUntil - now) : 0, saboLeft: roam ? Math.max(0, (r.saboOk || 0) - now) : 0,
      players: r.players.map(p => ({
        id: p.id, name: p.name, bot: p.bot, alive: p.alive, online: p.bot || now - p.seen < 15000, tc: lob || fin ? p.tc || 0 : 0, g: p.g,
        done: r.phase === 'vote' ? !!p.vote : r.phase === 'chat' ? !!p.ready : false,
        role: !lob && (fin || !p.alive || (me.role === 'corrupt' && p.role === 'corrupt')) ? p.role : null,
        ...(fin ? { work: p.work, steals: p.steals, pts: p.pts || 0, bon: p.bon } : {})
      })),
      stat: fin ? r.stat : null,
      reqs: r.host === me.id ? r.wait.filter(w => !w.no).map(w => ({ id: w.id, name: w.name })) : [],
      msgs: r.msgs.filter(m => m.i > since)
    };
  }
  const E = { create, join, rejoin, status, act, view, tick, rooms, MAP, findPath, T };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.Engine = E;
})(globalThis);
