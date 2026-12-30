// Online play. Two ways to connect behind one interface:
//  - on its own website: browsers connect directly to each other (WebRTC, introduced by a PeerJS server)
//  - inside Claude: the artifact's built-in room, for people who were invited to it
// Everyone shares a small object: slow facts (name, car, room state) and a fast state 20 times a second.
{
  const MAX = 6, PRE = 'sidewinder-coast-v2-', CFG = window.SIDEWINDER_NET || {}, now = () => Date.now();
  const N = window.Net = { on: false, host: false, me: '', code: '', pub: false, peers: new Map(), hostId: '', change() { }, closed() { }, MAX };
  let impl = null, off = new Map();
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rand = n => { const a = crypto.getRandomValues(new Uint32Array(n)); return [...a].map(v => letters[v % letters.length]).join(''); };

  // ---- everything from other players is checked before use ----
  const num = (v, lo, hi, d = 0) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d, hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
  const text = (v, n) => typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, n) : '';
  const LOOKS = ['finish', 'livery', 'wheel', 'rimsize', 'width', 'kit', 'front', 'diffuser', 'spoiler', 'hood', 'roof', 'exhaust', 'tint', 'hl', 'pl', 'glow', 'skin'];
  function cleanBuild(car, b) {
    const P = Cars.PARTS, s = Cars.stockBuild(car); if (!b || typeof b !== 'object') return s; const pick = (k, l) => { if (l.some(e => String(e[0]) === String(b[k]))) s[k] = ['kit', 'rimsize', 'width'].includes(k) ? +b[k] : b[k]; };
    for (const k of ['paint', 'paint2', 'paint3', 'rim', 'cal', 'smoke']) s[k] = hex(b[k], s[k]); for (const k of LOOKS) pick(k, P[k]);
    s.num = text(b.num, 2); s.plate = text(b.plate, 8).toUpperCase(); s.ride = num(b.ride, -9, 4); s.camber = num(b.camber, 0, 9); return s;
  }
  N.pack = b => { const o = {}; for (const k of ['paint', 'paint2', 'paint3', 'rim', 'cal', 'smoke', ...LOOKS, 'num', 'plate', 'ride', 'camber']) o[k] = b[k]; return o; };
  function facts(d) { // name, car, build, ready
    const c = {}; if ('n' in d) c.name = text(d.n, 14); if ('c' in d) { c.car = typeof d.c === 'string' && Object.hasOwn(Cars.CARS, d.c) ? d.c : 'kestrel'; c.build = cleanBuild(c.car, d.b); if (N.pub) c.build.plate = 'COAST'; } if ('w' in d && d.w && typeof d.w === 'object') { const id = typeof d.w.id === 'string' && Object.hasOwn(Planes.PLANES, d.w.id) ? d.w.id : 'gull', k = Planes.stock(id); c.wing = { id, paint: hex(d.w.paint, k.paint), paint2: hex(d.w.paint2, k.paint2), trail: hex(d.w.trail, k.trail) }; } if ('fin' in d) c.fin = d.fin === null ? null : num(d.fin, 0, 36000, null); if ('rid' in d) c.rid = num(d.rid, 0, 1e9); return c;
  }
  const courseOf = g => { const L = g.ev === 'air' ? World.air : World.course; return typeof g.cs === 'string' && Object.hasOwn(L, g.cs) ? g.cs : g.ev === 'air' ? 'coast' : 'island'; };
  function game(g) { // only ever taken from the host
    if (!g || typeof g !== 'object') return null; return { ph: g.ph === 'go' ? 'go' : 'lobby', ev: ['race', 'cruise', 'drift', 'air', 'sky'].includes(g.ev) ? g.ev : 'race', cs: courseOf(g), rid: num(g.rid, 0, 1e9), at: num(g.at, 0, 1e14), time: ['golden', 'day', 'night'].includes(g.time) ? g.time : 'golden', rain: g.rain === true, grid: Array.isArray(g.grid) ? g.grid.filter(x => typeof x === 'string').slice(0, MAX) : [] };
  }
  const LIM = [6000, 1200, 6000, 1e6, 7, 14, 260, 260, 260, 1.2, 1e12, 1e8, 1e9, 15];
  function motion(p, a) { // [x,y,z,yaw,pitch,roll,vx,vy,vz,steer,clock,progress,score,flags]
    if (!Array.isArray(a) || a.length < 14) return; const v = LIM.map((l, i) => num(a[i], i === 10 ? 0 : -(l === 1e12 ? 1e14 : l), i === 10 ? 1e14 : l, NaN)); if (v.some(Number.isNaN)) return;
    const last = p.snaps[p.snaps.length - 1]; if (last && v[10] <= last[10]) return; const lag = now() - v[10]; p.off = p.off === undefined ? lag : Math.min(p.off + .4, lag); p.snaps.push(v); if (p.snaps.length > 24) p.snaps.shift(); p.prog = v[11]; p.score = v[12]; p.seen = now();
  }
  const add = id => { let p = N.peers.get(id); if (!p) { p = { id, name: '', car: 'kestrel', build: Cars.stockBuild('kestrel'), snaps: [], prog: 0, score: 0, fin: null, rid: 0, ver: 0, seen: now() }; N.peers.set(id, p); } return p; };
  function apply(id, d) { if (id === N.me || !d || typeof d !== 'object') return; const p = add(id); if (d.s) motion(p, d.s); const f = facts(d); if (Object.keys(f).length) { if (f.car || f.wing) p.ver++; Object.assign(p, f); N.change(); } if (d.g && id === N.hostId) { const g = game(d.g); if (g) { N.game = g; if (d.hc) N.hostOff = undefined; N.change(); } } }
  const drop = id => { if (N.peers.delete(id)) N.change(); };
  // Host clock as seen here, so every countdown ends together
  N.hostNow = () => N.host ? now() : now() - (N.clock ?? N.peers.get(N.hostId)?.off ?? 0);

  const mine = {};
  N.share = d => { Object.assign(mine, d); if (N.on) impl.meta(d); };
  N.move = s => { if (N.on) impl.fast(s); };
  N.setGame = g => { if (!N.host) return; N.game = game(g); N.share({ g }); N.change(); };
  N.leave = why => { if (!impl) return; const i = impl; impl = null; N.on = false; i.stop(); N.peers.clear(); N.game = null; N.host = false; N.code = ''; delete mine.g; if (why) N.closed(why); };
  const begin = (i, o) => { impl = i; N.peers.clear(); Object.assign(N, { on: true, tried: null, wasHost: undefined, game: { ph: 'lobby', ev: 'race', cs: 'island', rid: 0, at: 0, time: 'golden', rain: false, grid: [] }, clock: undefined }, o); };

  // ---- website: direct browser-to-browser connections, the host passes messages on ----
  function lib() { return window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = CFG.lib || 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = () => no(Error('Online play could not load')); document.head.append(s); }); }
  const MSG = { 'peer-unavailable': 'No room with that code', 'unavailable-id': 'taken', 'browser-incompatible': 'This browser does not support online play', network: 'Could not reach the matchmaking server', 'server-error': 'The matchmaking server is not answering', 'socket-error': 'Could not reach the matchmaking server', 'socket-closed': 'Could not reach the matchmaking server' };
  const open = id => new Promise((ok, no) => { let up = false; const p = new Peer(id, { debug: 0, ...CFG.peer }), t = setTimeout(() => { p.destroy(); no(Error('Could not reach the matchmaking server')); }, 12000); p.on('open', () => { clearTimeout(t); up = true; ok(p); }); p.on('error', e => { clearTimeout(t); if (!up) { p.destroy(); no(Error(MSG[e.type] || 'Could not connect')); } }); });
  async function p2pHost(code, pub) {
    await lib(); const peer = await open(PRE + code), links = new Map(), send = (c, m) => { if (c?.open) try { c.send(m); } catch (e) { } };
    // Positions use the quick channel; the main one carries them too, often enough to play on if the quick one never opens
    const pos = (l, id, a) => { const n = now(); if (l.fast?.open) send(l.fast, [id, a]); l.sent = l.sent || {}; if (n - (l.sent[id] || 0) > (l.fast?.open ? 240 : 75)) { l.sent[id] = n; send(l.meta, { from: id, d: { s: a } }); } };
    const all = (m, not) => { for (const [id, l] of links) if (id !== not) send(l.meta, m); };
    peer.on('connection', c => {
      const id = c.peer.replace(PRE, ''); if (c.label === 'fast') { const l = links.get(id); if (!l) { c.close(); return; } l.fast = c; c.on('data', a => { if (!links.has(id)) return; apply(id, { s: a }); for (const [o, k] of links) if (o !== id) pos(k, id, a); }); return; }
      c.on('open', () => { if (links.size >= MAX - 1) { send(c, { full: 1 }); setTimeout(() => c.close(), 400); return; } const everyone = { [N.me]: { ...mine } }; for (const [o, l] of links) everyone[o] = l.facts; links.set(id, { meta: c, facts: {} }); send(c, { hi: id, all: everyone, t: now() }); add(id); N.change(); });
      let budget = 90, heard = now(), beat = now(); const tick = setInterval(() => { const n = now(); budget = 90; if (n - beat > 5000) heard = n; beat = n; if (n - heard > 30000) { c.close(); bye(); } }, 1000); // a sleeping phone is not a lost player
      c.on('data', d => { const l = links.get(id); if (!l || !d || typeof d !== 'object' || budget-- < 0) return; heard = now(); if (d.quit) return bye(); if (d.ping) { send(c, { pong: d.ping, t: now() }); return; } if (Array.isArray(d.s)) { apply(id, { s: d.s }); for (const [o, k] of links) if (o !== id) pos(k, id, d.s); return; } const f = {}; for (const k of ['n', 'c', 'b', 'w', 'fin', 'rid']) if (k in d) f[k] = d[k]; if (JSON.stringify(f).length > 2500) return; Object.assign(l.facts, f); apply(id, f); all({ from: id, d: f }, id); });
      const bye = () => { clearInterval(tick); if (links.get(id)?.meta !== c) return; links.delete(id); drop(id); all({ bye: id }); }; c.on('close', bye); c.on('error', bye); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') bye(); });
    });
    const revive = setInterval(() => { if (impl === me && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (e) { } }, 3000); // keep the room findable after the phone slept or changed network
    const me = { meta: d => all({ from: N.me, d }), fast: s => { for (const l of links.values()) pos(l, N.me, s); }, stop: () => { clearInterval(revive); all({ over: 1 }); setTimeout(() => peer.destroy(), 150); } };
    begin(me, { host: true, me: code, hostId: code, code, pub }); return true;
  }
  async function p2pJoin(code, pub) {
    await lib(); const peer = await open(PRE + 'p' + rand(9).toLowerCase()), self = peer.id.replace(PRE, '');
    return new Promise((ok, no) => {
      let live = false; const fail = m => { peer.destroy(); no(Error(m)); }, t = setTimeout(() => fail('Could not connect to that player. Some school and work networks block it'), 14000);
      peer.on('error', e => { if (!live) { clearTimeout(t); fail(MSG[e.type] || 'Could not connect'); } });
      const c = peer.connect(PRE + code, { label: 'meta', reliable: true, serialization: 'json' }); let f, fAt = 0, sent = 0, beat = now(), best = 1e9, timer, heard = now(); const quick = () => { fAt = now(); try { f?.close(); } catch (e) { } f = peer.connect(PRE + code, { label: 'fast', reliable: false, serialization: 'json' }); f?.on('data', a => { if (Array.isArray(a) && typeof a[0] === 'string' && N.peers.has(a[0])) apply(a[0], { s: a[1] }); }); };
      const end = why => { clearInterval(timer); if (live && impl === me) N.leave(why); };
      const me = { meta: d => { const { g, ...r } = d; if (c.open) c.send(r); }, fast: s => { const n = now(), q = f?.open; if (q && (f.dataChannel?.bufferedAmount || 0) < 20000) f.send(s); if (c.open && n - sent > (q ? 240 : 75)) { sent = n; c.send({ s }); } }, stop: () => { clearInterval(timer); if (c.open) c.send({ quit: 1 }); setTimeout(() => peer.destroy(), 120); } };
      c.on('data', d => {
        if (!d || typeof d !== 'object') return; if (d.full) { clearTimeout(t); fail('That room is full'); return; }
        if (d.hi) { clearTimeout(t); live = true; begin(me, { host: false, me: self, hostId: code, code, pub }); for (const id of Object.keys(d.all || {}).slice(0, MAX)) apply(id, d.all[id]); add(code); me.meta(mine); quick(); const ping = () => { const n = now(); if (n - beat > 5000) heard = n; beat = n; if (!f?.open && n - fAt > 12000 && !peer.disconnected && !peer.destroyed) quick(); if (n - heard > 30000) return end('Lost connection to the host'); if (c.open) c.send({ ping: now() }); }; ping(); timer = setInterval(ping, 1500); ok(true); return; }
        heard = now(); if (d.pong) { const rtt = now() - d.pong; if (rtt < best) { best = rtt; N.clock = now() - rtt / 2 - d.t; } N.ping = rtt; return; }
        if (d.from) apply(String(d.from), d.d); if (d.bye) drop(String(d.bye)); if (d.over) end('The host closed the room');
      });
      c.on('close', () => end('Lost connection to the host')); c.on('iceStateChanged', s => { if (s === 'failed') end('Lost connection to the host'); }); peer.on('disconnected', () => { });
    });
  }

  // ---- inside Claude: the artifact's room. The longest-present player acts as host ----
  let room; const claudeRoom = () => room || (room = Promise.race([window.claude.use('room'), new Promise(r => setTimeout(() => r(null), 9000))]));
  async function artifact(code, creating) {
    const lobby = await claudeRoom(); if (!lobby) throw Error('Online play in Claude is only for people invited to this game'); const r = await lobby.join('race-' + code.toLowerCase()), born = now(); let stop, meId = '', last = new Map();
    const me = { meta: d => r.presence(d).catch(() => { }), fast: s => r.presence({ s }).catch(() => { }), stop: () => { stop?.(); r.leave().catch(() => { }); } }; begin(me, { host: creating, me: 'self', hostId: creating ? 'self' : '', code, pub: false }); r.presence({ ...mine, born: creating ? 1 : born }).catch(() => { });
    return new Promise((ok, no) => {
      const t = setTimeout(() => { if (creating || N.hostId) return ok(true); N.leave(); no(Error('No room with that code')); }, 3500);
      stop = r.onPeers(ch => {
        const here = ch.peers.filter(p => p.kind === 'viewer' && typeof p.presence.born === 'number'), self = ch.peers.find(p => p.sameTab); if (self) meId = self.peer; if (!creating && here.filter(p => !p.sameTab).length >= MAX) { clearTimeout(t); N.leave(); return no(Error('That room is full')); }
        const h = here.slice().sort((a, b) => a.presence.born - b.presence.born || (a.peer < b.peer ? -1 : 1))[0]; if (self) N.me = meId; if (h && (N.hostId !== h.peer)) { N.hostId = h.peer; N.host = h.peer === meId; if (!N.host) delete mine.g; }
        for (const p of ch.left) { last.delete(p.peer); drop(p.peer); }
        for (const p of here) { if (p.sameTab) continue; const q = p.presence, o = last.get(p.peer) || {}, d = {}; add(p.peer); for (const k of ['n', 'c', 'b', 'w', 'fin', 'rid', 'g', 's']) if (k in q && JSON.stringify(q[k]) !== JSON.stringify(o[k])) d[k] = q[k]; if ('b' in d && !('c' in d)) d.c = q.c; if ('c' in d) d.b = q.b; last.set(p.peer, q); if (Object.keys(d).length) apply(p.peer, d); }
        N.change();
      }, () => N.leave('Online play disconnected')); if (creating) { clearTimeout(t); ok(true); }
    });
  }

  N.inClaude = !!window.claude?.use && !CFG.force; N.canQuick = !N.inClaude;
  N.create = async () => { N.leave(); const code = rand(5); return N.inClaude ? artifact(code, true) : p2pHost(code, false); };
  N.join = async c => { N.leave(); c = String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); if (c.length < 4) throw Error('Enter the room code'); return N.inClaude ? artifact(c, false) : p2pJoin(c, false); };
  // Quick match: walk a list of open public rooms; the first empty one becomes ours
  N.quick = async say => { N.leave(); for (let i = 1; i <= 12; i++) { const code = 'OPEN' + i; say?.(i); try { await p2pJoin(code, true); return true; } catch (e) { if (/full/.test(e.message)) continue; if (!/No room/.test(e.message)) { if (/connect to that player/.test(e.message)) continue; throw e; } } try { await p2pHost(code, true); return true; } catch (e) { if (e.message !== 'taken') throw e; i--; await new Promise(r => setTimeout(r, 400 + Math.random() * 600)); } } throw Error('All public rooms are full. Try again soon'); };

  // Strangers in public rooms get a made-up name, whatever they send
  N.nameOf = p => { if (!N.pub) return p.name || 'Driver'; let h = 7; for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) % 900; return 'Driver ' + (h + 100); };

  // Smoothed position of another player: played back slightly late, between two known positions
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  N.at = p => { const S = p.snaps; if (!S.length) return null; const t = now() - p.off - 110; let i = S.length - 1; while (i > 0 && S[i][10] > t) i--; const a = S[i], b = S[i + 1]; if (b && a[10] <= t) { const k = (t - a[10]) / (b[10] - a[10]), o = a.slice(); for (let j = 0; j < 10; j++) o[j] = j >= 3 && j <= 5 ? a[j] + wrap(b[j] - a[j]) * k : a[j] + (b[j] - a[j]) * k; if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 110) return b.slice(); return o; } const o = a.slice(), dt = Math.min(.35, Math.max(0, (t - a[10]) / 1000)); o[0] += a[6] * dt; o[1] += a[7] * dt; o[2] += a[8] * dt; return o; };
  addEventListener('pagehide', () => N.leave());
}
