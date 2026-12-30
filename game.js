// Game: input, driving loop, rivals, scoring, garage UI, effects and sound.
{
  const T = THREE, $ = id => document.getElementById(id), { clamp } = Physics, { CARS, PARTS } = Cars, W = World;
  const TAU = Math.PI * 2, wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; }, damp = (k, dt) => 1 - Math.exp(-k * dt);

  const PL = Planes.PLANES;
  // ---- save ----
  const KEY = 'sidewinder-coast-1';
  const fresh = () => ({ cr: 6000, car: 'kestrel', owned: ['kestrel'], builds: {}, time: 'golden', rain: false, best: {}, planes: { sel: 'gull', owned: ['gull'], b: {} }, opt: { line: true, inv: true, roll: 'level', sensC: 1, sensP: 1, lefty: false, rswap: false, shake: 1, fov: 0, kmh: false, assist: 1, auto: false, sound: true, traffic: true, diff: 1, gfx: '', grade: 'natural', blur: true, res: 'high', v: 0 } });
  let save = fresh();
  const adopt = d => { if (!d || !Array.isArray(d.owned)) return; const f = fresh(); save = { ...f, ...d, opt: { ...f.opt, ...d.opt }, best: { ...d.best }, builds: { ...d.builds }, planes: { ...f.planes, ...d.planes } }; save.planes.owned = (save.planes.owned || []).filter(k => PL[k]); if (!save.planes.owned.includes('gull')) save.planes.owned.push('gull'); if (!save.planes.owned.includes(save.planes.sel)) save.planes.sel = 'gull'; save.owned = save.owned.filter(k => CARS[k]); if (!save.owned.includes('kestrel')) save.owned.push('kestrel'); if (!save.owned.includes(save.car)) save.car = 'kestrel'; };
  try { adopt(JSON.parse(localStorage.getItem(KEY))); } catch (e) { }
  if (!save.opt.v) { save.opt.v = 2; save.opt.grade = 'natural'; }
  if (save.opt.v < 3) { save.opt.v = 3; for (const k in save.builds) if (CARS[k] && save.builds[k].wheel === 'five' && save.builds[k].rim === '#d9dde0') { const q = Cars.stockBuild(k); save.builds[k].wheel = q.wheel; save.builds[k].rim = q.rim; } } // cars got their own stock wheels // realistic color is the new default
  { const d = save.builds.deel; if (d && !d.skin && d.paint === '#38b6d8' && d.paint2 === '#f4f3ee') { const q = Cars.stockBuild('deel'); for (const k of ['paint', 'paint2', 'paint3', 'finish', 'rim']) d[k] = q[k]; } } // the Deel's new look comes with new colors
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };
  window.claude?.hot?.snapshot(() => ({ save }));
  const buildOf = id => save.builds[id] = { ...Cars.stockBuild(id), ...save.builds[id] };

  const pbOf = id => save.planes.b[id] = { ...Planes.stock(id), ...save.planes.b[id] };

  // ---- renderer ----
  const canvas = $('c'), scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, .3, 5200);
  let renderer, dpr = 1;
  const coarse = matchMedia('(pointer:coarse)').matches; let touch = coarse;
  function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); Gfx.resize(renderer.domElement.width, renderer.domElement.height); }

  // ---- graphics quality: High runs the full pipeline, Low swaps in cheap materials and draws straight to the screen ----
  let hi = false, level = 'low', gov = { ms: 16, n: 0, good: 0, hold: 0 };
  const weak = () => (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 2;
  function swap(o) { // give every world mesh the materials of the current graphics level
    if (o.userData.car) return; const fit = m => { m = m.userData.high || m; return !hi ? (m.isMeshStandardMaterial ? Noise.twin(m) : m) : level === 'high' ? Noise.mid(m) : m; };
    if (o.userData.hq) { const l = o.userData.lo = o.userData.lo || { geometry: o.geometry, material: o.material }, p = hi ? o.userData.hq : l; o.geometry = p.geometry; o.material = fit(p.material); return; } if (o.isMesh && !Array.isArray(o.material)) o.material = fit(o.material); for (const c of o.children) swap(c);
  }
  const baseDpr = () => { const d = devicePixelRatio || 1; return hi ? (save.opt.res === 'max' ? Math.max(Math.min(d, 3), d < 1.5 ? 1.5 : 0) : save.opt.res === 'fast' ? Math.min(d, 2) * .7 : Math.min(d, 2)) : Math.min(d, 1); };
  function setGfx(want, first) {
    const ultra = want === 'ultra'; hi = Gfx.set(want !== 'low', ultra); level = hi ? want : 'low'; W.low = !hi; gov = { ms: 16, n: 0, good: 0, hold: 0 }; Gfx.lean = false; tier = 0; slow = 0; dpr = baseDpr(); W.skySize = hi ? (coarse ? 768 : 1024) : 256;
    renderer.shadowMap.enabled = hi; W.shadows(hi); W.shadowQuality(ultra ? 4096 : coarse ? 1536 : 2048, ultra ? 2 : 1); Noise.U.uD.value = hi ? 1 : 0; cam.far = hi ? 5200 : fl ? 2600 : 1100; swap(scene); W.townHi.visible = hi; W.townLo.visible = !hi; W.nature.show(hi, ultra ? 1 : coarse ? .26 : .34); W.setLook(scene, renderer, save.time, save.rain); resize(); if (!first) { refresh(); remakeRemotes(); }
  }
  const FLAT = new T.Vector3(0, 1, 0), mirN = new T.Vector3(), mirP = new T.Vector3(), mir = { n: mirN, p: mirP }; let lastDt = 1 / 60;
  // In High, the sea mirror only runs where the sea can fill part of the view
  let sea = true, lodN = 0; function seaNear() { if (stripOn || car.air && car.y > 25) return true; for (let i = 0; i < 8; i++) { const a = i * .785; for (const d of [70, 170]) if (W.gridH(car.x + Math.sin(a) * d, car.z + Math.cos(a) * d) < .6) return true; } return false; }
  function draw() { // the mirror follows the wet road under the car, or the sea when it is dry
    if (W.rain) { mirN.set(0, 1, 0).applyEuler(new T.Euler(vis.pitch, car.yaw, vis.roll, 'YXZ')); const g = car.air ? W.ground(car.x, car.z).y : car.y; mirP.set(car.x, g + .01, car.z); if (car.air) mirN.copy(FLAT); } else { mirN.copy(FLAT); mirP.set(0, .4, 0); }
    Noise.U.uCarP.value.set(car.x, car.z, car.y, 0); if (me.swheel) me.swheel.rotation.z = (mode === 'garage' ? -.32 : car.steer) * -3.4;
    if (snapped || ++lodN % 14 === 0) { W.lod(cam.position.x, cam.position.z, hi, level === 'ultra'); sea = level === 'ultra' || seaNear(); }
    if (snapped) { Gfx.cut(); snapped = false; }
    Gfx.render({ dt: lastDt, car: me.g, plane: W.rain || sea ? mir : null, rush: save.opt.blur && flashy() && mode === 'drive' ? clamp((car.speed / hand.vtop - .55) * 2.2, 0, 1) : 0, hide: [smoke, skid, rain, W.cones, trail, sparkM], blur: save.opt.blur && mode === 'drive' ? .55 : 0, grade: save.opt.grade, sun: W.sunDir, sunColor: Noise.U.uSunC.value, rain: W.rain, night: W.night });
  }
  let snapped = true;

  // ---- state ----
  let mode = 'load', paused = false, car = Physics.newCar(), hand, me, camMode = 0, shake = 0, clock = 0, look = 'kestrel', tab = 'Cars';
  const inp = { steer: 0, gas: 0, brake: 0, hand: 0 }, keys = {}, tch = { steer: 0, gas: 0, brake: 0, hand: 0, rew: 0 };
  let rivals = [], race = null, chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }, skills = [], msgT = 0, zone = null, trial = null, hist = [], histT = 0, lastS = 0, prog = 0, camYaw = 0, orbit = { a: .72, h: .2, drag: null }, spinAng = 0, nearCd = 0, airT = 0;
  const ZONES = [{ n: 'Harbor bends', a: 366, b: 424 }, { n: 'Ridge hairpin', a: 684, b: 736 }, { n: 'Pine switchbacks', a: 868, b: 962 }];
  const TRAPS = [{ n: 'North mile', i: 1095, v: [45, 55, 64] }, { n: 'Sea straight', i: 82, v: [47, 57, 67] }, { n: 'Town run', i: 1340, v: [43, 53, 62] }];
  const unit = () => save.opt.kmh ? [3.6, 'km/h'] : [2.23694, 'mph'];
  const fmt = n => Math.round(n).toLocaleString('en-US'), time = t => { const m = t / 60 | 0, s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);

  // ---- car visuals ----
  function pose(o, x, y, z, yaw, pitch, roll, steer, spin, spinR) {
    o.g.position.set(x, y, z); o.g.rotation.set(pitch, yaw, roll, 'YXZ');
    for (const w of o.wheels) { if (w.f) w.piv.rotation.y = steer; w.inner.rotation.x = w.f ? spin : spinR; }
  }
  const qv = new T.Vector3();
  function tumble() { // flips and rolls turn around the middle of the car, not its wheels
    const f = car.air && car.stunt; for (const u of me.under) u.visible = !car.air || !car.stunt; if (!f) return;
    me.g.rotation.set(vis.pitch + car.fp, car.yaw, vis.roll + car.fr, 'YXZ'); qv.set(0, .55, 0).applyEuler(me.g.rotation); me.g.position.set(car.x - qv.x, car.y + .55 - qv.y, car.z - qv.z);
  }
  let fl = null, craft = 'car', wing = 'gull', psp = null; // fl: flight state while flying. craft: what the garage shows
  function refresh() { const b = buildOf(look), old = me; if (fl || mode === 'garage' && craft === 'plane') { me = Planes.build(wing, pbOf(wing), !hi); psp = Planes.spec(wing, pbOf(wing)); } else me = Cars.build(look, b, hi ? false : 1); me.g.userData.car = 1; trailP = []; if (!me.plane) beams(); scene.add(me.g); if (old) { scene.remove(old.g); old.dispose(); } hand = Physics.handling(CARS[look], b); lamps(); }
  let spot;
  function beams() { // visible headlight beams at night and in rain
    if (!hi) return; const h = CARS[look], y = h.deck[h.deck.length - 1][1] - .1; me.beam = new T.Group(); for (const s of [1, -1]) { const g = new T.ConeGeometry(2.3, 17, 24, 1, true); g.translate(0, -8.5, 0); const m = new T.Mesh(g, W.beamMat('#ffe9c0', .13, 17)); m.rotation.x = -Math.PI / 2 + .045; m.rotation.z = s * -.03; m.position.set(s * h.W * .62, y, h.L / 2); m.renderOrder = 5; m.layers.set(1); me.beam.add(m); } me.beam.visible = false; me.g.add(me.beam);
  }
  function lamps(brk) { if (!me) return; me.head.emissiveIntensity = W.night ? 4 : W.rain ? 2 : .8; me.tail.emissiveIntensity = brk ? 4 : W.night ? 1.4 : .35; spot.intensity = W.night ? (hi ? 3400 : 900) : 0; if (me.beam) me.beam.visible = W.night && mode === 'drive'; W.cones.visible = W.night && hi; }

  function groundPose() {
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw), f = 1.35, l = .8, y = (a, b) => W.ground(car.x + s * a + k * b, car.z + k * a - s * b).y;
    const fl = y(f, l), fr = y(f, -l), rl = y(-f, l), rr = y(-f, -l);
    return { y: (fl + fr + rl + rr) / 4, pitch: -Math.atan((fl + fr - rl - rr) / (4 * f)), roll: Math.atan((fl + rl - fr - rr) / (4 * l)) };
  }
  let vis = { pitch: 0, roll: 0, spin: 0, spinR: 0 };
  // Put the car on the causeway, f metres along it
  function putStrip(f, v = 0, back) { const S = W.strip; putAt(S.i); car.x = S.x - f; car.z = S.z; car.yaw = camYaw = back ? Math.PI / 2 : -Math.PI / 2; car.vx = back ? v : -v; car.vz = 0; const g = groundPose(); car.y = g.y; vis.pitch = g.pitch; vis.roll = g.roll; stripF = f; stripOn = true; megaHint = 0; }
  let stripF = 0, stripOn = false, megaHint = 0;
  function causeway(st) { // speed trap, countdown to the jump, and the gate back to the start
    const S = W.strip, f = st.f, o = stripF, west = car.vx < 0; stripF = f; stripOn = true; if (f > 25) zone = null; if (race || trial || !west || Math.abs(f - o) > 20) return;
    const T0 = S.L - 140; if (o < T0 && f >= T0) { const sp = car.speed, [u, un] = unit(), v = [52, 64, 82]; if (sp > (save.best.top || 0)) save.best.top = sp; award('t3', v.filter(x => sp > x).length, 'Causeway', Math.round(sp * u) + ' ' + un); }
    if (!megaHint && f > S.L - 1000 && f < S.L - 500) { megaHint = 1; const [u, un] = unit(); say(car.speed > 42 ? 'Leviathan Leap ahead\nStay flat out' : `Leviathan Leap ahead\nYou need ${Math.round(43 * u)} ${un} to clear it`, 2.6); }
    if (o < S.gate && f >= S.gate) { if (chain.pts) bank(); putStrip(45, 12); say('Back to the start\nRun it again', 2); }
  }
  function putAt(i, lat = 0, v = 0) {
    const m = W.main; i = m.at(i); Object.assign(car, Physics.newCar()); car.x = m.x[i] + m.tz[i] * lat; car.z = m.z[i] - m.tx[i] * lat; car.yaw = Math.atan2(m.tx[i], m.tz[i]); car.vx = m.tx[i] * v; car.vz = m.tz[i] * v;
    const g = groundPose(); car.y = g.y; vis.pitch = g.pitch; vis.roll = g.roll; camYaw = car.yaw; jump = null; stripOn = false; lastS = i * m.step; hist = []; snapCam = true;
  }

  // ---- effects ----
  const MAXP = 260, sm = { i: 0, life: new Float32Array(MAXP), v: new Float32Array(MAXP * 3) }; let smoke, skid, rain;
  function effects() {
    const g = new T.BufferGeometry(); for (const [n, s] of [['position', 3], ['color', 3], ['a', 1], ['size', 1]]) g.setAttribute(n, new T.BufferAttribute(new Float32Array(MAXP * s), s));
    smoke = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 }, k: { value: 1 } }, vertexShader: 'attribute float a,size;attribute vec3 color;varying float va;varying vec3 c;uniform float h;void main(){va=a;c=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(size*h/-p.z,h*.3);}', fragmentShader: 'varying float va;varying vec3 c;uniform float k;void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;if(r>1.)discard;float s=1.-r*r;gl_FragColor=vec4(c*k*(.86+.2*(-q.y)),va*s*s);\n#include <colorspace_fragment>\n}' })); smoke.frustumCulled = false; smoke.renderOrder = 6; scene.add(smoke);
    const N = 900, sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 12), 3)); const ix = []; for (let i = 0; i < N; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); sg.setIndex(ix);
    skid = new T.Mesh(sg, new T.MeshBasicMaterial({ color: '#0c0c0e', transparent: true, opacity: .42, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -32 })); skid.frustumCulled = false; skid.renderOrder = 1; skid.n = 0; skid.N = N; skid.prev = [null, null]; scene.add(skid);
    const rg = new T.BufferGeometry(), R = new Float32Array(420 * 6); for (let i = 0; i < 420; i++) { const x = Math.random() * 40 - 20, y = Math.random() * 18, z = Math.random() * 40 - 20; R.set([x, y, z, x, y + .55, z], i * 6); } rg.setAttribute('position', new T.BufferAttribute(R, 3)); rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#cfe2ea', transparent: true, opacity: .4 })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
    spot = new T.SpotLight('#fff0cf', 0, 75, .5, .6, 1.5); scene.add(spot, spot.target);
  }
  const col = new T.Color();
  // ---- racing-game flourishes (High only): taillight trails, exhaust flames, sparks ----
  const TN = 18, SN = 90; let trail, sparkM, trailP = [], sp = { i: 0, p: [], fl: 0, gear: 1 };
  function flair() {
    const g = new T.BufferGeometry(), ix = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(TN * 4 * 3), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(TN * 4 * 4), 4)); for (let l = 0; l < 2; l++) for (let i = 0; i < TN - 1; i++) { const a = l * TN * 2 + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    const add = { vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }; trail = new T.Mesh(g, new T.MeshBasicMaterial(add)); trail.frustumCulled = false; trail.renderOrder = 7; scene.add(trail);
    const s = new T.BufferGeometry(); s.setAttribute('position', new T.BufferAttribute(new Float32Array(SN * 6), 3)); s.setAttribute('color', new T.BufferAttribute(new Float32Array(SN * 8), 4)); sparkM = new T.LineSegments(s, new T.LineBasicMaterial({ ...add })); sparkM.frustumCulled = false; sparkM.renderOrder = 7; scene.add(sparkM); for (let i = 0; i < SN; i++) sp.p.push({ t: 0 });
  }
  function sparks(x, y, z, n, nx = 0, nz = 0) { if (!hi) return; while (n-- > 0) { const q = sp.p[sp.i = (sp.i + 1) % SN]; Object.assign(q, { t: .35 + Math.random() * .4, x, y, z, vx: car.vx * .65 + nx * 4 + (Math.random() - .5) * 7, vy: 1 + Math.random() * 5, vz: car.vz * .65 + nz * 4 + (Math.random() - .5) * 7 }); } }
  const flashy = () => save.opt.grade === 'vivid' || save.opt.grade === 'street';
  function flairTick(dt) {
    const on = hi && mode === 'drive', f = me.fit; trail.visible = on && !!f && flashy(); sparkM.visible = on; if (!on || !f) return;
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw), w = (x, y, z) => [car.x + k * x + s * z, car.y + y, car.z - s * x + k * z], [lx, ly, lz] = f.tl; trailP.unshift([w(lx, ly, lz), w(-lx, ly, lz)]); if (trailP.length > TN) trailP.pop();
    const P = trail.geometry.attributes.position, C = trail.geometry.attributes.color, pow = clamp((car.speed - 14) / 40, 0, 1) * (W.night ? .5 : W.rain ? .22 : 0) * (inp.brake > .1 || inp.hand ? 1.8 : 1); for (let l = 0; l < 2; l++) for (let i = 0; i < TN; i++) { const q = (trailP[Math.min(i, trailP.length - 1)] || trailP[0])[l], h = .028 * (1 - i / TN), a = i ? pow * Math.pow(1 - i / TN, 2.6) : 0, e = l * TN * 2 + i * 2; P.setXYZ(e, q[0], q[1] + h, q[2]); P.setXYZ(e + 1, q[0], q[1] - h, q[2]); C.setXYZW(e, 3.2, .16, .08, a); C.setXYZW(e + 1, 3.2, .16, .08, a); } P.needsUpdate = C.needsUpdate = true;
    const A = sparkM.geometry.attributes, a = A.position.array, c = A.color.array; sp.p.forEach((q, i) => { if (q.t > 0) { q.t -= dt; q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const g = car.y - .02; if (q.y < g) { q.y = g; q.vy *= -.4; } } const v = Math.max(0, q.t) * 2.2; a.set(q.t > 0 ? [q.x, q.y, q.z, q.x - q.vx * .03, q.y - q.vy * .03, q.z - q.vz * .03] : [0, -99, 0, 0, -99, 0], i * 6); c.set([9, 4.2, 1.1, Math.min(1, v), 6, 1.4, .2, 0], i * 8); }); A.position.needsUpdate = A.color.needsUpdate = true;
    // backfire on upshifts and when lifting off at high revs
    if (car.gear > sp.gear && inp.gas > .5) sp.fl = .13; if (sp.gas > .8 && inp.gas < .2 && car.rpm > .72) sp.fl = .22; sp.gear = car.gear; sp.gas = inp.gas; sp.fl -= dt;
    if (!me.flame) { me.flame = new T.Group(); for (const e of [1, -1]) for (const [r, l, cc] of [[.05, .42, [1.2, 2.4, 7]], [.085, .75, [8, 2.6, .5]]]) { const g = new T.ConeGeometry(r, l, 10, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -l / 2); const q = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(...cc), transparent: true, opacity: .6, blending: T.AdditiveBlending, depthWrite: false })); q.position.set(e * f.ex[0], f.ex[1], f.ex[2]); q.renderOrder = 6; me.flame.add(q); } me.g.add(me.flame); }
    me.flame.visible = sp.fl > 0; if (sp.fl > 0) for (const q of me.flame.children) { const k = flashy() ? 1 : .42; q.scale.set((.8 + Math.random() * .5) * (flashy() ? 1 : .7), (.8 + Math.random() * .5) * (flashy() ? 1 : .7), (.5 + Math.random() * .9) * k); }
    if (W.rain && !car.air && onRoad && car.speed > 11) for (const e of [.74, -.74]) if (Math.random() < dt * 40) { const q = w(e, .18, -1.5); puff(q[0], q[1], q[2], car.vx * .45 + (Math.random() - .5) * 2, 1.6 + Math.random(), car.vz * .45 + (Math.random() - .5) * 2, W.night ? '#8fa3b5' : '#dfe7ea', W.night ? .05 : .13, .7); }
  }
  function puff(x, y, z, vx, vy, vz, c, a, s) { const i = sm.i = (sm.i + 1) % MAXP, G = smoke.geometry.attributes; G.position.setXYZ(i, x, y, z); col.set(c); G.color.setXYZ(i, col.r, col.g, col.b); G.a.setX(i, a); G.size.setX(i, s); sm.life[i] = a; sm.v.set([vx, vy, vz], i * 3); }
  function fx(dt) {
    const G = smoke.geometry.attributes; for (let i = 0; i < MAXP; i++) { const a = G.a.array[i]; if (a <= 0) continue; G.a.array[i] = Math.max(0, a - dt * sm.life[i] / 1.5); G.size.array[i] += dt * 2.6; for (let e = 0; e < 3; e++) { G.position.array[i * 3 + e] += sm.v[i * 3 + e] * dt; sm.v[i * 3 + e] *= 1 - 1.6 * dt; } }
    for (const k in G) G[k].needsUpdate = true; smoke.material.uniforms.k.value = W.night ? (hi ? .16 : .42) : W.rain ? .75 : 1;
    rain.visible = W.rain && mode !== 'load'; if (rain.visible) { rain.position.copy(cam.position); rain.position.y -= 8 + (clock * 26) % 9; }
  }
  function skidAt(w, x, y, z, on) { if (!on) { skid.prev[w] = null; return; } const k = Math.cos(car.yaw) * .12, s = Math.sin(car.yaw) * .12, L = [x + k, y + .035, z - s], R = [x - k, y + .035, z + s], p = skid.prev[w]; if (p) { if (Math.hypot(p[0][0] - L[0], p[0][2] - L[2]) < .45) return; const a = skid.geometry.attributes.position; a.array.set([...p[0], ...p[1], ...L, ...R], (skid.n++ % skid.N) * 12); a.needsUpdate = true; } skid.prev[w] = [L, R]; }

  // ---- sound ----
  let au; function audio() {
    if (au) { if (au.c.state !== 'running') au.c.resume()?.catch(() => {}); return; }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { } // plays even with the iPhone silent switch on
    try {
      const c = new (window.AudioContext || window.webkitAudioContext)(), out = c.createGain(); out.gain.value = 0; const cp = c.createDynamicsCompressor(), mk = c.createGain(); cp.threshold.value = -20; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .18; mk.gain.value = 1.1; out.connect(cp); cp.connect(mk); mk.connect(c.destination);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const eg = c.createGain(); eg.gain.value = .12; const ws = c.createWaveShaper(), cu = new Float32Array(257); for (let i = 0; i < 257; i++) cu[i] = Math.tanh((i / 128 - 1) * 2.4); ws.curve = cu; const bite = c.createBiquadFilter(); bite.type = 'peaking'; bite.frequency.value = 1100; bite.Q.value = .7; bite.gain.value = 9; ws.connect(lp); lp.connect(bite); bite.connect(eg); eg.connect(out);
      const os = [['sawtooth', 1, .5], ['sawtooth', .502, .55], ['square', .25, .3]].map(([t, m, g]) => { const o = c.createOscillator(), q = c.createGain(); o.type = t; q.gain.value = g; o.connect(q); q.connect(ws); o.start(); return [o, m]; });
      const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ns = (f, q, t) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; s.loop = true; b.type = t; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(); return [b, g]; };
      au = { c, out, lp, eg, os, sq: ns(1050, 7, 'bandpass'), wind: ns(500, .5, 'lowpass'), hit: ns(260, .8, 'lowpass') };
    } catch (e) { au = null; }
  }
  const vol = () => save.opt.sound === true ? 1 : +save.opt.sound || 0;
  function sound() { if (!au) return; if (fl) { const t = au.c.currentTime, on = save.opt.sound && !paused && mode === 'drive' && !document.hidden, S = (p, v, k = .06) => p.setTargetAtTime(v, t, k), jet = psp.jet, k = fl.v / psp.max; S(au.out.gain, on ? .55 * vol() : 0); const f = jet ? 90 + k * 60 : 52 + k * 46 + fl.on * 12; for (const [o, m] of au.os) S(o.frequency, f * m, .06); S(au.lp.frequency, jet ? 700 + k * 700 : 900 + k * 1300 + fl.on * 900); S(au.eg.gain, jet ? .06 : .15 + inp.gas * .08 + fl.on * .07); S(au.sq[1].gain, 0); S(au.wind[0].frequency, jet ? 900 + k * 900 : 500); S(au.wind[1].gain, (jet ? .3 : .1) + k * .22 + fl.on * .25); return; } au.wind[0].frequency.setTargetAtTime(500, au.c.currentTime, .1); const t = au.c.currentTime, on = save.opt.sound && !paused && mode !== 'garage' && !document.hidden, S = (p, v, k = .05) => p.setTargetAtTime(v, t, k); S(au.out.gain, on ? .55 * vol() : 0); const v8 = ({ bulwark: .72, mule: .72, ridgeback: .66, cinder: .82, aether: 1.22, vanta: 1.1, tempest: 1.3, vesper: 1.35, zenith: 1.15, quarry: .68, loaf: .8, monolith: .85, marlin: .9 })[look] || 1, ev = hand.ev, f = ev ? 170 + car.speed * 17 : (38 + car.rpm * 215) * v8; for (const [o, m] of au.os) S(o.frequency, f * m, .03); S(au.lp.frequency, 1100 + car.rpm * 1900 + inp.gas * 1500); S(au.eg.gain, ev ? .03 + inp.gas * .05 + car.speed * .0004 : .16 + inp.gas * .16); const sl = car.air || !onRoad ? 0 : clamp((Math.abs(car.beta) - .12) * 2.2, 0, 1) * clamp(car.speed / 12, 0, 1); S(au.sq[1].gain, Math.max(sl, inp.hand && car.speed > 5 ? .6 : 0) * (W.rain ? .1 : .24)); S(au.sq[0].frequency, 850 + car.speed * 12); S(au.wind[1].gain, clamp(car.speed / 80, 0, 1) * .22 + (onRoad ? 0 : Math.min(.25, car.speed * .02))); }
  function blip() { if (!au || !save.opt.sound || mode === 'drive' && !paused) return; const c = au.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(720, t); o.frequency.exponentialRampToValueAtTime(480, t + .07); g.gain.setValueAtTime(.22 * vol(), t); g.gain.exponentialRampToValueAtTime(.001, t + .1); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .12); }
  function thump(v) { if (au && save.opt.sound) { const g = au.hit[1].gain, t = au.c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(clamp(v, 0, 1) * 1.6, t); g.exponentialRampToValueAtTime(.001, t + .35); } }

  // ---- input ----
  addEventListener('keydown', e => { if (/^(text|color)$/.test(e.target.type)) return; const k = e.key.toLowerCase(); if (!e.repeat) { if (k === 'c') camMode = (camMode + 1) % 3, snapCam = true; if (k === 'escape' || k === 'p') (mode === 'drive') && !race?.done && (paused || online && !$('sheet').hidden ? resume() : pause()); if (k === 't' && mode === 'drive') reset(); if (k === 'g' && fl && mode === 'drive' && !paused) gearSwap(); } keys[k] = 1; if (mode === 'drive' && !paused && /^(arrow|\s)/.test(k)) e.preventDefault(); if (/^(arrow|[wasd ])/.test(k) && touch && !coarse) setTouch(false); });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'drive' && !paused && !race?.done && !online) pause(); sound(); });
  function setTouch(v) { touch = v; $('hud').classList.toggle('touch', v); { const c = $('hud').classList, { lefty, rswap } = save.opt; c.toggle('lefty', !!lefty); c.toggle('rswap', !!rswap); c.toggle('rflip', !!lefty !== !!rswap); } }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touch) setTouch(true); audio(); }, true);
  for (const t of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(t, audio, true); // phones only allow sound from a finished tap
  addEventListener('click', e => { if (e.target.closest?.('button')) setTimeout(blip, 30); }, true);
  addEventListener('contextmenu', e => e.preventDefault());
  function holdBtn(id, k) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { } tch[k] = 1; el.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { tch[k] = 0; el.classList.remove('on'); }); }
  holdBtn('gas', 'gas'); holdBtn('brake', 'brake'); holdBtn('hand', 'hand'); holdBtn('bRew', 'rew');
  { const el = $('steer'), kn = $('knob'); let id = null; const mv = e => { if (e.pointerId !== id) return; if (fl) { const r = el.getBoundingClientRect(), m = r.width / 2 - 34; let dx = (e.clientX - r.left - r.width / 2) / m, dy = (e.clientY - r.top - r.height / 2) / m; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } const q = v => Math.abs(v) < .1 ? 0 : -Math.sign(v) * Math.pow((Math.abs(v) - .1) / .9, 1.3); tch.steer = q(dx); tch.lift = q(dy); kn.style.transform = `translate(${dx * m}px,${dy * m}px)`; return; } const r = el.getBoundingClientRect(), m = r.width / 2 - 30, d = clamp((e.clientX - r.left - r.width / 2) / m, -1, 1); tch.steer = -Math.sign(d) * Math.pow(Math.abs(d), 1.25); kn.style.transform = `translateX(${d * m}px)`; }; el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { } mv(e); }); el.addEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => { if (e.pointerId === id) { id = null; tch.steer = 0; tch.lift = 0; kn.style.transform = ''; } }); }
  $('gearB').addEventListener('pointerdown', e => { e.preventDefault(); gearSwap(); });
  holdBtn('rollL', 'rl'); holdBtn('rollR', 'rr');
  for (const [id, o] of [['rollL', 'rollR'], ['rollR', 'rollL']]) { // one thumb: slide onto the other Roll button to freeze
    const el = $(id), ot = $(o), end = () => { if (tch.rs === id) { tch.rs = 0; ot.classList.remove('on'); } };
    el.addEventListener('pointermove', e => { if (!el.classList.contains('on')) return; const q = ot.getBoundingClientRect(); if (e.clientX > q.left - 5 && e.clientX < q.right + 5 && e.clientY > q.top - 12 && e.clientY < q.bottom + 12) { tch.rs = id; ot.classList.add('on'); } else end(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
  }
  let padPrev = {};
  const curve = (v, k) => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), 1 / k); // sensitivity bends the response but always reaches full lock
  function readInput(dt) {
    let st = (keys.a || keys.arrowleft ? 1 : 0) - (keys.d || keys.arrowright ? 1 : 0), gas = keys.w || keys.arrowup ? 1 : 0, br = keys.s || keys.arrowdown ? 1 : 0, hb = keys[' '] ? 1 : 0, rw = keys.r ? 1 : 0, direct = false;
    if (tch.steer) { st = tch.steer; direct = true; } gas = Math.max(gas, tch.gas); br = Math.max(br, tch.brake); hb = hb || tch.hand; rw = rw || tch.rew;
    const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (p) { const x = p.axes[0] || 0, b = i => p.buttons[i]?.value || 0; if (Math.abs(x) > .12) { st = -Math.sign(x) * Math.pow((Math.abs(x) - .12) / .88, 1.4); direct = true; } gas = Math.max(gas, b(7)); br = Math.max(br, b(6)); hb = hb || b(0) > .5; rw = rw || b(3) > .5; const now = { c: b(5) > .5, s: b(9) > .5 }; if (now.c && !padPrev.c) { camMode = (camMode + 1) % 3; snapCam = true; } if (now.s && !padPrev.s && mode === 'drive' && !race?.done) paused ? resume() : pause(); padPrev = now; }
    if (save.opt.auto && !br) gas = 1; const se = save.opt.sensC; if (direct) st = curve(st, se);
    const sr = dt * (car.spin && Math.abs(st) < .12 ? 22 : (direct ? 9 : 4.6) * se); inp.steer += clamp(st - inp.steer, -sr, sr); inp.gas = gas; inp.brake = br; inp.hand = hb ? 1 : 0; return rw;
  }

  // ---- rivals and traffic ----
  const NAMES = ['Okafor', 'Lindqvist', 'Marrero', 'Tanaka', 'Dubois'];
  const FIELD = { low: ['hayate', 'pico', 'nordfell', 'loaf', 'bulwark'], mid: ['hayate', 'bulwark', 'nordfell', 'cinder', 'vanta'], high: ['tempest', 'marlin', 'vanta', 'ohm', 'cinder'], x: ['monolith', 'zenith', 'aether', 'ampere', 'vesper'] }; let field = '';
  function makeRivals(set = 'mid') { // opponents come from your car's class
    if (field === set) return; field = set; for (const r of rivals) { scene.remove(r.o.g); r.o.dispose(); } const ids = FIELD[set], liv = ['race', 'stripes', 'fade', 'split', 'side'], cols = ['#38b6d8', '#f2c21a', '#f4f3ee', '#7ed957', '#6a2fb5'];
    rivals = ids.map((id, i) => { const o = Cars.build(id, { ...Cars.stockBuild(id), paint: cols[i], paint2: i === 2 ? '#c4122f' : '#101214', livery: liv[i], num: String(11 + i * 17), wheel: ['ten', 'steel', 'mesh', 'five', 'tri'][i], spoiler: ['wing', 'duck', 'duck', 'none', 'wing'][i], kit: i % 3 }, true); o.g.userData.car = 1; scene.add(o.g); return { o, s: 0, lat: 0, v: 0, dir: 1, name: NAMES[i], sk: 1 - i * .018, spin: 0, yawO: 0, prog: 0, bump: 0 }; });
  }
  let crs = null; // the course being raced: road or air
  function placeRivals(kind) { const m = kind === 'race' ? crs : W.main; rivals.forEach((r, i) => { r.o.g.visible = kind !== 'none'; r.v = 0; r.bump = 0; r.done = 0; if (kind === 'race') { r.dir = 1; r.prog = -52 + i * 9; r.s = m.closed ? m.len + r.prog : m.start * m.step + r.prog; r.lat = i % 2 ? 3 : -3; } else { r.dir = i % 2 ? -1 : 1; r.s = (lastS + 300 + i * m.len / 5.3) % m.len; r.lat = r.dir * -3.4; r.v = 12; } }); }
  function moveRivals(dt) {
    if (fl) return moveWing(dt); const m = race ? crs : W.main, dif = [.8, .92, 1.03][save.opt.diff];
    for (const r of rivals) {
      if (!r.o.g.visible) continue; const i = m.at(Math.floor(r.s / m.step)), nx = m.at(i + r.dir * 2); let want, acc;
      if (race) { const gap = r.prog - prog, band = clamp(1 - gap / 900, .9, 1.08); want = race.t < 0 ? 0 : r.done ? 16 : Math.min(m.v[nx] * dif * r.sk * band * clamp(Math.sqrt(hand.mu / 1.05), .95, 1.2), hand.vtop * .93 * dif * band); acc = Math.min(7.5, hand.P / hand.m / Math.max(r.v, 8) * .92) * (.85 + .15 * dif); r.latT = clamp(m.k[m.at(i + 10)] * 260, -3.6, 3.6) + (rivals.indexOf(r) - 2) * .8; for (const q of rivals) if (q !== r && q.prog > r.prog && q.prog - r.prog < 12 && Math.abs(q.lat - r.lat) < 2.3) r.latT += r.lat > q.lat ? 2.4 : -2.4; r.latT = clamp(r.latT, -5.2, 5.2); }
      else { want = Math.min(m.v[nx] * .6, 19); acc = 3; r.latT = -3.4 * r.dir; }
      r.v += clamp(want - r.v, -11 * dt, acc * dt); r.lat += clamp((r.latT - r.lat) * 1.2, -3.2, 3.2) * dt * Math.min(1, r.v / 10); r.bump *= 1 - 3 * dt;
      const ds = r.v * dt * r.dir; r.prog += ds; r.s = m.closed ? (r.s + ds + m.len) % m.len : Math.min(r.s + ds, m.len - m.step * 1.5); if (race && !r.done && r.prog >= m.total) r.done = race.t;
      const f = r.s / m.step, a = m.at(Math.floor(f)), b = m.at(a + 1), t = f - Math.floor(f), L = W.lerp, tx = L(m.tx[a], m.tx[b], t), tz = L(m.tz[a], m.tz[b], t), lt = r.lat + r.bump; r.x = L(m.x[a], m.x[b], t) + tz * lt; r.z = L(m.z[a], m.z[b], t) - tx * lt; r.y = L(m.y[a], m.y[b], t) + .01;
      const k = m.k[a], sl = race ? clamp(k * r.v * r.v * .05, -.42, .42) : 0; r.yawO += (sl - r.yawO) * damp(3, dt); r.yaw = Math.atan2(tx * r.dir, tz * r.dir) + r.yawO; r.vx = tx * r.v * r.dir; r.vz = tz * r.v * r.dir; r.spin += r.v * dt / r.o.wr;
      if (Math.hypot(r.x - car.x, r.z - car.z) < 260) { pose(r.o, r.x, r.y, r.z, r.yaw, -Math.atan(m.slope[a] * r.dir), 0, clamp(k * 3 - r.yawO, -.5, .5), r.spin, r.spin); r.o.body.rotation.z = clamp(k * r.v * r.v * .005, -.06, .06); if (Math.abs(r.yawO) > .28 && Math.random() < .4) puff(r.x - Math.sin(r.yaw) * 1.5, r.y + .3, r.z - Math.cos(r.yaw) * 1.5, 0, .6, 0, '#eee', .3, 1); } else r.o.g.position.set(r.x, r.y, r.z);
      r.o.head.emissiveIntensity = W.night ? 4 : .8; r.o.tail.emissiveIntensity = r.v > want + 1 ? 4 : W.night ? 1.4 : .35;
    }
  }

  // ---- scoring ----
  function skill(n, p) { chain.pts += p; chain.t = 1.8; skills.unshift({ n: n + '  +' + p, t: 1.6 }); skills.length = Math.min(skills.length, 2); }
  function bank() { if (chain.pts > 0) { const v = Math.round(chain.pts * chain.mult); if (trial && !trial.done) trial.score += v; const c = Math.round(v * .08); if (c) { save.cr += c; skills.unshift({ n: `${fmt(v)} banked  +${fmt(c)} cr`, t: 2.2 }); } if (v > (save.best.chain || 0)) save.best.chain = v; store(); } chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }; }
  function lose() { if (chain.pts > 200) skills.unshift({ n: 'Chain lost', t: 1.6 }); chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }; }
  function say(t, s = 1.8) { $('msg').style.fontSize = t.length > 40 ? 'clamp(24px,4vw,34px)' : ''; $('msg').textContent = t; msgT = s; }
  function award(key, n, name, line) { const old = save.best[key] || 0; let c = 0; if (n > old) { c = (n - old) * 1500; save.cr += c; save.best[key] = n; store(); } say(`${name}\n${stars(n)}\n${line}${c ? `  +${fmt(c)} cr` : ''}`, 3.2); }

  // Named tricks add a link to the multiplier
  function trick(n, p) { skill(n, p); chain.links = (chain.links || 0) + 1; }
  let dr = { dir: 0, off: 9, yaw: 0, long: 0, ang: 0, spins: 0, kiss: 0 };
  const SPINS = ['', '360 spin', '720 spin', '1080 spin', '1440 spin'];
  function driftTricks(dt, p) {
    dr.kiss -= dt; dr.off += dt;
    if (car.spin && !car.auto) { set('msg', Math.max(0, Math.round(car.turned * 57.2958)) + '\u00b0'); $('msg').style.fontSize = ''; msgT = .5; dr.turn = car.turned; }
    else if (dr.turn) { // stopped partway round: name the angle it was caught at
      const q = dr.turn / (Math.PI / 2), n = Math.round(q); dr.turn = 0; if (n > 0 && n % 4 && Math.abs(q - n) < .28 && !car.air) { trick(n * 90 + ' stop', 150 * n); say(n * 90 + ' stop', 1); }
    }
    if (car.spin) { const n = Math.floor((car.turned + .12) / TAU); if (n > dr.spins) { dr.spins = n; trick(SPINS[n] || n * 360 + ' spin', 500 * n); } dr.off = 0; return; }
    dr.spins = 0;
    if (car.dir && !car.air) {
      if (dr.dir && dr.dir !== car.dir && dr.off < 1.3) trick('Linked drift', 200);
      if (dr.dir !== car.dir) { dr.yaw = 0; dr.long = 0; dr.ang = 0; dr.lv = 0; } dr.dir = car.dir; dr.off = 0;
      if (car.speed < 24) { dr.yaw += Math.abs(car.r) * dt; if (dr.yaw > TAU) { dr.yaw -= TAU; trick('Donut', 350); } } else dr.yaw = 0;
      dr.long += dt; const L = [[3, 'Great drift', 150], [6, 'Awesome drift', 400], [10, 'Unreal drift', 900]][dr.lv || 0]; if (L && dr.long > L[0]) { dr.lv = (dr.lv || 0) + 1; trick(L[1], L[2]); }
      if (Math.abs(car.beta) > .95) { dr.ang += dt; if (dr.ang > .5) { dr.ang = -3; trick('Big angle', 250); } }
      if (dr.kiss <= 0 && p && p.r === W.main && car.speed > 11 && Math.abs(car.beta) > .3) { const l = Math.abs(p.lat); if (l > 6.7 && l < 8.6 && W.main.rail[p.lat > 0 ? 0 : 1][p.i]) { dr.kiss = 2.5; trick('Rail kiss', 300); } }
    } else if (dr.off > 1.3) dr.dir = 0;
  }
  function landed() { // what happened between take-off and touchdown
    const up = Math.cos(car.fr) * Math.cos(car.fp), dist = Math.hypot(car.x - jump.x, car.z - jump.z), rolls = Math.round(Math.abs(car.fr) / TAU), flips = Math.round(Math.abs(car.fp) / TAU), half = Math.round(Math.abs(car.tr) / Math.PI), T3 = ['', 'Single ', 'Double ', 'Triple '];
    const rest = a => a - Math.round(a / TAU) * TAU; vis.roll += rest(car.fr); vis.pitch += rest(car.fp); car.fr = car.fp = car.wr = car.wp = 0; car.stunt = false;
    if (up < .35) { chain.pts += 201; lose(); say('Wipeout', 1.5); car.vx *= .35; car.vz *= .35; car.r = 0; shake = 1; thump(1); return; }
    const got = []; if (flips) got.push([(flips < 2 ? '' : T3[flips] || flips + 'x ') + (flips < 2 ? 'Backflip' : 'backflip'), 900 * flips * flips]); if (rolls) got.push([(rolls < 2 ? '' : T3[rolls] || rolls + 'x ') + (rolls < 2 ? 'Barrel roll' : 'barrel roll'), 800 * rolls * rolls]); if (half) got.push([half * 180 + ' flat spin', 350 * half]);
    for (const [n, p] of got) trick(n, p); trick('Jump', Math.round(dist * 8)); if (up > .97 && got.length) trick('Clean landing', 300);
    const k = Math.cos(car.yaw - Math.atan2(car.vx, car.vz)); if (k < .2 && car.speed > 7) { car.spin = Math.sign(car.tr) || 1; car.auto = 1; car.turned = 0; car.dir = car.spin; } else car.r *= .3; // landed backwards: swing it round
    const r = jump.r, n = r.gold.filter(g => dist > g).length, u = save.opt.kmh ? [1, ' m'] : [3.28084, ' ft'], names = got.map(g => g[0]).join(' + '), head = names ? names[0].toUpperCase() + names.slice(1) : r.n; if (trial) say(head + '\n' + Math.round(dist * u[0]) + u[1], 1.8); else award('j' + W.ramps.indexOf(r), n, head, Math.round(dist * u[0]) + u[1]);
  }
  let jump = null, hintT = 0;

  let onRoad = true, lastI = 0;
  function scoring(dt, p) {
    const b = Math.abs(car.beta), sp = car.speed, drifting = !car.air && (car.spin || car.bite ? sp > 3 : b > .2 && sp > 7 && car.vf > 0); let gain = 0;
    if (drifting) { gain = sp * Math.min(car.spin || car.bite ? .95 : 9, b) * 57.3 * .35 * dt * (onRoad ? 1 : .5); chain.pts += gain; chain.drift += dt; chain.t = 1.8; }
    else if (chain.pts > 0) { chain.t -= dt; if (chain.t <= 0) bank(); }
    if (car.air && car.stunt) chain.t = Math.max(chain.t, 1.2);
    driftTricks(dt, p); chain.mult = Math.min(8, 1 + Math.floor(chain.drift / 3.2) + (chain.links || 0));
    if (car.air) airT += car.stunt ? 0 : dt; else { if (airT > .35) skill('Air', Math.round(airT * 400)); airT = 0; }
    nearCd -= dt; if (sp > 16 && nearCd <= 0) for (const r of rivals) if (r.o.g.visible) { const d = Math.hypot(r.x - car.x, r.z - car.z), rel = Math.hypot(r.vx - car.vx, r.vz - car.vz); if (d < 3.4 && rel > 10) { skill('Near miss', 250); nearCd = 1.5; } }
    if (p && p.r === W.main) {
      const i = p.i, fwd = (car.vx * W.main.tx[i] + car.vz * W.main.tz[i]) > 0;
      if (!race && !trial) {
        if (!zone) { const z = ZONES.find(z => fwd && lastI < z.a && i >= z.a && i < z.a + 8); if (z) { zone = { z, p: 0 }; say('Drift zone\n' + z.n, 1.6); } }
        else { zone.p += gain; if (i > zone.z.b || i < zone.z.a - 10) { const z = zone.z; if (i > z.b && i < z.b + 20) { const per = zone.p / ((z.b - z.a) * W.main.step), n = per > 10 ? 3 : per > 6.5 ? 2 : per > 3 ? 1 : 0; award('z' + ZONES.indexOf(z), n, z.n, fmt(zone.p) + ' pts'); } zone = null; } }
        for (const t of TRAPS) if (Math.abs(i - lastI) < 6 && (lastI < t.i) !== (i < t.i)) { const n = t.v.filter(v => sp > v).length, [u, un] = unit(); award('t' + TRAPS.indexOf(t), n, t.n, Math.round(sp * u) + ' ' + un); }
      }
      lastI = i;
    }
  }

  // ---- collisions ----
  function bounce(nx, nz, push, k = 1.12) { car.x += nx * push; car.z += nz * push; const v = car.vx * nx + car.vz * nz; if (v < 0) { car.vx -= nx * v * k; car.vz -= nz * v * k; if (-v > 1.5) sparks(car.x - nx * .95, car.y + .4, car.z - nz * .95, Math.min(26, -v * 3 | 0), nx, nz); if (-v > 3) { thump(-v / 16); shake = Math.min(1, -v / 22); } if (-v > 8) lose(); return -v; } return 0; }
  function collide(p) {
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw), hits = W.hits(car.x, car.z);
    const high = car.air && car.y - (car.gy ?? car.y) > 2.2;
    if (W.rampsOn && !car.air) for (const e of [1.3, 0, -1.3]) { const x = car.x + s * e, z = car.z + k * e, g = W.ground(x, z), q = g.ramp; if (q && g.y - car.y > .95) { const L = q.r.w / 2 - Math.abs(q.l), F = q.r.len - q.f, sg = Math.sign(q.l) || 1; if (F < L) bounce(q.r.s, q.r.k, F + .05); else bounce(q.r.k * sg, -q.r.s * sg, L + .05); } }
    for (const e of [1.25, -1.25]) { if (high) break; for (const [x, z, r] of hits) { const dx = car.x + s * e - x, dz = car.z + k * e - z, d = Math.hypot(dx, dz) || .01, o = r + .92 - d; if (o > 0) { const v = bounce(dx / d, dz / d, o); if (v > 2) car.r += (dx * k - dz * s) / d * e * -.12 * Math.min(v, 12) * -1; } } }
    for (const r of rivals.concat(mates)) if (!high && r.o.g.visible && Math.abs((r.y ?? car.y) - car.y) < 1.6 && Math.abs(r.x - car.x) < 6 && Math.abs(r.z - car.z) < 6) { const rs = Math.sin(r.yaw), rk = Math.cos(r.yaw); for (const a of [1.15, -1.15]) for (const b of [1.15, -1.15]) { const dx = car.x + s * a - r.x - rs * b, dz = car.z + k * a - r.z - rk * b, d = Math.hypot(dx, dz) || .01, o = 1.85 - d; if (o > 0) { const nx = dx / d, nz = dz / d, rel = (car.vx - r.vx) * nx + (car.vz - r.vz) * nz; car.x += nx * o * .7; car.z += nz * o * .7; if (rel < 0) { car.vx -= nx * rel * .7; car.vz -= nz * rel * .7; const al = (nx * r.vx + nz * r.vz) / Math.max(r.v, 1); r.v = Math.max(0, r.v + al * rel * .5); r.bump = clamp(r.bump - Math.sign(dx * rk - dz * rs) * r.dir * .35, -1.6, 1.6); if (rel < -3) { thump(-rel / 18); shake = Math.min(1, -rel / 25); } if (rel < -9) lose(); nearCd = 1.5; } } } }
    const sw = !high && W.onStrip(car.x, car.z); if (sw && sw.f > 18) { const l = Math.abs(sw.l), lim = W.strip.hw - .95; if (l > lim) { const sg = Math.sign(sw.l); if (bounce(0, sg, l - lim, 1.15) > 1) { const d = wrap((car.vx < 0 ? -1 : 1) * Math.PI / 2 - car.yaw); if (Math.abs(d) < 1.2) car.r += d * .8; car.vx *= .99; } } if (sw.f > W.strip.end - 2.4) bounce(1, 0, sw.f - W.strip.end + 2.4, 1.2); }
    if (p && p.r.rail && !car.air) { const a = p.lat > 0 ? 0 : 1, sg = a ? -1 : 1, lim = W.HW + 1.05, l = Math.abs(p.lat); if (l > lim && l < W.HW + 5 && p.r.rail[a][p.i]) { const m = p.r, nx = -m.tz[p.i] * sg, nz = m.tx[p.i] * sg; if (bounce(nx, nz, l - lim, 1.2) > 1) { const dirS = Math.sign(car.vx * m.tx[p.i] + car.vz * m.tz[p.i]) || 1, d = wrap(Math.atan2(m.tx[p.i] * dirS, m.tz[p.i] * dirS) - car.yaw); if (Math.abs(d) < 1.2) car.r += d * .9; car.vx *= .985; car.vz *= .985; } } }
    for (const q of W.props) { if (q.live || high) continue; const dx = q.x - car.x, dz = q.z - car.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; const f = dx * s + dz * k, l = dx * k - dz * s; if (Math.abs(f) < 2.4 && Math.abs(l) < 1.15 && car.speed > 2) { q.live = true; q.t = 0; const v = car.speed; q.vx = car.vx * 1.15 + (Math.random() - .5) * v * .5; q.vz = car.vz * 1.15 + (Math.random() - .5) * v * .5; q.vy = 2 + v * .22; if (q.k) { car.vx *= .96; car.vz *= .96; } thump(.12); if (v > 6) skill('Smash', 40); } }
  }
  function moveProps(dt) { for (const q of W.props) { if (!q.live) continue; q.t += dt; q.vy -= 12 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const g = W.ground(q.x, q.z).y; if (q.y < g) { q.y = g; q.vy = Math.abs(q.vy) > 1.5 ? -q.vy * .4 : 0; q.vx *= .7; q.vz *= .7; if (!q.vy) q.rx = 1.45; } else { q.rx += q.vx * dt * .8; q.ry += dt * 4; } if (q.t > 14) { q.live = false; q.x = q.x0; q.z = q.z0; q.y = W.ground(q.x, q.z).y; q.rx = 0; } W.setProp(q); } }

  // ---- driving tick ----
  const ENV = { grip: 1, drag: 0, assist: 1 };
  function tick(dt) {
    const g = W.ground(car.x, car.z); onRoad = g.road; ENV.grip = (onRoad ? 1 : Math.min(.98, .66 * hand.off)) * (W.rain ? .8 * hand.wet : 1); ENV.drag = onRoad ? 0 : Math.min(3.2, .7 + car.speed * .07) / (hand.off * hand.off); ENV.assist = save.opt.assist ? .95 : .25;
    const hold = race && race.t < 0 || online && online.t < 0, I = hold ? { steer: inp.steer, gas: 0, brake: 0, hand: 0 } : race?.done || trial?.done ? { steer: inp.steer, gas: 0, brake: .5, hand: 0 } : inp;
    if (race?.done || trial?.done) { if (car.vf < 1) I.brake = 0; }
    Physics.step(car, I, hand, dt, ENV); if (hold) { car.rpm = .2 + inp.gas * .6 + Math.random() * .03 * inp.gas; }
    if (g.ramp && !car.air) { const q = g.ramp, v = car.vx * q.r.s + car.vz * q.r.k; if (v > 5) jump = { r: q.r, vy: v * q.slope + (car.vyR || 0), t: .22 }; } else if (!car.air) { if (jump && !jump.x) jump.t -= dt; car.vyR = clamp(car.vyG || 0, -6, 6); }
    const gp = groundPose(), slope = (gp.y - (car.gy ?? gp.y)) / dt; car.gy = gp.y;
    if (car.air) { car.vy -= 13 * dt; car.y += car.vy * dt; if (car.y < gp.y - 2.5 && stripOn) { say('Too short'); race ? reset() : splash(); return; } if (car.y <= gp.y && !(car.stunt && car.vy > 0)) { const st = car.stunt, v = car.vy - slope; car.air = false; car.y = gp.y; if (st) { landed(); jump = null; } if (v < -5) { sparks(car.x, car.y + .1, car.z, Math.min(40, -v * 3 | 0)); thump(-v / 25); shake = Math.min(.7, -v / 30) * hand.land; const k = 1 - Math.min(.12, (-v - 5) * .005) * hand.land; car.vx *= k; car.vz *= k; } car.vy = 0; } }
    else { const fall = car.vyG - 13 * dt; if (car.speed > 14 && car.y + fall * dt > gp.y + .035) { car.air = true; car.vy = clamp(car.vyG, -6, 7); if (jump && jump.t > 0) { Object.assign(car, { stunt: true, vy: clamp(jump.vy, 2.5, jump.r.mega ? 45 : 15), fr: 0, fp: 0, wr: 0, wp: 0, tr: 0, dir: 0, spin: 0, auto: 0, bite: 0, latch: 0 }); jump.x = car.x; jump.z = car.z; set('msg', ''); msgT = 0; } } else car.y = gp.y; }
    car.vyG = (car.vyG || 0) + (clamp(slope, -12, 12) - (car.vyG || 0)) * Math.min(1, dt * 14);
    if (car.air && car.stunt) { vis.pitch += (-Math.atan2(car.vy, Math.max(car.speed, 8)) * .55 - vis.pitch) * damp(2.5, dt); vis.roll *= 1 - 2 * dt; }
    if (!car.air) { vis.pitch += (gp.pitch - vis.pitch) * damp(16, dt); vis.roll += (gp.roll - vis.roll) * damp(16, dt); }
    if (g.strip) causeway(g.strip); else if (g.p && Math.abs(g.p.lat) < 14 && !car.air) stripOn = false;
    const p = g.p; collide(p); scoring(dt, p);
    if (race) track(); else if (p && p.r === W.main) { const L = W.main.len; let d = p.s - lastS; d -= Math.round(d / L) * L; if (Math.abs(d) < 60) { prog += d; lastS = p.s; } } else if (p) freeAt = p;
    if (gp.y < .3 && car.y < .4) { say('Splash'); splash(); }
  }
  // Where the car or plane is along the course. Only looks near the last known point, so short cuts don't count
  let ci = 0, freeAt = null, lost = 0; function track() {
    const c = crs, R = fl ? 14 : 12; let b = ci, d = 1e9; for (let j = -R; j <= R; j++) { const i = c.at(ci + j), e = (c.x[i] - car.x) ** 2 + (c.z[i] - car.z) ** 2; if (e < d) { d = e; b = i; } } const al = clamp((car.x - c.x[b]) * c.tx[b] + (car.z - c.z[b]) * c.tz[b], -c.step, c.step), s = b * c.step + al; if (d > (fl ? 220 : 45) ** 2) { // rejoined a little further on? pick the course up there, otherwise put the car back after a few seconds
      let z = -1, w = 13 * 13; if (!fl) for (let j = R; j <= 45; j++) { const i = c.at(ci + j), e = (c.x[i] - car.x) ** 2 + (c.z[i] - car.z) ** 2; if (e < w) { w = e; z = i; } } if (z >= 0) { let q = z * c.step - lastS; if (c.closed) q -= Math.round(q / c.len) * c.len; prog += q; lastS = z * c.step; ci = z; lost = 0; return; } if (!fl && !race.done && race.t > 0 && (lost += 1 / 120) > 5) { lost = 0; say('Back on course', 1.4); reset(); } return; } lost = 0; let q = s - lastS; if (c.closed) q -= Math.round(q / c.len) * c.len; if (Math.abs(q) < 90) { prog += q; lastS = s; ci = b; }
  }
  function putCourse(i, lat = 0, v = 0) { const c = crs; i = c.at(i); Object.assign(car, Physics.newCar()); car.x = c.x[i] + c.tz[i] * lat; car.z = c.z[i] - c.tx[i] * lat; car.yaw = Math.atan2(c.tx[i], c.tz[i]); car.vx = c.tx[i] * v; car.vz = c.tz[i] * v; const g = groundPose(); car.y = g.y; vis.pitch = g.pitch; vis.roll = g.roll; camYaw = car.yaw; jump = null; stripOn = !!W.onStrip(car.x, car.z); ci = i; lastS = i * c.step; hist = []; snapCam = true; }
  function splash() { thump(.6); if (stripOn && !race && !trial) { lose(); putStrip(Math.max(45, W.strip.L - 1700), 30); } else reset(); }
  function reset() { lose(); if (fl) return respawn(); if (race) { if (crs.id === 'sprint') { const f = W.strip.x - car.x, back = f > W.strip.L - 1100 && f < W.strip.b0; return putCourse(back ? Math.floor((W.strip.L - 1150) / crs.step) : ci, 0, back ? 45 : 0); } return putCourse(ci); } if (!stripOn && freeAt && freeAt.r !== W.main && Math.hypot(freeAt.r.x[freeAt.i] - car.x, freeAt.r.z[freeAt.i] - car.z) < 160) { const r = freeAt.r, i = freeAt.i, s = lastS; putAt(0); lastS = s; car.x = r.x[i]; car.z = r.z[i]; car.yaw = camYaw = Math.atan2(r.tx[i], r.tz[i]); const g = groundPose(); car.y = g.y; vis.pitch = g.pitch; vis.roll = g.roll; return; } if (stripOn && !race && !trial) return putStrip(stripF >= W.strip.b0 ? W.strip.b0 + 30 : Math.max(45, Math.min(stripF, W.strip.L - 1700))); putAt(Math.floor(lastS / W.main.step)); }
  function rewind(dt) { histT += dt * 2.6; while (histT > .05 && hist.length > 1) { histT -= .05; hist.pop(); } const h = hist[hist.length - 1]; if (h) { const f = damp(20, dt); car.air = h.air; car.stunt = h.stunt; car.fr = h.fr; car.fp = h.fp; if (hist.length > 1) { car.x += (h.x - car.x) * f; car.z += (h.z - car.z) * f; car.y += (h.y - car.y) * f; car.yaw += wrap(h.yaw - car.yaw) * f; } else Object.assign(car, { x: h.x, y: h.y, z: h.z, yaw: h.yaw }); } }
  let wasRew = false;

  function wheelsFx(dt) {
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw), hot = !car.air && (car.spin || car.bite || (Math.abs(car.beta) > .17 && car.speed > 6) || (inp.hand && car.speed > 6) || (inp.gas > .8 && car.speed < 7 && car.speed > .5 && hand.P / hand.m > 140));
    vis.spin += car.vf * dt / me.wr; vis.spinR += (inp.hand ? 0 : car.vf + (hot && inp.gas > .4 ? 14 : 0)) * dt / me.wr;
    const zr = CARS[look].zf - CARS[look].wb;
    for (const w of [0, 1]) { const q = CARS[look].tiny ? .06 : .72, l = w ? -q : q, x = car.x + s * zr + k * l, z = car.z + k * zr - s * l, y = W.ground(x, z).y; skidAt(w, x, y, z, hot && onRoad); if (hot && onRoad && Math.random() < dt * 34) puff(x, y + .25, z, car.vx * .25 + (Math.random() - .5) * 2, .9 + Math.random(), car.vz * .25 + (Math.random() - .5) * 2, W.rain ? '#dfe8ec' : buildOf(look).smoke, W.rain ? .2 : .3, .8); else if (!onRoad && car.speed > 6 && Math.random() < dt * 22) puff(x, y + .2, z, car.vx * .2, 1.3, car.vz * .2, '#b79c6c', .32, .8); }
  }

  // ---- camera ----
  let snapCam = true, airCam = 0; const cp = new T.Vector3(), ct = new T.Vector3(), cl = new T.Vector3();
  function camera(dt) {
    const port = cam.aspect < 1; let fov;
    if (mode === 'garage') {
      if (!orbit.drag) orbit.a += dt * .07; const d = port ? 9.4 : 6.6, L = CARS[look].L / 4.5; cp.set(car.x + Math.sin(orbit.a) * d * L * Math.cos(orbit.h), car.y + .7 + Math.sin(orbit.h) * d, car.z + Math.cos(orbit.a) * d * L * Math.cos(orbit.h)); if (me.plane) { cp.x += (cp.x - car.x) * 1.15; cp.z += (cp.z - car.z) * 1.15; cp.y += 1.2; } cp.y = Math.max(cp.y, W.ground(cp.x, cp.z).y + .4); cam.position.copy(cp); cam.lookAt(car.x, car.y + (me.plane ? .2 : .55), car.z); fov = port ? 52 : 40;
      const w = innerWidth, h = innerHeight; port || w < 640 ? cam.setViewOffset(w, h, 0, h * .2, w, h) : cam.setViewOffset(w, h, Math.min(w * .46, 410) / 2, 0, w, h);
    } else {
      if (port) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .09, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset(); const sp = car.speed, fly = car.air && car.stunt, want = (car.spin || fly) && sp > 3 ? Math.atan2(car.vx, car.vz) : car.vf > -1 && !car.bite ? car.yaw + car.beta * .62 : car.yaw; camYaw = snapCam ? want : camYaw + wrap(want - camYaw) * damp(car.bite ? 3.2 : 5.5, dt);
      const s = Math.sin(camYaw), k = Math.cos(camYaw), S = Math.sin(car.yaw), K = Math.cos(car.yaw); fov = (port ? 74 : 58) + save.opt.fov + clamp(sp * .22, 0, 16);
      airCam += ((fly ? 1 : 0) - airCam) * damp(4, dt); if (camMode === 2 && !fly) { const y = car.y + CARS[look].deck[4][1] + .34; cam.position.set(car.x + S * .55, y, car.z + K * .55); cam.lookAt(car.x + S * 20, y - .5 - Math.sin(vis.pitch) * 20, car.z + K * 20); }
      else { const d = (camMode === 1 ? 7.6 : 5.5) + sp * .018 + airCam * 2.6, h = (camMode === 1 ? 2.7 : 1.85) + airCam * .5; cp.set(car.x - s * d, car.y + h, car.z - k * d); cp.y = Math.max(cp.y, W.ground(cp.x, cp.z).y + 1.0); if (snapCam) { cam.position.copy(cp); cl.set(car.x, car.y, car.z); } if (snapCam) snapped = true; cam.position.x = cp.x; cam.position.z = cp.z; cam.position.y += (cp.y - cam.position.y) * damp(9, dt); ct.set(car.x + s * 3.5, car.y + 1.05, car.z + k * 3.5); cam.lookAt(ct); }
      if (shake > .01) { cam.position.x += Noise.wobble(clock * 24) * shake * .3 * save.opt.shake; cam.position.y += Noise.wobble(clock * 27 + 50) * shake * .3 * save.opt.shake; shake *= 1 - 5 * dt; } snapCam = false;
    }
    const nr = mode !== 'garage' && camMode === 2 && airCam < .5 ? .2 : .8; // a farther near plane keeps distant depth precise
    if (cam.near !== nr) { cam.near = nr; cam.updateProjectionMatrix(); }
    if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * (snapCam ? 1 : damp(4, dt)); cam.updateProjectionMatrix(); }
  }

  // ---- racing line and finish arch ----
  const line = (() => { const n = 46, g = new T.BufferGeometry(), ix = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 8), 4)); for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } g.setIndex(ix); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60 })); m.frustumCulled = false; m.renderOrder = 2; m.visible = false; m.userData.car = 1; m.n = n; return m; })();
  function raceLine() { // green: flat out. yellow: lift. red: brake
    line.visible = !!(race && !race.done && save.opt.line && !fl); if (!line.visible) return; const c = crs, P = line.geometry.attributes.position, C = line.geometry.attributes.color, g2 = hand.mu * ENV.grip * 8.6; let v = car.speed;
    for (let i = 0; i < line.n; i++) { const f = ci + 2 + i, q = c.at(f), lt = clamp((c.k[c.at(f + 6)] || 0) * 190, -3.4, 3.4) * (c.id === 'sprint' ? 0 : 1); if (!c.closed && f >= c.n) { P.setXYZ(i * 2, 0, -99, 0); P.setXYZ(i * 2 + 1, 0, -99, 0); continue; } for (const e of [0, 1]) { const o = lt + (e ? .55 : -.55), x = c.x[q] + c.tz[q] * o, z = c.z[q] - c.tx[q] * o, y = c.id === 'sprint' ? W.ground(x, z).y : c.y[q]; P.setXYZ(i * 2 + e, x, Math.max(y, W.ground(x, z).y) + .05, z); } const want = Math.sqrt(g2 / Math.max(Math.abs(c.k[q]), 1e-4)), room = Math.sqrt(want * want + 2 * 7.5 * i * c.step), d = room - v, r = d < -1 ? 1 : d < 5 ? 1 : .15, gr = d < -1 ? .12 : d < 5 ? .75 : .95, a = .5 * Math.min(1, (line.n - i) / 14) * Math.min(1, i / 3); C.setXYZW(i * 2, r, gr, .25, a); C.setXYZW(i * 2 + 1, r, gr, .25, a); }
    P.needsUpdate = C.needsUpdate = true;
  }
  const arches = {}; function setFinish(c) { for (const k in arches) arches[k].visible = false; if (!c || c.air || c.id === 'island') return; const i = c.closed ? 0 : c.at(c.start + Math.round(c.total / c.step)); const a = arches[c.id] = arches[c.id] || W.arch(scene, 0, 'FINISH', '#101214', '#ffffff', { x: c.x[i], y: c.id === 'sprint' ? W.strip.Y : c.y[i], z: c.z[i], yaw: Math.atan2(c.tx[i], c.tz[i]) }); a.visible = true; swap(a); }

  // ---- flying ----
  let gateI = 0, gates = null, safe = null, crashT = 0, flyers = [], trails = [], gearTip = 0; const fin = { lift: 0 };
  const gateMat = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  function makeGates(c) {
    if (gates) { scene.remove(gates); gates.traverse(o => o.geometry && o.geometry.dispose()); gates = null; } if (!c) return; gates = new T.Group(); gates.userData.car = 1;
    c.gates.forEach((g, i) => { const m = new T.Mesh(new T.TorusGeometry(g.r, 1.0, 10, 64), new T.MeshBasicMaterial({ color: '#fff', transparent: true })), n = new T.Group(); n.add(m); const post = new T.MeshStandardMaterial({ color: '#dfe3e4', roughness: .6 }), gy = Math.max(W.ground(g.x, g.z).y, -2), low = g.y - g.r - gy; if (low > .5 && low < 60) { const p = new T.Mesh(new T.CylinderGeometry(.35, .5, low + 1, 10), post); p.position.y = -g.r - (low + 1) / 2 + .4; n.add(p); } n.position.set(g.x, g.y, g.z); n.rotation.y = Math.atan2(g.tx, g.tz); m.rotation.x = -Math.atan(g.sl); n.ring = m; gates.add(n); }); scene.add(gates);
  }
  function lightGates() { if (!gates) return; const L = crs.gates.length, left = crs.laps * L + 1 - gateI, pul = .75 + .25 * Math.sin(clock * 6); gates.children.forEach((n, i) => { const d = (i - gateI % L + L) % L, m = n.ring.material; n.visible = d < 4 && d < left || d >= L - 1 && false; d === 0 ? m.color.setRGB(1.5 * pul + .4, .1 * pul, .01) : m.color.setRGB(.05, .62, .55); m.opacity = d === 0 ? 1 : .8; n.ring.scale.setScalar(d === 0 ? 1 : .98); }); }
  function gearSwap() { // down on the ground, folded away in the air
    if (!fl || crashT > 0 || race?.done) return; if (fl.gt && fl.ground) { say('Take off first', 1.2); return; }
    fl.gt = fl.gt ? 0 : 1; if (au && save.opt.sound) { const c = au.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(fl.gt ? 190 : 130, t); o.frequency.linearRampToValueAtTime(fl.gt ? 130 : 190, t + .85); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05 * vol(), t + .08); g.gain.setValueAtTime(.05 * vol(), t + .8); g.gain.linearRampToValueAtTime(0, t + .92); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 1); }
  }
  function clearFlyers() { for (const r of flyers) { scene.remove(r.o.g); r.o.dispose(); } flyers = []; }
  function endFlight() { if (!fl && !flyers.length && !gates) return; fl = null; clearFlyers(); makeGates(null); for (const t of trails) t.visible = false; $('hud').classList.remove('fly'); cam.up.set(0, 1, 0); if (!hi) cam.far = 1100; cam.updateProjectionMatrix(); }
  const pathAt = (c, s) => { const f = s / c.step, a = c.at(Math.floor(f)), b = c.at(a + 1), t = f - Math.floor(f), L = W.lerp; return { x: L(c.x[a], c.x[b], t), y: L(c.y[a], c.y[b], t), z: L(c.z[a], c.z[b], t), tx: L(c.tx[a], c.tx[b], t), tz: L(c.tz[a], c.tz[b], t), sl: L(c.slope[a], c.slope[b], t), k: L(c.k[a], c.k[b], t) }; };
  const START_V = 50;
  function startFlight(kind) {
    endFlight(); wing = save.planes.sel; look = save.car; fl = Planes.fresh(); audio(); if (!hi) { cam.far = 2600; } $('garage').hidden = true; $('sheet').hidden = true; $('hud').hidden = false; setTouch(touch); $('hud').classList.add('fly'); mode = 'drive'; paused = false; race = trial = zone = null; chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }; skills = []; set('msg', ''); prog = 0; crashT = 0; inp.steer = 0; fin.lift = 0; $('bRew').style.display = 'none'; W.setRamps(false); placeRivals('none'); refresh(); Object.assign(car, Physics.newCar()); kindNow = kind; stripOn = false; set('gas', 'Throttle'); set('brake', 'Slow'); set('hand', 'Boost');
    if (kind === 'air') { fl.gear = fl.gt = 0; makeGates(crs); gateI = 0; race = { t: -4.2, pos: 6 }; fl.slot = { back: 60, side: 0, up: 0 }; const ids = psp.jet ? ['javelin', 'peregrine', 'javelin', 'manta', 'peregrine'] : ['gull', 'dragonfly', 'harrow', 'comet', 'harrow'], cols = ['#38b6d8', '#ff5fa2', '#7ed957', '#6a2fb5', '#f4f3ee']; flyers = ids.map((id, i) => { const o = Planes.build(id, { paint: cols[i], paint2: ['#f4f3ee', '#101214', '#101214', '#f2c21a', '#c4122f'][i] }, true); o.setGear(0); o.g.userData.car = 1; scene.add(o.g); return { o, name: NAMES[i], prog: 0, v: START_V, side: (i % 2 ? 1 : -1) * (8 + (i >> 1) * 5), up: (i % 3 - 1) * 4, back: 34 + i * 13, sk: 1 - i * .016, bank: 0, done: 0, ph: i * 2.1, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0 }; }); formation(); say('Get ready', 1.4); }
    else { const S = W.strip; car.x = S.x - 60; car.z = S.z; car.y = S.y(60); car.yaw = camYaw = -Math.PI / 2; fl.ground = true; say(touch ? 'Hold Throttle to take off,\npull the stick ' + (save.opt.inv ? 'down' : 'up') + ' to climb' : 'Hold Shift or W to speed up,\n' + (save.opt.inv ? 'Down' : 'Up') + ' arrow to climb', 4); }
    snapCam = true; me.g.visible = true;
  }
  function formation() { // before the start everyone flies in formation toward the line
    const b = fl.slot, t = Math.min(0, race.t), s = -b.back + START_V * t, p = pathAt(crs, (s % crs.len + crs.len) % crs.len); car.x = p.x + p.tz * b.side; car.z = p.z - p.tx * b.side; car.y = p.y + b.up; car.yaw = Math.atan2(p.tx, p.tz); fl.pitch = Math.atan(p.sl); fl.bank = clamp(p.k * 40, -.6, .6); fl.v = car.speed = START_V; const cp = Math.cos(fl.pitch); car.vx = p.tx * START_V * cp; car.vz = p.tz * START_V * cp; car.vy = Math.sin(fl.pitch) * START_V; prog = s; lastS = (s % crs.len + crs.len) % crs.len; ci = crs.at(Math.floor(lastS / crs.step)); safe = { s: 0 };
  }
  function flyInput(dt) {
    const up = save.opt.inv ? -1 : 1; let st = (keys.a || keys.arrowleft ? 1 : 0) - (keys.d || keys.arrowright ? 1 : 0), li = ((keys.arrowup ? 1 : 0) - (keys.arrowdown ? 1 : 0)) * up, gas = keys.w || keys.shift ? 1 : 0, br = keys.s ? 1 : 0, bo = keys[' '] ? 1 : 0, rl = keys.q || tch.rl ? 1 : 0, rr = keys.e || tch.rr ? 1 : 0, direct = false;
    if (tch.steer || tch.lift) { st = tch.steer; li = (tch.lift || 0) * up; direct = true; } gas = Math.max(gas, tch.gas); br = Math.max(br, tch.brake); bo = bo || tch.hand; const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (p) { const ax = i => { const v = p.axes[i] || 0; return Math.abs(v) < .12 ? 0 : -Math.sign(v) * Math.pow((Math.abs(v) - .12) / .88, 1.4); }, b = i => p.buttons[i]?.value || 0; if (ax(0) || ax(1)) { st = ax(0); li = ax(1) * up; direct = true; } gas = Math.max(gas, b(7)); br = Math.max(br, b(6)); bo = bo || b(0) > .5; rl = rl || b(4) > .5 ? 1 : 0; rr = rr || b(5) > .5 ? 1 : 0; const now = { s: b(9) > .5, c: b(3) > .5, g: b(2) > .5 }; if (now.g && !padPrev.g) gearSwap(); if (now.s && !padPrev.s && !race?.done) paused ? resume() : pause(); if (now.c && !padPrev.c) { camMode = (camMode + 1) % 3; snapCam = true; } padPrev = now; }
    if (save.opt.auto || race && !br) gas = Math.max(gas, race ? .55 : 1); const se = save.opt.sensP, r = dt * (direct ? 11 : 4.2) * se; if (direct) { st = curve(st, se); li = curve(li, se); } inp.steer += clamp(st - inp.steer, -r, r); fin.lift += clamp(li - fin.lift, -r, r); inp.gas = gas; inp.brake = br; inp.hand = 0; fin.boost = bo; fin.roll = rl && rr || tch.rs ? 2 : rl ? 1 : rr ? -1 : 0;
  }
  function flyTick(dt) {
    flyInput(dt); if (race && race.t < 0) { formation(); return; }
    if (crashT > 0) { crashT -= dt; car.vx = car.vz = car.vy = 0; car.speed = 0; if (crashT <= 0) respawn(); return; }
    const over = race?.done, I = over ? { steer: 0, lift: clamp((60 - car.y) * .02, -.3, .5), gas: 0, brake: 0, boost: 0 } : { steer: inp.steer, lift: fin.lift, gas: inp.gas, brake: inp.brake, boost: fin.boost, roll: fin.roll, keep: save.opt.roll === 'stay' }; if (over) { const c = crs, q = c.at(ci + 8), e = wrap(Math.atan2(c.x[q] - car.x, c.z[q] - car.z) - car.yaw); I.steer = clamp(e * 2, -1, 1); I.lift = clamp((c.y[q] + 6 - car.y) * .03, -.6, .6); }
    if (fl.ground && !race) fl.tank = Math.min(1, fl.tank + dt * .2); else if (!race) fl.tank = Math.min(1, fl.tank + dt * .05); const px = car.x, py = car.y, pz = car.z, was = fl.ground; const r0 = Math.trunc(fl.ra / TAU); Planes.step(car, fl, I, psp, dt); { const n = Math.trunc(fl.ra / TAU); if (Math.abs(n) > Math.abs(r0) && fl.held) { skills = skills.filter(q => !q.roll); skills.unshift({ n: Math.abs(n) > 1 ? Math.abs(n) + ' rolls' : 'Barrel roll', t: 1.4, roll: 1 }); } else if (I.roll === 2 && !fl.ground && Math.abs(fl.rv) < .4) { const d = Math.round(Math.abs(wrap(fl.ra)) * 57.3); if (d > 12) { skills = skills.filter(q => !q.roll); skills.unshift({ n: d > 150 ? 'Inverted' : d > 65 && d < 115 ? 'Knife edge' : d + '\u00b0', t: .5, roll: 1 }); } } } car.air = !fl.ground; const g = W.ground(car.x, car.z); fl.gy = g.y; onRoad = g.road;
    if (fl.ground && fl.gear < .9 && fl.v > 2) { sparks(car.x + (Math.random() - .5) * 1.2, car.y + .15, car.z + (Math.random() - .5) * 1.2, 3); shake = Math.max(shake, .25); if (Math.random() < .5) puff(car.x, car.y + .2, car.z, car.vx * .2, 1, car.vz * .2, '#b8b2a6', .4, .9); }
    if (!race && was && !fl.ground && !gearTip) { gearTip = 1; } if (gearTip === 1 && !race && !fl.ground && car.y - g.y > 14) { gearTip = 2; if (fl.gt) say(touch ? 'Retract the gear\nto fly faster' : 'Press G to retract the gear\nand fly faster', 2.4); }
    if (!race && !fl.ground && !fl.gt && car.y - g.y < 32 && fl.pitch < -.02 && g.road && fl.v < psp.cruise * 1.02 && !(msgT > 0)) say('Gear is up', .7);
    if (!was && fl.ground) { shake = Math.min(.6, -fl.touch / 18); thump(.35); if (!race) { say(fl.belly ? 'Belly landing\nDeploy the gear' : g.road && fl.touch > -4 ? 'Smooth landing' : 'Landed', fl.belly ? 2.4 : 1.6); } }
    if (fl.dead) return crash(); if (!race) { if (!fl.ground && Math.hypot(car.x, car.z) > 3600) { say('Turning back to the island', 1.4); car.yaw += clamp(wrap(Math.atan2(-car.x, -car.z) - car.yaw), -.9, .9) * dt * 1.4; } if (!fl.ground && (fl.sT = (fl.sT || 0) + dt) > 1) { fl.sT = 0; safe = { x: car.x, y: Math.max(car.y, g.y + 45), z: car.z, yaw: car.yaw }; } return; }
    track(); if (over) return;
    // gates: crossing the ring's plane counts as through, or as a miss that cuts the power for a moment
    const G = crs.gates, L = G.length, q = G[gateI % L], d0 = (px - q.x) * q.tx + (pz - q.z) * q.tz, d1 = (car.x - q.x) * q.tx + (car.z - q.z) * q.tz; if (d0 < 0 && d1 >= 0) { const l = (car.x - q.x) * q.tz - (car.z - q.z) * q.tx, r = Math.hypot(l, car.y - q.y); if (r < 170) { gateI++; safe = { g: q }; if (r < q.r + .6) { const top = r < q.r * .4; fl.tank = Math.min(psp.tank, fl.tank + (top ? .42 : .26)); skills.unshift({ n: top ? 'Bullseye  +boost' : 'Gate', t: 1 }); save.cr += top ? 40 : 15; chime(top); } else { fl.cut = 1.3; say('Missed gate\nPower cut', 1.3); thump(.3); } } }
  }
  function chime(hi2) { if (!au || !save.opt.sound) return; const c = au.c, t = c.currentTime; for (const [f, d] of hi2 ? [[880, 0], [1320, .07]] : [[740, 0]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.16 * vol(), t + d + .01); g.gain.exponentialRampToValueAtTime(.001, t + d + .28); o.connect(g); g.connect(c.destination); o.start(t + d); o.stop(t + d + .3); } }
  function crash() { fl.dead = 0; crashT = 1.5; thump(1); shake = 1; say('Crashed', 1.4); for (let i = 0; i < 34; i++) puff(car.x + (Math.random() - .5) * 3, car.y + Math.random() * 2, car.z + (Math.random() - .5) * 3, (Math.random() - .5) * 9, 3 + Math.random() * 6, (Math.random() - .5) * 9, i % 3 ? '#4a4642' : '#ffb066', .75, 2.4); sparks(car.x, car.y, car.z, 50); }
  function respawn() {
    const k = Planes.fresh(); k.slot = fl.slot; k.tank = Math.max(.35, fl.tank); k.gear = k.gt = fl.gt; fl = k; crashT = 0; car.vy = 0; snapCam = true; if (race) { const c = crs, g = safe?.g, s = g ? g.i * c.step : 0, p = pathAt(c, (s + 6 + c.len) % c.len); car.x = p.x; car.y = p.y; car.z = p.z; car.yaw = Math.atan2(p.tx, p.tz); fl.pitch = Math.atan(p.sl); fl.v = psp.cruise; ci = c.at(Math.floor(((s + 6) % c.len) / c.step)); let q = ci * c.step - lastS; q -= Math.round(q / c.len) * c.len; prog += q; lastS = ci * c.step; }
    else if (safe && safe.x !== undefined) { Object.assign(car, { x: safe.x, y: safe.y, z: safe.z, yaw: safe.yaw }); fl.v = psp.cruise; } else { const S = W.strip; car.x = S.x - 60; car.z = S.z; car.y = S.y(60); car.yaw = -Math.PI / 2; fl.ground = true; fl.gear = fl.gt = 1; } camYaw = car.yaw;
  }
  function moveWing(dt) { // computer pilots follow the course line, each with their own offset
    if (!race) return; const c = crs, dif = [.82, .95, 1.07][save.opt.diff]; for (const r of flyers) { if (race.t < 0) r.prog = -r.back + START_V * race.t; else { const p = pathAt(c, ((r.prog % c.len) + c.len) % c.len), gap = r.prog - prog, band = clamp(1 - gap / 1100, .86, 1.12), tight = clamp(1.12 - Math.abs(p.k) * 14, .62, 1.05), want = r.done ? psp.cruise : (psp.cruise * .45 + psp.max * .55 + 5) * Planes.CLEAN * dif * r.sk * band * tight; r.v += clamp(want - r.v, -16 * dt, 9 * dt); r.prog += r.v * dt; if (!r.done && r.prog >= c.total) r.done = race.t; }
      const s = ((r.prog % c.len) + c.len) % c.len, p = pathAt(c, s), pk = pathAt(c, (s + 45) % c.len), w = Math.sin(clock * .5 + r.ph), sd = r.side * .62 + w * 2.4, u = r.up * .8 + Math.cos(clock * .41 + r.ph) * 1.6; r.x = p.x + p.tz * sd; r.z = p.z - p.tx * sd; r.y = Math.max(p.y + u, W.ground(r.x, r.z).y + 7); r.yaw = Math.atan2(p.tx, p.tz); r.vx = p.tx * r.v; r.vz = p.tz * r.v; r.bank += (clamp(pk.k * r.v * 1.0, -1.15, 1.15) - r.bank) * damp(2.2, dt); r.o.g.position.set(r.x, r.y, r.z); r.o.g.rotation.set(-Math.atan(p.sl), r.yaw, -r.bank, 'YXZ'); for (const q of r.o.spin) q.rotation.z += dt * 38; for (const q of r.o.flames) q.visible = false; }
  }
  function posePlane(dt) {
    if (!fl) { me.g.position.set(car.x, car.y, car.z); me.g.rotation.set(0, car.yaw, 0, 'YXZ'); me.g.visible = true; return; }
    const stand = me.stand(fl.gear), lift = fl.ground ? stand : 0; me.setGear(fl.gear); $('gearB').textContent = fl.gt ? 'Retract gear' : 'Deploy gear'; $('gearB').classList.toggle('on', Math.abs(fl.gt - fl.gear) > .02); fl.up = (fl.up ?? lift) + (lift - (fl.up ?? lift)) * damp(8, dt); me.g.position.set(car.x, car.y + (fl.ground ? stand : Math.max(0, fl.up)), car.z); me.g.rotation.set(-fl.pitch, car.yaw, -fl.bank - fl.ra, 'YXZ'); me.g.visible = !(camMode === 2) && crashT <= 0; for (const q of me.spin) q.rotation.z += dt * (fl.ground ? 8 + fl.v * .8 : 34); for (const q of me.flames) { q.visible = !!fl.on; q.scale.set(1, 1, .8 + Math.random() * .5); } me.head.emissiveIntensity = W.night ? 5 : .8; me.tail.emissiveIntensity = W.night ? 5 : .8;
    wingTrails();
  }
  const WT = 34; function wingTrails() { // vapour from the wing tips when turning hard, rolling or boosting
    if (!trails.length) for (let k = 0; k < 2; k++) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(WT * 3), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(WT * 4), 4)); const l = new T.Line(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); l.frustumCulled = false; l.pts = []; l.userData.car = 1; l.layers.set(1); scene.add(l); trails.push(l); }
    const on = !fl.ground && crashT <= 0 && camMode !== 2 ? clamp(Math.abs(fl.bank) - .55, 0, .6) + fl.on * .5 + (Math.abs(fl.rv) > 2 || Math.abs(Math.sin(fl.ra)) > .4 ? .5 : 0) : 0; col.set(pbOf(wing).trail); trails.forEach((l, k) => { l.visible = true; qv.set((k ? -1 : 1) * me.half * .97, .1, -.6).applyEuler(me.g.rotation).add(me.g.position); if (snapped || Math.hypot(qv.x - (l.pts[0]?.[0] ?? qv.x), qv.z - (l.pts[0]?.[2] ?? qv.z)) > 60) l.pts = []; l.pts.unshift([qv.x, qv.y, qv.z, on]); if (l.pts.length > WT) l.pts.pop(); const P = l.geometry.attributes.position, C = l.geometry.attributes.color; for (let i = 0; i < WT; i++) { const q = l.pts[Math.min(i, l.pts.length - 1)]; P.setXYZ(i, q[0], q[1], q[2]); C.setXYZW(i, col.r, col.g, col.b, q[3] * (1 - i / WT)); } P.needsUpdate = C.needsUpdate = true; });
  }
  let camP = 0, camB = 0; function flyCam(dt) {
    const port = cam.aspect < 1; if (port) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .07, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset(); if (snapCam) { camYaw = car.yaw; camP = fl.pitch; camB = fl.bank; } camYaw += wrap(car.yaw - camYaw) * damp(4.6, dt); camP += (fl.pitch - camP) * damp(4.2, dt); camB += (fl.bank - camB) * damp(3, dt); const s = Math.sin(camYaw), k = Math.cos(camYaw), cpz = Math.cos(camP), sp = Math.sin(camP), y0 = car.y + (fl.ground ? me.stand(fl.gear) : 0);
    if (camMode === 2) { const S = Math.sin(car.yaw), Kk = Math.cos(car.yaw), c1 = Math.cos(fl.pitch), s1 = Math.sin(fl.pitch); cam.position.set(car.x + S * c1 * 2, y0 + .9 + s1 * 2, car.z + Kk * c1 * 2); ct.set(cam.position.x + S * c1 * 20, cam.position.y + s1 * 20, cam.position.z + Kk * c1 * 20); const b = -fl.bank; cam.up.set(Math.cos(car.yaw) * -Math.sin(b), Math.cos(b), -Math.sin(car.yaw) * -Math.sin(b)); }
    else { const d = (camMode === 1 ? 19 : 13) + (me.half - 4) * .9 + fl.on * 1.5; cp.set(car.x - s * cpz * d, y0 - sp * d * .9 + 3.1, car.z - k * cpz * d); cp.y = Math.max(cp.y, Math.max(W.ground(cp.x, cp.z).y, .4) + 1.2); cam.position.copy(cp); ct.set(car.x + s * 9, y0 + sp * 9 + 1.1, car.z + k * 9); const b = -camB * .32; cam.up.set(k * -Math.sin(b), Math.cos(b), -s * -Math.sin(b)); }
    if (shake > .01) { cam.position.x += Noise.wobble(clock * 24) * shake * .5 * save.opt.shake; cam.position.y += Noise.wobble(clock * 27 + 50) * shake * .5 * save.opt.shake; shake *= 1 - 4 * dt; } if (fl.on) shake = Math.max(shake, .1); cam.lookAt(ct); if (snapCam) snapped = true; snapCam = false; const fov = (port ? 76 : 60) + save.opt.fov + fl.on * 11 + clamp(fl.v / psp.max, 0, 1.2) * 8; if (cam.near !== .8) { cam.near = .8; cam.updateProjectionMatrix(); } if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * damp(3.5, dt); cam.updateProjectionMatrix(); }
  }
  function hudFly(dt) {
    const [u, un] = unit(), alt = Math.max(0, car.y - Math.max(.4, fl.gy ?? 0)); set('spd', String(Math.round(car.speed * u))); set('unit', un); set('gear', save.opt.kmh ? Math.round(alt) + ' m' : Math.round(alt * 3.28084 / 10) * 10 + ' ft'); if (!touch) $('gear').textContent += fl.gt ? ', gear down' : ', gear up'; const tk = $('tach').firstChild; tk.style.transform = `scaleX(${clamp(fl.tank / psp.tank, 0, 1)})`; tk.style.background = fl.on ? 'var(--hot)' : 'var(--aqua)'; $('chain').style.opacity = skills.length ? 1 : 0; set('pts', ''); $('mult').style.display = 'none'; $('bar').style.transform = 'scaleX(0)'; skills.forEach(s => s.t -= dt); skills = skills.filter(s => s.t > 0).slice(0, 2); set('skill', skills.map(s => s.n).join('\n')); if (msgT > 0 && (msgT -= dt) <= 0) set('msg', '');
    let e; if (race) { const pos = online ? standings().findIndex(q => q.me) + 1 : 1 + flyers.filter(r => r.prog > prog).length; if (!race.done) race.pos = pos; e = `P${race.pos} of ${online ? standings().length : 6}\n${time(Math.max(0, race.t))}\n${lapText()}`; lightGates(); } else e = online ? `${Net.peers.size + 1} players` : fmt(save.cr) + ' cr'; set('ev', e); const G = $('gate'), q = race && !race.done && race.t > -1 ? crs.gates[gateI % crs.gates.length] : null; G.hidden = !q; if (q) { const d = Math.hypot(q.x - car.x, q.y - car.y, q.z - car.z), [X, Y, out] = edge(q.x, q.y, q.z); set('gate', dist(d)); G.classList.toggle('out', out); G.style.transform = `translate(${(X * .5 + .5) * innerWidth | 0}px,${(.5 - Y * .5) * innerHeight | 0}px) translate(${out ? (X > 0 ? '-100%' : '0') : '-50%'},-50%)`; } drawMap();
  }
  // Screen position of a point, held at the edge on the side to turn when it is out of view
  function edge(x, y, z) { tv.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); const back = tv.z > -.5; if (back) tv.z = -.5; tv.applyMatrix4(cam.projectionMatrix); let X = tv.x, Y = tv.y; const out = back || Math.abs(X) > .92 || Math.abs(Y) > .8; if (out) { if (back) Y = -.1; X = clamp(X, -.92, .92); if (back && Math.abs(X) < .92) X = X < 0 ? -.92 : .92; Y = clamp(Y, -.35, .55); } return [X, Y, out]; }
  function flyHelp() { const ud = save.opt.inv ? 'down to climb, up to dive' : 'up to climb, down to dive'; sheet(`<h2>Paused</h2><p>${touch ? 'Stick left and right to bank and turn, ' + ud + '. Hold Throttle for more speed, Slow for tighter turns, Boost to use the blue bar.' : 'Left and right (or A and D) turn, arrows ' + ud + '. W or Shift for more speed, S to slow for tight turns, Space to boost, C for the camera.'}</p><p><b>Rolling:</b> tap ${touch ? 'a Roll button' : 'Q or E'} for one full roll that dodges sideways. Hold it to keep rolling. ${touch ? 'Slide your thumb onto the other Roll button, or hold both,' : 'Hold Q and E together'} to freeze at any angle, even upside down. ${save.opt.roll === 'stay' ? 'Let go to stay at that angle, and tap to level out' : 'Let go to level out'}.</p><p><b>Landing gear:</b> ${touch ? 'tap the Gear button' : 'press G'} to fold it away and fly 8% faster. Races start with it up. Put it down again before you land.</p><p>${race ? 'Fly through every ring. Each one refills your boost, and the middle refills more. Missing one cuts your power for a moment.' : 'To land, slow down and come in level and gently over a road, the skidpad or the causeway.'}</p><div class="acts"><button class="go" data-a="resume">Resume</button><button data-a="reset">${race ? 'Back to the last gate' : 'Back in the air'}</button><button data-a="again">Restart</button><button data-a="settings">Settings</button><button data-a="garage">Garage</button></div>`); }

  // ---- HUD ----
  const lapText = () => crs.laps > 1 ? `Lap ${clamp(Math.floor(prog / crs.len) + 1, 1, crs.laps)} of ${crs.laps}` : `${Math.round(clamp(prog / crs.total, 0, 1) * 100)}%`;
  const mapc = $('map').getContext('2d'), set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  function hud(dt) {
    if (fl) return hudFly(dt); const [u, un] = unit(); set('spd', String(Math.round(car.speed * u))); set('unit', un); set('gear', car.vf < -.5 ? 'R' : hand.ev ? 'E' : String(car.gear)); const tk = $('tach').firstChild; tk.style.transform = `scaleX(${clamp(car.rpm, 0, 1)})`; tk.style.background = car.rpm > .9 ? 'var(--hot)' : '#fff';
    const on = chain.pts >= 20; $('chain').style.opacity = on || skills.length ? 1 : 0; set('pts', on ? fmt(chain.pts) : ''); $('mult').style.display = on ? '' : 'none'; set('mult', '×' + chain.mult); $('bar').style.transform = `scaleX(${on ? clamp(chain.t / 1.8, 0, 1) : 0})`;
    skills.forEach(s => s.t -= dt); skills = skills.filter(s => s.t > 0).slice(0, 2); set('skill', skills.map(s => s.n).join('\n'));
    if (msgT > 0 && (msgT -= dt) <= 0) set('msg', '');
    const fly = car.air && car.stunt; set('hand', fly ? 'Roll' : 'Drift'); set('brake', fly ? 'Flip' : 'Brake');
    if (W.rampsOn && !fly && hintT < 3 && msgT <= 0) for (const r of W.ramps) { if (r.mega) continue; const dx = r.x - car.x, dz = r.z - car.z, f = dx * r.s + dz * r.k; if (f > 20 && f < 110 && Math.abs(dx * r.k - dz * r.s) < 9 && car.vx * r.s + car.vz * r.k > 9) { hintT++; say(touch ? r.n + ' ahead\nIn the air: steer to spin,\nFlip, or Roll + steer' : r.n + ' ahead\nIn the air: A/D spin, S backflip,\nSpace + A/D barrel roll', 2.4); break; } }
    let e = ''; if (online && (race || trial)) { const L = standings(), at = L.findIndex(q => q.me) + 1; if (race) race.pos = at; e = `P${at} of ${L.length}\n` + (race ? `${time(Math.max(0, race.t))}\n${lapText()}` : `${Math.max(0, trial.t).toFixed(1)}s\n${fmt(trial.score)}`); } else if (online) e = `${Net.peers.size + 1} players\n${fmt(save.cr)} cr`; else if (race) { const pos = 1 + rivals.filter(r => r.prog > prog).length; race.pos = race.done ? race.pos : pos; e = `P${race.pos} of 6\n${time(Math.max(0, race.t))}\n${lapText()}`; } else if (trial) e = `${Math.max(0, trial.t).toFixed(1)}s\n${fmt(trial.score)}`; else if (zone) e = `Zone\n${fmt(zone.p)}`; else e = fmt(save.cr) + ' cr'; set('ev', e);
    drawMap(); }
  function drawMap() {
    const c = mapc, m = W.main, z = fl ? .2 : .34, s = Math.sin(camYaw), k = Math.cos(camYaw), P = (x, y) => { const dx = (x - car.x) * z, dz = (y - car.z) * z; return [112 - (dx * k - dz * s), 124 - (dx * s + dz * k)]; };
    c.clearRect(0, 0, 224, 224); c.save(); c.beginPath(); c.arc(112, 112, 111, 0, 7); c.clip(); c.lineJoin = 'round';
    W.roads.forEach((r, ri) => { c.beginPath(); let pen = false; for (let i = 0; i <= r.n; i += 3) { const q = r.at(i), x = r.x[q], y = r.z[q]; if (Math.abs(x - car.x) + Math.abs(y - car.z) > (fl ? 900 : 560)) { pen = false; continue; } const [a, b] = P(x, y); pen ? c.lineTo(a, b) : c.moveTo(a, b); pen = true; } c.strokeStyle = ri ? '#7fa5a8' : '#fff'; c.lineWidth = ri ? 5 : 7; c.stroke(); });
    if (race) { c.beginPath(); let pen = false; for (let i = 0; i <= crs.n; i += 2) { const q = crs.at(i), X = crs.x[q], Y = crs.z[q]; if (Math.abs(X - car.x) + Math.abs(Y - car.z) > 620) { pen = false; continue; } const [a, b] = P(X, Y); pen ? c.lineTo(a, b) : c.moveTo(a, b); pen = true; } c.strokeStyle = '#ff4b2e'; c.lineWidth = 5; c.stroke(); if (fl) crs.gates.forEach((g, i) => { const [a, b] = P(g.x, g.z); c.fillStyle = i === gateI % crs.gates.length ? '#ff4b2e' : '#8fe3d8'; c.beginPath(); c.arc(a, b, i === gateI % crs.gates.length ? 9 : 5, 0, 7); c.fill(); }); }
    if (!race && !fl) for (const q of ZONES) { c.beginPath(); for (let i = q.a; i <= q.b; i += 3) { const [a, b] = P(m.x[i], m.z[i]); i === q.a ? c.moveTo(a, b) : c.lineTo(a, b); } c.strokeStyle = '#ff4b2e'; c.lineWidth = 8; c.stroke(); }
    { const S = W.strip, L = (a, b) => { const lo = Math.max(a, S.x - car.x - 650), hi = Math.min(b, S.x - car.x + 650); if (hi <= lo) return; const p = P(S.x - lo, S.z), q = P(S.x - hi, S.z); c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.strokeStyle = '#ffb59f'; c.lineWidth = 9; c.stroke(); }; L(0, S.L + S.ramp); L(S.b0, S.end); }
    if (W.rampsOn) for (const r of W.ramps) { const [a, b] = P(r.x, r.z); c.fillStyle = '#8fe3d8'; c.beginPath(); c.moveTo(a, b - 9); c.lineTo(a + 8, b + 7); c.lineTo(a - 8, b + 7); c.closePath(); c.fill(); }
    const [px, py] = P(W.PLAZA.x, W.PLAZA.z); c.fillStyle = '#7fa5a8'; c.beginPath(); c.arc(px, py, 72 * z, 0, 7); c.fill();
    for (const r of (fl ? flyers : rivals).concat(mates)) if (r.o.g.visible) { const [a, b] = P(r.x, r.z); c.fillStyle = r.p ? '#8fe3d8' : '#f2c21a'; c.beginPath(); c.arc(a, b, 7, 0, 7); c.fill(); }
    c.translate(112, 124); c.rotate(-wrap(car.yaw - camYaw)); c.fillStyle = '#ff4b2e'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath(); c.fill(); c.stroke(); c.restore();
  }

  // ---- modes ----
  function garage() { clearTimeout(endT); endFlight(); setFinish(null); crs = null; line.visible = false; online = null; if (lookOf !== save.time + save.rain) { lookOf = save.time + save.rain; W.setLook(scene, renderer, save.time, save.rain); } bankQuiet(); mode = 'garage'; paused = false; race = trial = zone = null; look = save.car; placeRivals('none'); W.setRamps(false); $('hud').hidden = true; $('sheet').hidden = true; $('garage').hidden = false; refresh(); putAt(24, 0); vis.spin = vis.spinR = 0; me.body.rotation.set(0, 0, 0); store(); ui(); if (me.plane) car.y += me.gear; }
  function bankQuiet() { if (chain.pts) bank(); skills = []; }
  // id: which course. Plane modes are 'air' (a race) and 'sky' (free flight)
  let lastCourse = 'island'; function start(kind, id) {
    clearTimeout(endT); if (kind === 'race' || kind === 'air') lastCourse = id = (kind === 'air' ? W.air : W.course)[id] ? id : kind === 'air' ? 'coast' : 'island'; crs = kind === 'race' ? W.course[id] : kind === 'air' ? W.air[id] : null; setFinish(crs); if (kind === 'air' || kind === 'sky') return startFlight(kind); endFlight(); set('gas', 'Gas'); mode = 'drive'; look = save.car; refresh(); audio(); $('garage').hidden = true; $('sheet').hidden = true; $('hud').hidden = false; setTouch(touch); mode = 'drive'; paused = false; race = trial = zone = null; chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }; skills = []; set('msg', ''); prog = 0; inp.steer = 0;
    $('bRew').style.display = kind === 'free' || kind === 'strip' ? '' : 'none'; const m = W.main;
    if (kind === 'race') { prog = -61; race = { t: -3.6, pos: 6 }; { const q = Physics.rating(CARS[look], buildOf(look)); makeRivals(q >= 925 ? 'x' : q >= 700 ? 'high' : q >= 430 ? 'mid' : 'low'); } const b = Math.round(61 / crs.step); putCourse(crs.closed ? crs.n - b : Math.max(1, crs.start - b), 0); prog = -b * crs.step; lastProgBase(); placeRivals('race'); }
    if (kind === 'trial') { putAt(262); trial = { t: 75, score: 0 }; say('Drift for points\n75 seconds', 2.2); placeRivals('none'); }
    W.setRamps(kind === 'race' ? !!crs.ramps : kind !== 'trial');
    if (kind === 'stunt') { const r = W.roads[1], i = 8; putAt(0); car.x = r.x[i]; car.z = r.z[i]; car.yaw = camYaw = Math.atan2(r.tx[i], r.tz[i]); car.y = groundPose().y; trial = { t: 90, score: 0, stunt: 1 }; hintT = 0; say('Stunt show\nJump, spin, drift. 90 seconds', 2.4); placeRivals('none'); }
    if (kind === 'strip') { putStrip(45); placeRivals('none'); say('Two miles, dead straight\nHold it flat for the jump', 3); }
    if (kind === 'free') { putAt(14); placeRivals(save.opt.traffic ? 'free' : 'none'); say(touch ? 'Hold gas, steer,\ntap Drift to slide,\nhold Drift to spin' : 'WASD to drive, Space to drift, hold it to spin\nR rewind  C camera  T reset', 3.5); }
    lastI = Math.floor(lastS / m.step); kindNow = kind;
  }
  function lastProgBase() { if (!crs.closed) prog = (ci - crs.start) * crs.step; }
  let kindNow = 'free';
  function pause() { if (online) return netMenu(); paused = true; if (fl) return flyHelp(); sheet(`<h2>Paused</h2><p>${touch ? 'Hold Drift while steering to start a slide, then keep the gas on and steer to hold the angle. Steer the other way to link into the next corner.' : 'WASD or arrows drive, Space is the handbrake, R rewinds (free roam), C changes camera, T resets to the road. Gamepads work too.'}</p><p><b>Spin to any angle:</b> hold ${touch ? 'Drift' : 'Space'} and steer to rotate. Center the steering to freeze the angle, or steer back to undo it. Let go of ${touch ? 'Drift' : 'Space'} with the gas on to drive off where the nose points.<br><b>In the air:</b> steer for a flat spin, ${touch ? 'Flip' : 'S'} for a backflip, ${touch ? 'Roll' : 'Space'} plus steer for a barrel roll. Let go before you land and the car levels itself.</p><div class="acts"><button class="go" data-a="resume">Resume</button><button data-a="reset">Reset to road</button>${kindNow !== 'free' ? '<button data-a="again">Restart</button>' : ''}<button data-a="settings">Settings</button><button data-a="garage">Garage</button></div>`); }
  function resume() { paused = false; $('sheet').hidden = true; }
  function sheet(h) { $('card').innerHTML = h; $('sheet').hidden = false; $('card').querySelector('button')?.focus({ preventScroll: true }); }
  let endT; function finish(title, rows) { store(); endT = setTimeout(() => { if (mode !== 'drive') return; sheet(`<h2>${title}</h2><dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><div class="acts"><button class="go" data-a="again">Go again</button><button data-a="garage">Garage</button></div>`); }, 1500); }
  function events(dt) {
    if (race) { const o = race.t; race.t = race.done ? race.t : online ? online.t : race.t + dt; for (const n of [3, 2, 1]) if (o < -n + .001 && race.t >= -n || (n === 3 && o < -3 && race.t >= -3)) say(String(n), .9); if (o < 0 && race.t >= 0) say('Go', .9);
      if (!race.done && online && prog >= crs.total) { bank(); race.done = 1; netDone(race.t); } else if (!race.done && prog >= crs.total) { bank(); race.done = 1; const pos = 1 + rivals.filter(r => r.done).length; race.pos = pos; const pay = Math.round([9000, 6000, 4200, 3000, 2200, 1500][pos - 1] * (crs.pay || 1) * [.8, 1, 1.35][save.opt.diff]), bk = bestKey(crs), best = save.best[bk]; save.cr += pay; if (!best || race.t < best) save.best[bk] = race.t; if (!save.best[bk + 'P'] || pos < save.best[bk + 'P']) save.best[bk + 'P'] = pos; say(pos === 1 ? 'You win' : 'Finished P' + pos, 2); finish(pos === 1 ? 'Race won' : `Finished P${pos}`, [['Time', time(race.t)], ['Best time', time(save.best[bk])], ['Prize', '+' + fmt(pay) + ' cr'], ['Credits', fmt(save.cr)]]); }
      else if (!race.done && race.t > 0) { const m = crs; if (!fl && Math.hypot(m.x[ci] - car.x, m.z[ci] - car.z) > 45 && msgT <= 0) say(touch ? 'Off course\nPause, then Reset' : 'Off course\nPress T to reset', 1); } }
    if (trial && !trial.done) { trial.t = online ? 75 - Math.max(0, online.t) : trial.t - dt; if (trial.t <= 0 && online) { bank(); trial.done = 1; netDone(trial.score); } else if (trial.t <= 0) { bank(); trial.done = 1; const s = trial.score, bk = trial.stunt ? 'stunt' : 'trial', G = trial.stunt ? [8000, 25000, 60000] : [8000, 25000, 55000], n = G.filter(g => s > g).length, pay = 600 + n * 2000; save.cr += pay; save.best[bk] = Math.max(save.best[bk] || 0, s); say('Time', 1.4); finish((trial.stunt ? 'Stunt show ' : 'Drift trial ') + stars(n), [['Score', fmt(s)], ['Best', fmt(save.best[bk])], ['Prize', '+' + fmt(pay) + ' cr'], ['Credits', fmt(save.cr)]]); } }
  }

  const bestKey = c => c.id === 'island' ? 'race' : 'c_' + c.id;

  // ---- online play ----
  let online = null, mates = [], lookOf = save.time + save.rain, sendT = 0, tags = $('tags'), pubAt = 0, note = '';
  const EV = { race: ['Road race', 'First across the line wins'], air: ['Plane race', 'Fly the rings, first home wins'], drift: ['Drift battle', '75 seconds, biggest score wins'], cruise: ['Cruise', 'Free roam together, ramps on'], sky: ['Free flight', 'Explore the sky together'] };
  const isRace = ev => ev === 'race' || ev === 'air', isAir = ev => ev === 'air' || ev === 'sky', evCourse = g => isRace(g.ev) ? (g.ev === 'air' ? W.air : W.course)[g.cs] : null;
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const myName = () => save.opt.name || 'Driver', share = pub => { const b = buildOf(save.car); Net.share({ n: pub ? '' : myName(), c: save.car, b: { ...Net.pack(b), plate: pub ? 'COAST' : b.plate }, w: { id: save.planes.sel, ...(({ paint, paint2, trail }) => ({ paint, paint2, trail }))(pbOf(save.planes.sel)) }, fin: null }); };
  function remakeRemotes() { for (const m of mates) { scene.remove(m.o.g); m.o.dispose(); m.tag.remove(); } mates = []; }
  function mateFor(p) {
    const air = !!fl, W0 = p.wing || { id: 'gull', ...Planes.stock('gull') }; let m = mates.find(q => q.p.id === p.id); if (m && m.ver === p.ver && m.air === air) { m.p = p; return m; } if (m) { scene.remove(m.o.g); m.o.dispose(); m.tag.remove(); mates.splice(mates.indexOf(m), 1); }
    const o = air ? Planes.build(W0.id, W0, true) : Cars.build(p.car, p.build, level === 'ultra' ? false : true); o.g.userData.car = 1; o.g.visible = false; scene.add(o.g); const tag = document.createElement('div'); tag.textContent = Net.nameOf(p); tags.append(tag); m = { air, p, o, name: Net.nameOf(p), ver: p.ver, tag, x: 0, y: 0, z: 0, vx: 0, vz: 0, v: 0, yaw: 0, spin: 0, bump: 0, dir: 1 }; mates.push(m); return m;
  }
  const tv = new T.Vector3(), dist = d => save.opt.kmh ? (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km') : d < 300 ? Math.round(d * 3.281 / 50) * 50 + ' ft' : (d / 1609).toFixed(1) + ' mi';
  // Until a player's first position arrives, their car stands on its starting spot
  const slot = (ev, i) => { const row = i >> 1, lat = i % 2 ? -3 : 3, c = ev === 'race' ? crs : W.main, back = Math.round((20 + row * 9) / c.step); return [ev === 'race' ? (c.closed ? c.n - back : Math.max(1, c.start - back)) : (ev === 'drift' ? 262 : 20) - row * 3, lat, c]; };
  function waiting(p) { const g = Net.game; let i = g ? g.grid.indexOf(p.id) : -1; if (i < 0 || fl) return null; const [q0, lat, m] = slot(online.ev, i), q = m.at(q0), x = m.x[q] + m.tz[q] * lat, z = m.z[q] - m.tx[q] * lat; return [x, W.ground(x, z).y, z, Math.atan2(m.tx[q], m.tz[q]), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }
  // Line up a little behind another player
  function joinUp(id) { const m = mates.find(q => q.p.id === id); if (!m || !m.o.g.visible) return false; const s = Math.sin(m.yaw), k = Math.cos(m.yaw), v = Math.min(m.v, 22); if (fl) { const g = Math.max(W.ground(m.x - s * 40, m.z - k * 40).y, .4); Object.assign(car, { x: m.x - s * 40 + k * 14, z: m.z - k * 40 - s * 14, y: Math.max(m.y + 5, g + 25), yaw: m.yaw, vy: 0 }); camYaw = m.yaw; fl.ground = false; fl.bank = fl.pitch = 0; fl.v = Math.max(psp.cruise * .8, Math.min(m.v, psp.max)); crashT = 0; snapCam = true; return true; } bankQuiet(); car.x = m.x - s * 11 + k * 2.4; car.z = m.z - k * 11 - s * 2.4; car.yaw = camYaw = m.yaw; car.vx = s * v; car.vz = k * v; car.vy = 0; car.air = false; const g = groundPose(); car.y = g.y; vis.pitch = g.pitch; vis.roll = g.roll; snapCam = true; return true; }
  function sendState() { const r2 = v => Math.round(v * 1000) / 1000; if (fl) { Net.move([car.x, car.y + (fl.ground ? me.stand(fl.gear) : 0), car.z, wrap(car.yaw), -fl.pitch, wrap(-fl.bank - fl.ra), car.vx, car.vy || 0, car.vz, inp.steer].map(r2).concat(Date.now(), Math.round(prog * 10) / 10, 0, (fl.on ? 8 : 0) | (fl.gt ? 0 : 4))); return; } const fly = car.air && car.stunt, slide = !car.air && car.speed > 6 && (Math.abs(car.beta) > .2 || car.spin); Net.move([car.x, car.y, car.z, wrap(car.yaw), wrap(vis.pitch + (fly ? car.fp : 0)), wrap(vis.roll + (fly ? car.fr : 0)), car.vx, car.air ? car.vy : 0, car.vz, car.steer].map(r2).concat(Date.now(), Math.round(prog * 10) / 10, trial ? Math.round(trial.score + (trial.done ? 0 : chain.pts * chain.mult)) : 0, (inp.brake > .1 || inp.hand ? 1 : 0) | (slide ? 2 : 0) | (fly ? 4 : 0))); }
  setInterval(() => { if (document.hidden && online && Net.on && mode === 'drive') { car.vx = car.vz = car.vy = 0; sendState(); } }, 900); // drawing stops in a hidden tab, so stay visible to the others from here
  function netTick(dt) {
    if (!Net.on) { if (mates.length) remakeRemotes(); return; }
    for (const m of mates.slice()) if (!Net.peers.has(m.p.id)) { scene.remove(m.o.g); m.o.dispose(); m.tag.remove(); mates.splice(mates.indexOf(m), 1); }
    if (online) online.t = (Net.hostNow() - online.at) / 1000; if (mode !== 'drive' || !online) { for (const m of mates) { m.o.g.visible = false; m.tag.style.display = 'none'; } return; }
    for (const p of Net.peers.values()) {
      const m = mateFor(p), v = p.rid === online.rid ? Net.at(p) || waiting(p) : null, o = m.o; o.g.visible = !!v; if (!v) { m.tag.style.display = 'none'; continue; }
      [m.x, m.y, m.z, m.yaw] = v; m.vx = v[6]; m.vz = v[8]; m.v = Math.hypot(m.vx, m.vz); if (m.air) { o.g.position.set(m.x, m.y, m.z); o.g.rotation.set(v[4], m.yaw, v[5], 'YXZ'); { const w = v[13] & 4 ? 0 : 1; m.gear = m.gear === undefined ? w : m.gear + clamp(w - m.gear, -dt / .9, dt / .9); o.setGear(m.gear); } for (const q of o.spin) q.rotation.z += dt * 34; for (const q of o.flames) { q.visible = !!(v[13] & 8); q.scale.z = .8 + Math.random() * .5; } o.head.emissiveIntensity = o.tail.emissiveIntensity = W.night ? 5 : .8; } else { const f = m.vx * Math.sin(m.yaw) + m.vz * Math.cos(m.yaw), fl = v[13] | 0; m.spin += f * dt / o.wr; pose(o, m.x, m.y, m.z, m.yaw, v[4], v[5], v[9], m.spin, m.spin);
      const fly = fl & 4; for (const u of o.under) u.visible = !fly; if (fly) { qv.set(0, .55, 0).applyEuler(o.g.rotation); o.g.position.set(m.x - qv.x, m.y + .55 - qv.y, m.z - qv.z); }
      o.head.emissiveIntensity = W.night ? 4 : .8; o.tail.emissiveIntensity = fl & 1 ? 4 : W.night ? 1.4 : .35; if (fl & 2 && Math.random() < dt * 30) puff(m.x - Math.sin(m.yaw) * 1.4, m.y + .3, m.z - Math.cos(m.yaw) * 1.4, m.vx * .2, 1, m.vz * .2, p.build.smoke, .3, .9); }
      // name tag: over the car when it is in view, otherwise at the edge of the screen on the side to look
      const d = Math.hypot(m.x - car.x, m.z - car.z), away = Date.now() - p.seen > 5000 && v[10] !== 0, label = m.name + (d > 45 ? ' ' + dist(d) : '') + (away ? ' (away)' : ''); if (m.label !== label) m.tag.textContent = m.label = label;
      const [X, Y, out] = edge(m.x, m.y + (m.air ? 3.4 : 1.95), m.z);
      m.tag.classList.toggle('out', out); m.tag.style.display = ''; m.tag.style.transform = `translate(${(X * .5 + .5) * innerWidth | 0}px,${(.5 - Y * .5) * innerHeight | 0}px) translate(${out ? (X > 0 ? '-100%' : '0') : '-50%'},-100%)`;
    }
    if (online.meet) { const h = mates.find(q => q.o.g.visible && q.p.snaps.length); if (h && joinUp(h.p.id)) online.meet = 0; else if ((online.meet -= dt) <= 0) online.meet = 0; }
    if ((sendT += dt) >= .048) { sendT = 0; sendState(); }
  }
  function standings() {
    const L = [{ me: true, name: Net.pub ? 'You' : myName() + ' (you)', fin: online.fin, prog, score: trial ? trial.score + (trial.done ? 0 : chain.pts * chain.mult) : 0 }]; for (const p of Net.peers.values()) if (p.rid === online.rid) L.push({ name: Net.nameOf(p), fin: p.fin == null ? null : isRace(online.ev) ? p.fin : p.fin * 1000, prog: p.prog, score: p.score });
    return L.sort(isRace(online.ev) ? (a, b) => (a.fin ?? 1e9) - (b.fin ?? 1e9) || b.prog - a.prog : (a, b) => (b.fin ?? b.score) - (a.fin ?? a.score));
  }
  function netDone(v) { online.fin = v; Net.share({ fin: isRace(online.ev) ? v : Math.min(v, 36000 * 1000) / 1000 }); const at = standings().findIndex(q => q.me) + 1, pay = [7000, 5000, 3800, 3000, 2400, 2000][at - 1] || 2000; online.pay = pay; save.cr += pay; store(); say(isRace(online.ev) ? (at === 1 ? 'You win' : 'Finished P' + at) : 'Time', 1.8); setTimeout(() => { if (online && online.fin === v) results(); }, 1700); }
  function results() { sheet(`<h2>${race && crs ? crs.name : EV[online.ev][0]}</h2><div id="rank"></div><p>Prize +${fmt(online.pay)} cr</p><div class="acts">${Net.host ? '<button class="go" data-a="netstart">Go again</button><button data-a="netlobby">Back to lobby</button>' : `<p>${Net.pub ? 'The next race starts soon' : 'Waiting for the host'}</p>`}<button data-a="netleave">Leave room</button></div>`); fillRank(); }
  function rows(id, list) { const e = $(id); if (!e) return; e.textContent = ''; for (const [a, b] of list) { const d = document.createElement('div'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; d.append(x, y); e.append(d); } }
  function fillRank() { if (online && $('rank')) rows('rank', standings().map((q, i) => [`${i + 1}. ${q.name}`, isRace(online.ev) ? (q.fin == null ? 'Still racing' : time(q.fin)) : fmt(q.fin ?? q.score)])); }
  function netMenu() { sheet(`<h2>Menu</h2><p>The game keeps going while this is open.</p><div class="acts"><button class="go" data-a="resume">Resume</button>${online.ev === 'cruise' || online.ev === 'sky' ? [...Net.peers.values()].map(p => `<button data-a="netgoto" data-v="${p.id.replace(/[^\w-]/g, '')}">Go to ${esc(Net.nameOf(p))}</button>`).join('') : ''}<button data-a="reset">${fl ? (race ? 'Back to the last gate' : 'Back in the air') : 'Reset to road'}</button><button data-a="settings">Settings</button>${Net.host ? '<button data-a="netlobby">End round for everyone</button>' : ''}<button data-a="netleave">Leave room</button></div>`); }
  function friends() {
    sheet(`<h2>Play with friends</h2><label class="fld" for="nick">Your name</label><input type="text" id="nick" maxlength="14" autocomplete="off"><div class="acts" style="margin-top:14px"><button class="go" data-a="netcreate">Create a room</button><div class="joinrow"><input type="text" id="code" maxlength="8" placeholder="Room code" autocomplete="off" aria-label="Room code"><button data-a="netjoin">Join</button></div>${Net.canQuick ? '<button data-a="netquick">Quick race with anyone</button>' : ''}<button data-a="modes">Back</button></div><p id="netmsg" role="status"></p>`); $('nick').value = save.opt.name || ''; $('nick').addEventListener('input', e => { save.opt.name = e.target.value.replace(/[^\p{L}\p{N} _.\-]/gu, '').slice(0, 14); store(); }); $('code').addEventListener('keydown', e => { if (e.key === 'Enter') netGo(() => Net.join($('code').value)); }); set('netmsg', note); note = '';
  }
  let busy = false; async function netGo(f, pub) { if (busy) return; busy = true; audio(); share(pub); set('netmsg', 'Connecting'); try { await f(); pubAt = 0; if (!online) lobby(); } catch (e) { if ($('netmsg')) set('netmsg', e.message || 'Could not connect'); else { note = e.message; friends(); } } busy = false; }
  const invite = () => location.href.split('#')[0] + '#room-' + Net.code;
  function lobby() {
    const g = Net.game, H = Net.host; sheet(`<h2>${Net.pub ? 'Public room' : 'Room <span id="rc"></span>'}</h2>${Net.pub ? '<p>Races start by themselves once two people are here.</p>' : `<p>${Net.inClaude ? 'Friends you invited to this game can open it, pick Play with friends and enter the code.' : 'Send friends the link, or have them enter the code.'}</p>${Net.inClaude ? '' : '<button data-a="netcopy" style="width:100%;margin-bottom:12px">Copy invite link</button>'}`}<div id="who"></div>${H && !Net.pub ? `<h3 class="fld">Event</h3><div class="row">${Object.keys(EV).map(k => `<button data-a="netev" data-v="${k}" aria-pressed="${g.ev === k}">${EV[k][0]}</button>`).join('')}</div>${isRace(g.ev) ? `<h3 class="fld" style="margin-top:12px">Course</h3><div class="row">${Object.values(g.ev === 'air' ? W.air : W.course).map(c => `<button data-a="netcs" data-v="${c.id}" aria-pressed="${g.cs === c.id}">${c.name}</button>`).join('')}</div>` : ''}` : ''}<p id="evd" style="margin-top:10px"></p><div class="acts">${H && !Net.pub ? '<button class="go" data-a="netstart" id="nstart">Start</button>' : ''}<button data-a="netleave">Leave room</button></div>`); if ($('rc')) set('rc', Net.code); $('card').dataset.v = 'lobby'; fillLobby();
  }
  function fillLobby() { if (!$('who')) return; const g = Net.game, cn = evCourse(g); rows('who', [[Net.pub ? 'You' : myName() + ' (you)', isAir(g.ev) ? PL[save.planes.sel].name : CARS[save.car].name], ...[...Net.peers.values()].map(p => [Net.nameOf(p) + (p.id === Net.hostId ? ' (host)' : ''), isAir(g.ev) ? PL[p.wing?.id || 'gull'].name : CARS[p.car].name])]); set('evd', g.ph === 'go' ? `${cn ? cn.name : EV[g.ev][0]} in progress. You're in the next one` : cn ? `${EV[g.ev][0]}, ${cn.name}: ${lapsOf(cn)}. ${EV[g.ev][1]}` : `${EV[g.ev][0]}: ${EV[g.ev][1]}`); const b = $('nstart'); if (b) { const alone = !Net.peers.size && g.ev !== 'cruise' && g.ev !== 'sky'; b.disabled = alone; b.textContent = alone ? 'Waiting for players' : 'Start'; } }
  const lapsOf = c => `${c.laps} ${c.laps > 1 ? 'laps' : c.closed ? 'lap' : 'run'}`;
  function round(ev, cs = Net.game.cs) { Net.setGame({ ph: 'go', ev, cs, rid: (Net.game.rid || 0) + 1, at: Date.now() + (ev === 'cruise' || ev === 'sky' ? 0 : 5600), time: Net.pub ? ['golden', 'day', 'night'][Math.random() * 3 | 0] : save.time, rain: Net.pub ? Math.random() < .3 : save.rain, grid: [Net.me, ...Net.peers.keys()] }); }
  function begin(g) {
    let i = g.grid.indexOf(Net.me); const late = i < 0; if (late) { if (g.ev !== 'cruise' && g.ev !== 'sky') return; i = Net.peers.size; } const m = W.main, lk = g.time + g.rain; if (lookOf !== lk) { lookOf = lk; W.setLook(scene, renderer, g.time, g.rain); }
    start({ race: 'race', drift: 'trial', air: 'air', sky: 'sky' }[g.ev] || 'free', g.cs); clearFlyers(); online = { ev: g.ev, rid: g.rid, at: g.at, t: (Net.hostNow() - g.at) / 1000, fin: null, pay: 0 }; if (g.ev === 'cruise' || g.ev === 'sky') { online.t = 1; if (late) online.meet = 8; } placeRivals('none'); $('bRew').style.display = 'none'; const row = i >> 1, lat = i % 2 ? -3 : 3;
    if (g.ev === 'race') { const [q] = slot('race', i); putCourse(q, lat); prog = (crs.closed ? q - crs.n : q - crs.start) * crs.step; race.t = online.t; say('Get ready', 1.6); } else if (g.ev === 'air') { fl.slot = { back: 24 + row * 16, side: lat * 3.4, up: (i % 3 - 1) * 3 }; race.t = online.t; formation(); } else if (g.ev === 'sky') { car.x += row * 16; car.z += lat * 1.4; } else putAt((g.ev === 'drift' ? 262 : 14 + 6) - row * 3, lat);
    lastI = Math.floor(lastS / m.step); lamps(); share(Net.pub); Net.share({ rid: g.rid, fin: null });
  }
  Net.change = () => {
    if (!Net.on) return; const g = Net.game; if (g) { if (g.ph === 'go' && (!online || online.rid !== g.rid) && Net.tried !== g.rid) { Net.tried = g.rid; begin(g); } if (g.ph === 'lobby' && online) { garage(); lobby(); return; } } if (Net.host !== Net.wasHost) { Net.wasHost = Net.host; if (!online && $('who')) { lobby(); return; } } if (online) fillRank(); else fillLobby();
  };
  let known = new Set(); setInterval(() => { // say who came and went
    const now = new Map([...Net.peers.values()].filter(p => p.name || Net.pub).map(p => [p.id, Net.nameOf(p)])); if (online && mode === 'drive') { for (const [id, n] of now) if (!known.has(id)) say(n + ' joined', 1.6); if ([...known].some(id => !Net.peers.has(id)) && Net.on) say('A player left', 1.6); } known = new Set(now.keys());
  }, 1000);
  Net.closed = why => { Net.tried = null; const was = online; if (was || mode === 'drive') garage(); note = why; friends(); };
  // Public rooms run themselves
  setInterval(() => { if (!Net.on || !Net.pub || !Net.host) return; const g = Net.game, n = Date.now(); if (g.ph === 'lobby') { if (!Net.peers.size) { pubAt = 0; set('evd', 'Waiting for one more player'); } else { pubAt = pubAt || n + 15000; if ($('evd')) set('evd', `Starting in ${Math.max(0, Math.ceil((pubAt - n) / 1000))}`); if (n > pubAt) { pubAt = 0; { const q = Math.random(), pick = o => Object.keys(o)[Math.random() * Object.keys(o).length | 0]; q < .55 ? round('race', pick(W.course)) : q < .8 ? round('air', pick(W.air)) : round('drift'); } } } } else { const L = online ? standings() : [], some = L.some(q => q.fin != null), all = L.length && L.every(q => q.fin != null); if (some && !pubAt) pubAt = n + 45000; if (all && pubAt > n + 12000) pubAt = n + 12000; if (pubAt && n > pubAt || n > g.at + 420000) { pubAt = 0; Net.setGame({ ...g, ph: 'lobby' }); } } }, 500);
  function netClick(a, v, t) {
    if (a === 'friends') friends(); else if (a === 'modes') modes(); else if (a === 'netcreate') netGo(Net.create); else if (a === 'netjoin') netGo(() => Net.join($('code').value)); else if (a === 'netquick') netGo(() => Net.quick(i => i > 1 && set('netmsg', 'Looking for an open room')), true);
    else if (a === 'netev') { Net.setGame({ ...Net.game, ev: v, cs: v === 'air' ? 'coast' : 'island' }); lobby(); } else if (a === 'netcs') { Net.setGame({ ...Net.game, cs: v }); lobby(); } else if (a === 'netstart') { round(Net.game.ev); } else if (a === 'netlobby') Net.setGame({ ...Net.game, ph: 'lobby' }); else if (a === 'netleave') { Net.leave(); Net.tried = null; if (mode === 'drive') garage(); $('sheet').hidden = true; }
    else if (a === 'netgoto') { joinUp(v); resume(); } else if (a === 'netcopy') { const done = s => { t.textContent = s; }; try { navigator.clipboard.writeText(invite()).then(() => done('Link copied'), () => done(invite())); } catch (e) { done(invite()); } } else return false; return true;
  }

  // ---- garage UI ----
  const UP = { eng: ['Engine', 'more power and top speed'], trn: ['Gearbox', 'faster shifts, quicker launches'], wt: ['Weight', 'lighter, better at everything'], tyre: ['Tire quality', 'more grip'], brk: ['Brakes', 'stops shorter'], sus: ['Suspension', 'sharper, steadier, softer landings'], ang: ['Drift kit', 'more steering angle'] }, COST = [0, 2500, 6000, 12000], LV = ['Stock', 'Street', 'Sport', 'Race'];
  const SWAP = { asp: [['na', 'Natural', 0], ['tc', 'Turbo', 7000], ['sc', 'Supercharger', 7000]], drv: [['RWD', 'Rear', 8000], ['AWD', 'All wheels', 8000], ['FWD', 'Front', 4000]] };
  const cls = Physics.cls;
  // What each part does, in a few words
  const FXT = {
    cmp: { street: 'Balanced everywhere.', sport: 'More dry grip, slightly worse in rain.', slick: 'Huge dry grip, poor in rain and off road.', drift: 'Less grip, a tail that slides easily and extra steering angle.', rally: 'Best off road, decent in rain, slower on tarmac.', rain: 'Best in the wet.' },
    kit: { 0: 'No change.', 1: 'A little downforce and grip.', 2: 'Wider track for more grip, with more drag.', 3: 'Most grip and downforce of the kits, with the most drag.' },
    front: { none: 'No front downforce.', lip: 'Light front downforce, almost no drag.', splitter: 'Strong front grip at speed.', canard: 'Most front grip at speed, noticeable drag.' },
    diffuser: { stock: 'No change.', sport: 'Rear grip at speed for almost no drag.', race: 'More rear grip at speed for little drag.' },
    spoiler: { none: 'Least weight.', lip: 'A touch of rear grip and less drag.', duck: 'Light rear grip at speed.', wing: 'Good rear grip at speed.', big: 'Strong rear grip, steadier drifts at speed.', swan: 'Very strong rear grip, efficient.', twin: 'Most rear grip, most drag.', tail: 'Cuts drag for a higher top speed.' },
    hood: { stock: 'No change.', scoop: 'A little power, a little drag.', vent: 'Cooler engine: a little power and front grip.', carbon: 'Saves 11 kg.', blower: 'More power, more weight and drag.' },
    roof: { stock: 'No change.', carbon: 'Saves 9 kg up high.', scoop: 'A little power, a little drag.', fin: 'Steadier at high speed.' },
    exhaust: { stock: 'No change.', quad: 'A little power.', center: 'A little power, lighter.', side: 'More power, lighter.', titan: 'Most power, lightest.' },
    width: { 0: 'Least drag.', 1: 'More grip, a little drag.', 2: 'Most grip, more drag.' }, rimsize: { 0: 'Lighter wheels.', 1: 'Balanced.', 2: 'Slightly more grip, heavier.' }
  };
  const btns = (k, l, v) => `<div class="row">${l.map(([a, n]) => `<button data-a="set" data-k="${k}" data-v="${a}" aria-pressed="${String(v) === a}">${n}</button>`).join('')}</div>${FXT[k] ? `<p class="fx">${FXT[k][v] || ''}</p>` : ''}`;
  const sws = (k, l, v, pick) => `<div class="row">${l.map(c => `<button class="sw" data-a="set" data-k="${k}" data-v="${c}" style="--c:${c}" aria-label="Color ${c}" aria-pressed="${v === c}"></button>`).join('')}${pick ? `<input type="color" id="pick-${k}" data-k="${k}" value="${v}" aria-label="Custom color">` : ''}</div>`;
  const opt = (k, l, v) => `<div class="row">${l.map(([a, n]) => `<button data-a="opt" data-k="${k}" data-v="${a}" aria-pressed="${String(v) === String(a)}">${n}</button>`).join('')}</div>`;
  const yes = [['true', 'On'], ['false', 'Off']], lmh = [['0.7', 'Low'], ['1', 'Normal'], ['1.45', 'High']];
  const settings = () => { const o = save.opt, R = (n, k, l, h) => `<h3>${n}</h3>${opt(k, l, o[k])}${h ? `<p class="fx">${h}</p>` : ''}`, S = n => `<h3 class="grp">${n}</h3>`; return S('Controls')
    + R('Plane climb and dive', 'inv', [['true', 'Inverted'], ['false', 'Normal']], o.inv ? 'Pull down to climb, push up to dive, like a real flight stick.' : 'Push up to climb, pull down to dive.')
    + R('When you let go of a roll', 'roll', [['level', 'Level out'], ['stay', 'Stay at that angle']], o.roll === 'stay' ? 'Tap a roll to come back level.' : '')
    + R('Plane sensitivity', 'sensP', lmh) + R('Steering sensitivity', 'sensC', lmh) + R('Touch button side', 'lefty', [['false', 'Right-handed'], ['true', 'Left-handed']]) + R('Roll button positions', 'rswap', [['false', 'Standard'], ['true', 'Swapped']]) + R('Automatic gas and throttle', 'auto', [['false', 'Off'], ['true', 'On']])
    + S('Driving') + R('Rival difficulty', 'diff', [['0', 'Easy'], ['1', 'Normal'], ['2', 'Hard']]) + R('Drift assist', 'assist', [['1', 'On'], ['0', 'Off, simulation']]) + R('Racing line', 'line', yes) + R('Free roam traffic', 'traffic', yes)
    + S('Camera') + R('Field of view', 'fov', [['-9', 'Close'], ['0', 'Normal'], ['11', 'Wide']]) + R('Camera shake', 'shake', [['1', 'Full'], ['0.4', 'Low'], ['0', 'Off']])
    + S('Sound and units') + R('Volume', 'sound', [['false', 'Off'], ['0.25', 'Low'], ['0.55', 'Medium'], ['true', 'Full']]) + R('Speed', 'kmh', [['false', 'mph'], ['true', 'km/h']]) + '<div class="acts" style="margin-top:22px"><button data-a="optreset">Reset these settings</button></div>'; };
  const setSheet = keep => { const y = $('card').scrollTop; sheet(`<h2>Settings</h2>${settings()}<div class="acts" style="margin-top:8px"><button class="go" data-a="setback">Done</button></div>`); $('card').scrollTop = keep ? y : 0; };
  const psets = (k, l, v) => `<div class="row">${l.map(c => `<button class="sw" data-a="pset" data-k="${k}" data-v="${c}" style="--c:${c}" aria-label="Color ${c}" aria-pressed="${v === c}"></button>`).join('')}<input type="color" id="pk-${k}" data-p="${k}" value="${v}" aria-label="Custom color"></div>`;
  function pstats(id) { const b = pbOf(id), q = Planes.spec(id, b), r = Planes.rating(id, b), [u, un] = unit(), R = q.cruise / q.turn; return `<div id="stats"><div class="keys"><h2 class="rank"><i class="c${cls(r)}">${cls(r)}</i><span>${r}</span></h2>${[['Top', Math.round(q.max * Planes.CLEAN * u) + ' ' + un], ['Boost', Math.round(q.boost * Planes.CLEAN * u) + ' ' + un], ['Turn radius', save.opt.kmh ? Math.round(R) + ' m' : Math.round(R * 3.281) + ' ft']].map(([a, c]) => `<div><span>${a}</span><b>${c}</b></div>`).join('')}</div></div>`; }
  const TABS = {
    Cars: b => stats(b) + Object.keys(CARS).sort((p, q) => CARS[p].price - CARS[q].price).map(id => { const c = CARS[id], own = save.owned.includes(id), r = Physics.rating(c, buildOf(id)); return `<button class="car" data-a="car" data-v="${id}" aria-pressed="${look === id}"><b>${c.name}</b><i class="rk"><u class="c${cls(r)}">${cls(r)}</u> ${r}</i><span>${c.kind}, ${c.drive}</span><span>${own ? 'Owned' : fmt(c.price) + ' cr'}</span></button>`; }).join(''),
    Planes: () => { const b = pbOf(wing), own = save.planes.owned.includes(wing); return pstats(wing) + Object.keys(PL).map(id => { const c = PL[id], o = save.planes.owned.includes(id), r = Planes.rating(id, pbOf(id)); return `<button class="car" data-a="plane" data-v="${id}" aria-pressed="${wing === id}"><b>${c.name}</b><i class="rk"><u class="c${cls(r)}">${cls(r)}</u> ${r}</i><span>${c.kind}</span><span>${o ? 'Owned' : fmt(c.price) + ' cr'}</span></button>`; }).join('') + (own ? Object.keys(Planes.UPS).map(k => { const mx = b['max_' + k] || 0; return `<h3>${Planes.UPS[k][0]}: ${Planes.UPS[k][1]}</h3><div class="row">${LV.map((n, i) => `<button data-a="pup" data-k="${k}" data-v="${i}" aria-pressed="${b[k] === i}" ${i > mx + 1 ? 'disabled' : ''}>${n}${i > mx ? ' ' + fmt(COST[i]) : ''}</button>`).join('')}</div>`; }).join('') : '') + `<h3>Main color</h3>${psets('paint', PARTS.paints, b.paint)}<h3>Accent color</h3>${psets('paint2', PARTS.paints, b.paint2)}<h3>Wing trail color</h3>${psets('trail', PARTS.smoke, b.trail)}`; },
    Paint: b => `<h3>Body color</h3>${sws('paint', PARTS.paints, b.paint, 1)}<h3>Finish</h3>${btns('finish', PARTS.finish, b.finish)}<h3>Livery</h3>${btns('livery', PARTS.livery, b.livery)}<h3>Livery color</h3>${sws('paint2', PARTS.paints, b.paint2, 1)}<h3>Accent color</h3>${sws('paint3', PARTS.paints, b.paint3, 1)}<h3>Race number and plate</h3><div class="row"><input type="text" id="num" maxlength="2" inputmode="numeric" aria-label="Race number" style="width:80px"><input type="text" id="plate" maxlength="8" aria-label="License plate"></div><h3>Plate style</h3>${btns('pl', PARTS.pl, b.pl)}<h3>Headlights</h3>${btns('hl', PARTS.hl, b.hl)}<h3>Window tint</h3>${btns('tint', PARTS.tint, b.tint)}<h3>Underglow</h3>${btns('glow', PARTS.glow, b.glow)}<h3>Tire smoke</h3>${sws('smoke', PARTS.smoke, b.smoke, 1)}`,
    Body: b => stats(b) + (CARS[look].tiny ? '<h3>Skin</h3>' + btns('skin', PARTS.skin, b.skin) + '<p class="fx">This one is too small for most body parts. They still change the stats, but only the spoiler shows.</p>' : '') + `<h3>Body kit</h3>${btns('kit', PARTS.kit, b.kit)}<h3>Front bumper</h3>${btns('front', PARTS.front, b.front)}<h3>Spoiler</h3>${btns('spoiler', PARTS.spoiler, b.spoiler)}<h3>Rear diffuser</h3>${btns('diffuser', PARTS.diffuser, b.diffuser)}<h3>Hood</h3>${btns('hood', PARTS.hood.filter(h => !CARS[look].ev || h[0] !== 'blower'), b.hood)}<h3>Roof</h3>${btns('roof', PARTS.roof, b.roof)}${CARS[look].ev ? '' : `<h3>Exhaust</h3>${btns('exhaust', PARTS.exhaust, b.exhaust)}`}`,
    Wheels: b => stats(b) + `<h3>Tire compound</h3>${btns('cmp', PARTS.cmp, b.cmp)}<h3>Tire width</h3>${btns('width', PARTS.width, b.width)}<h3>Wheel design</h3>${btns('wheel', PARTS.wheel, b.wheel)}<h3>Wheel size</h3>${btns('rimsize', PARTS.rimsize, b.rimsize)}<h3>Wheel color</h3>${sws('rim', PARTS.rims, b.rim, 1)}<h3>Brake caliper color</h3>${sws('cal', PARTS.rims, b.cal, 1)}`,
    Upgrades: b => stats(b) + Object.keys(UP).map(k => { const mx = b['max_' + k] || 0; return `<h3>${UP[k][0]}: ${UP[k][1]}</h3><div class="row">${LV.map((n, i) => `<button data-a="up" data-k="${k}" data-v="${i}" aria-pressed="${b[k] === i}" ${i > mx + 1 ? 'disabled' : ''}>${n}${i > mx ? ' ' + fmt(COST[i]) : ''}</button>`).join('')}</div>`; }).join('') + Object.keys(SWAP).filter(k => k !== 'asp' || !CARS[look].ev).map(k => { const cur = b[k] || (k === 'drv' ? CARS[look].drive : 'na'); return `<h3>${k === 'asp' ? 'Engine boost' : 'Driven wheels'}</h3><div class="row">${SWAP[k].filter(o => k !== 'drv' || o[0] !== 'FWD' || CARS[look].drive === 'FWD').map(([v, n, c]) => { const free = !c || k === 'drv' && v === CARS[look].drive || b['own_' + v]; return `<button data-a="swap" data-k="${k}" data-v="${v}" aria-pressed="${cur === v}">${n}${free ? '' : ' ' + fmt(c)}</button>`; }).join('')}</div><p class="fx">${{ na: 'Smooth, instant response.', tc: 'Most extra power, builds up a moment after you hit the gas.', sc: 'Extra power right away, a little heavier.', RWD: 'Lighter, easiest to drift.', AWD: 'Best launches and off-road grip, heavier.', FWD: 'Light and stable, hard to drift.' }[cur]}</p>`; }).join(''),
    Tune: b => stats(b) + `<h3>Quick setups</h3><div class="row">${Object.keys(PRE).map(k => `<button data-a="pre" data-v="${k}">${PRE[k][0]}</button>`).join('')}</div>` + SL.map(([g, l]) => { const list = l.filter(e => e[0] !== 'split' || (b.drv || CARS[look].drive) === 'AWD'); return list.length ? `<h3 class="grp">${g}</h3>` + list.map(([k, n, a, z, lo, hh, tip]) => `<label class="sl" for="t-${k}"><span>${n}</span><b id="v-${k}">${show(k, b[k])}</b></label><input type="range" id="t-${k}" data-k="${k}" min="${a}" max="${z}" step="1" value="${k === 'ride' ? -b[k] : b[k]}"><div class="lab"><span>${lo}</span><span>${hh}</span></div><p class="fx">${tip}</p>`).join('') : ''; }).join(''),
    World: () => `<h3>Time of day</h3>${opt('time', [['golden', 'Golden hour'], ['day', 'Midday'], ['night', 'Night']], save.time)}<h3>Weather</h3>${opt('rain', [['false', 'Dry'], ['true', 'Rain']], save.rain)}<h3>Graphics</h3>${opt('gfx', [['ultra', 'Ultra, for gaming PCs'], ['high', 'High, optimized'], ['low', 'Low']], level)}${hi ? `<h3>Color grade</h3>${opt('grade', [['natural', 'Realistic'], ['cinematic', 'Cinematic'], ['street', 'Street night'], ['vivid', 'Arcade']], save.opt.grade)}<h3>Resolution</h3>${opt('res', [['max', 'Maximum'], ['high', 'High'], ['fast', 'Faster']], save.opt.res)}<h3>Motion blur</h3>${opt('blur', [['true', 'On'], ['false', 'Off']], save.opt.blur)}` : Gfx.ok ? '' : '<p style="margin:8px 0 0">This device can only run Low.</p>'}<h3>Show frame rate</h3>${opt('fps', [['true', 'On'], ['false', 'Off']], !!save.opt.fps)}`,
    Settings: () => settings()
  };
  // Tuning sliders: key, name, lowest, highest, end labels, what it does
  const SL = [
    ['Tires', [['tpF', 'Front pressure', 18, 42, 'Soft', 'Hard', 'About 30 psi (2.1 bar) grips best on road. Go lower for dirt and rain, higher for top speed.'], ['tpR', 'Rear pressure', 18, 42, 'Soft', 'Hard', 'More than the front makes the tail slide more.']]],
    ['Gearing', [['fd', 'Final drive', -10, 10, 'Top speed', 'Acceleration', 'Short gears pull harder but run out of speed sooner.']]],
    ['Alignment', [['camber', 'Camber', 0, 9, 'None', 'Stanced', 'Around 2 degrees adds cornering grip. More looks low but costs grip and braking.'], ['toe', 'Toe', -5, 5, 'Stable', 'Sharp', 'Sharp turns in faster but is more nervous.']]],
    ['Springs and ride', [['spr', 'Springs', -10, 10, 'Soft', 'Stiff', 'Stiff reacts faster on road. Soft is better off road and leans more.'], ['ride', 'Ride height', -4, 9, 'Low', 'High', 'Low grips better on road. High is better off road.'], ['damp', 'Damping', -10, 10, 'Lively', 'Settled', 'Settled keeps more speed after jumps and calms slides.']]],
    ['Anti-roll bars', [['arbF', 'Front bar', -10, 10, 'Soft', 'Stiff', 'Stiffer resists sliding and makes the car push wide.'], ['arbR', 'Rear bar', -10, 10, 'Soft', 'Stiff', 'Stiffer makes the car rotate more.']]],
    ['Aero', [['aeF', 'Front downforce', 0, 100, 'Less drag', 'More grip', 'Needs a front lip, splitter or kit to work.'], ['aeR', 'Rear downforce', 0, 100, 'Less drag', 'More grip', 'Needs a spoiler, diffuser or kit to work.']]],
    ['Brakes', [['bb', 'Brake balance', -10, 10, 'Rear', 'Front', 'Rear helps turn in under braking. Front is steadier.'], ['bp', 'Brake pressure', -10, 10, 'Gentle', 'Strong', 'Strong stops shorter but leaves less grip for turning.']]],
    ['Differential', [['dif', 'Lock', -10, 10, 'Open', 'Locked', 'Locked puts more power down and slides more easily.'], ['split', 'Power to the rear', -10, 10, 'Front', 'Rear', 'Rear feels like a rear-drive car, front is steadier.']]],
    ['Drifting', [['bias', 'Balance', -100, 100, 'Planted', 'Tail-happy', 'Overall drift feel.']]]
  ];
  const PRE = { stock: ['Reset', {}], grip: ['Grip', { spr: 5, ride: 7, camber: 2, arbF: 1, arbR: 2, damp: 4, aeF: 80, aeR: 80, bp: 4 }], drift: ['Drift', { tpF: 28, tpR: 34, arbF: -3, arbR: 6, dif: 9, bias: 45, camber: 5, toe: 2, spr: 4, split: 9, ride: 5 }], speed: ['Top speed', { fd: -9, tpF: 34, tpR: 34, aeF: 0, aeR: 0, ride: 9 }], drag: ['Launch', { fd: 5, tpF: 30, tpR: 28, dif: 8, aeF: 0, aeR: 20, split: 2 }], dirt: ['Off road', { tpF: 22, tpR: 22, spr: -8, ride: -4, damp: 6, arbF: -5, arbR: -5 }] };
  const show = (k, v) => k === 'tpF' || k === 'tpR' ? (save.opt.kmh ? (v * .0689476).toFixed(2) + ' bar' : v + ' psi') : k === 'camber' ? v + '\u00b0' : k === 'aeF' || k === 'aeR' ? v + '%' : k === 'toe' ? (v * .1).toFixed(1) + '\u00b0' : k === 'ride' ? (v ? (v > 0 ? '-' : '+') + Math.abs(v) + ' cm' : 'Standard') : k === 'split' ? Math.round(clamp(.64 + v * .03, .34, .94) * 100) + '%' : v > 0 ? '+' + v : String(v);
  let ref = null; const refKey = () => look + tab;
  function table(b) { // measured by driving the car in the same simulation the game uses
    const p = Physics.perf(CARS[look], b), K = save.opt.kmh, q = (v, d = 2) => v == null ? null : +v.toFixed(d), [u, un] = unit();
    return { r: p.r, rows: [['Top speed', q(p.top * u, 0), un, 1], [K ? '0-100 km/h' : '0-60 mph', q(K ? p.t100k : p.t60), 's', -1], [K ? '0-200 km/h' : '0-100 mph', q(K ? p.t200k : p.t100), 's', -1], [K ? '400 m' : 'Quarter mile', q(p.qt), 's', -1], [K ? '400 m speed' : 'Quarter mile speed', q(p.qv * u, 0), un, 1], [K ? '100-0 km/h' : '60-0 mph', q(K ? p.b100k : p.b60 * 3.28084, 0), K ? 'm' : 'ft', -1], [K ? 'Cornering, 95 km/h' : 'Cornering, 60 mph', q(p.g60), 'g', 1], [K ? 'Cornering, 190 km/h' : 'Cornering, 120 mph', q(p.g120), 'g', 1], ['Off-road grip', q(p.off), '', 1], ['Wet grip', q(p.wet), '', 1], ['Power', q(K ? p.kw : p.hp, 0), K ? 'kW' : 'hp', 1], ['Weight', q(K ? p.kg : p.kg * 2.20462, 0), K ? 'kg' : 'lb', -1]] };
  }
  function stats(b) { // changes since you opened this tab show in green or red
    const t = table(b); if (!ref || ref.k !== refKey() || ref.kmh !== save.opt.kmh) ref = { k: refKey(), kmh: save.opt.kmh, t }; const o = ref.t, dr = t.r - o.r, up = d => `<em class="${d > 0 ? 'up' : 'dn'}">`;
    const dl = i => { const [n, v, un, good] = t.rows[i], w = o.rows[i][1], d = v == null || w == null ? 0 : +(v - w).toFixed(2); return [n, v == null ? 'Not reached' : fmt2(v) + (un ? ' ' + un : ''), d ? up(d * good) + (d > 0 ? '+' : '') + d + '</em>' : '<em></em>']; }, key = i => { const [n, v, e] = dl(i); return `<div><span>${n.replace('Top speed', 'Top')}</span><b>${v === 'Not reached' ? 'None' : v}</b>${e}</div>`; };
    return `<div id="stats"><div class="keys"><h2 class="rank"><i class="c${cls(t.r)}">${cls(t.r)}</i><span>${t.r}${dr ? up(dr) + (dr > 0 ? '+' : '') + dr + '</em>' : ''}</span></h2>${key(0)}${key(1)}${key(2)}</div>${save.opt.stats ? t.rows.slice(3).map((_, i) => { const [n, v, e] = dl(i + 3); return `<div class="stat"><span>${n}</span>${e}<b>${v}</b></div>`; }).join('') : ''}<button class="more" data-a="more" aria-expanded="${!!save.opt.stats}">${save.opt.stats ? 'Hide full stats' : 'Full stats'}</button></div>`;
  }
  const fmt2 = v => Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2);
  function ui(keep) {
    const b = buildOf(look), c = CARS[look], own = save.owned.includes(look), y = $('pane').scrollTop;
    if (tab === 'Planes') { const p = PL[wing], o = save.planes.owned.includes(wing), d = $('drive'); $('tabs').innerHTML = Object.keys(TABS).map(t => `<button role="tab" data-a="tab" data-v="${t}" aria-selected="${t === tab}">${t}</button>`).join(''); $('pane').innerHTML = TABS.Planes(); $('pane').scrollTop = keep ? y : 0; set('cname', p.name); set('ckind', p.kind); set('crv', fmt(save.cr)); d.textContent = o ? 'Fly' : save.cr >= p.price ? `Buy for ${fmt(p.price)}` : `Need ${fmt(p.price - save.cr)} more credits`; d.disabled = !o && save.cr < p.price; return; }
    $('tabs').innerHTML = Object.keys(TABS).map(t => `<button role="tab" data-a="tab" data-v="${t}" aria-selected="${t === tab}">${t}</button>`).join(''); $('pane').innerHTML = TABS[tab](b); $('pane').scrollTop = keep ? y : 0; set('cname', c.name); set('ckind', c.kind); set('crv', fmt(save.cr));
    const d = $('drive'); d.textContent = own ? 'Drive' : save.cr >= c.price ? `Buy for ${fmt(c.price)}` : `Need ${fmt(c.price - save.cr)} more credits`; d.disabled = !own && save.cr < c.price; if ($('num')) { $('num').value = b.num; $('plate').value = b.plate; }
  }
  function showCraft(c) { if (craft === c && !!me.plane === (c === 'plane')) return; craft = c; if (c === 'plane') wing = save.planes.sel; refresh(); putAt(24, 0); if (me.plane) car.y += me.gear; }
  const mode1 = (a, v, n, t) => `<button class="mode" data-a="${a}" ${v ? `data-v="${v}"` : ''}><b>${n}</b><span>${t}</span></button>`;
  function modes() {
    const B = save.best, st = ZONES.map((_, i) => B['z' + i] || 0).concat([0, 1, 2, 3].map(i => B['t' + i] || 0), W.ramps.map((_, i) => B['j' + i] || 0)).reduce((a, c) => a + c, 0), won = o => Object.values(o).filter(c => (c.id === 'island' ? B.pos : B[bestKey(c) + 'P']) === 1 || B[bestKey(c) + 'P'] === 1).length, n1 = Object.keys(W.course).length, n2 = Object.keys(W.air).length;
    const drive = mode1('list', 'race', 'Road races', `${n1} courses against five rivals. ${won(W.course)} of ${n1} won.`) + mode1('go', 'free', 'Free roam', `Explore the island, the pass and the atoll. ${st} of ${(W.ramps.length + 7) * 3} stars.`) + mode1('go', 'strip', 'Top speed run', `Two miles flat out over the sea, then the biggest jump in the game.${B.top ? ` Best ${Math.round(B.top * unit()[0])} ${unit()[1]}.` : ''}`) + mode1('go', 'trial', 'Drift trial', `75 seconds, biggest score wins.${B.trial ? ` Best ${fmt(B.trial)}.` : ''}`) + mode1('go', 'stunt', 'Stunt show', `90 seconds of ramps, flips and spins at the skidpad.${B.stunt ? ` Best ${fmt(B.stunt)}.` : ''}`), fly = mode1('list', 'air', 'Plane races', `${n2} ring courses against five pilots. ${won(W.air)} of ${n2} won.`) + mode1('go', 'sky', 'Free flight', 'Take off from the causeway and go anywhere. You can land, too.');
    sheet(`<h2>Pick an event</h2>${mode1('friends', '', 'Play with friends', 'Race cars or planes, drift or explore together, up to 6 players.')}${tab === 'Planes' ? `<h3 class="sec">Fly</h3>${fly}<h3 class="sec">Drive</h3>${drive}` : `<h3 class="sec">Drive</h3>${drive}<h3 class="sec">Fly</h3>${fly}`}<div class="acts"><button data-a="close">Back</button></div>`);
  }
  // Small drawing of a course for the list
  const mapPath = c => { let a = 1e9, b = 1e9, x = -1e9, y = -1e9; for (let i = 0; i < c.n; i += 4) { a = Math.min(a, c.x[i]); x = Math.max(x, c.x[i]); b = Math.min(b, c.z[i]); y = Math.max(y, c.z[i]); } const k = 52 / Math.max(x - a, y - b, 1), ox = 32 - (a + x) / 2 * k, oy = 32 - (b + y) / 2 * k; let d = ''; for (let i = 0; i < c.n; i += Math.max(2, c.n >> 6)) d += (d ? 'L' : 'M') + (64 - (c.x[i] * k + ox)).toFixed(1) + ' ' + (64 - (c.z[i] * k + oy)).toFixed(1); return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${d}${c.closed ? 'Z' : ''}"/></svg>`; };
  function courseList(kind) { const B = save.best, u = d => save.opt.kmh ? (d / 1000).toFixed(1) + ' km' : (d / 1609.34).toFixed(1) + ' mi'; sheet(`<h2>${kind === 'air' ? 'Plane races' : 'Road races'}</h2>${Object.values(kind === 'air' ? W.air : W.course).map(c => { const k = bestKey(c), pos = B[k + 'P'] || (c.id === 'island' && B.pos); return `<button class="mode crs" data-a="course" data-k="${kind}" data-v="${c.id}">${mapPath(c)}<div><b>${c.name}</b><span>${c.line}</span><span>${lapsOf(c)}, ${u(c.total)}${B[k] ? `. Best ${time(B[k])}${pos ? ', P' + pos : ''}` : ''}</span></div></button>`; }).join('')}<div class="acts"><button data-a="modes">Back</button></div>`); }
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const { a, k, v } = t.dataset, b = buildOf(look);
    if (t.id === 'drive' && tab === 'Planes') { if (save.planes.owned.includes(wing)) modes(); else if (save.cr >= PL[wing].price) { save.cr -= PL[wing].price; save.planes.owned.push(wing); save.planes.sel = wing; store(); ui(true); } return; }
    if (t.id === 'drive') { if (save.owned.includes(look)) modes(); else if (save.cr >= CARS[look].price) { save.cr -= CARS[look].price; save.owned.push(look); save.car = look; store(); ui(true); } return; }
    if (t.id === 'bPause') return pause(); if (t.id === 'bCam') { camMode = (camMode + 1) % 3; snapCam = true; return; }
    if (a === 'tab') { tab = v; if (v === 'Planes') showCraft('plane'); else if (v !== 'World' && v !== 'Settings') showCraft('car'); ui(); t.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }
    if (a === 'plane') { wing = v; if (save.planes.owned.includes(v)) save.planes.sel = v; refresh(); putAt(24, 0); car.y += me.gear; store(); ui(true); }
    if (a === 'pset') { pbOf(wing)[k] = v; refresh(); store(); ui(true); }
    if (a === 'pup') { const q = pbOf(wing), i = +v, mx = q['max_' + k] || 0; if (i > mx) { if (save.cr < COST[i]) { t.textContent = 'Not enough credits'; return; } save.cr -= COST[i]; q['max_' + k] = i; } q[k] = i; refresh(); store(); ui(true); }
    if (a === 'list') courseList(v); if (a === 'course') start(k, v);
    if (a === 'car') { look = v; if (save.owned.includes(v)) save.car = v; refresh(); store(); ui(true); }
    if (a === 'set' && k === 'skin' && v !== b.skin) { const q = Cars.stockBuild(look), G = { paint: '#38b6d8', paint2: '#f4f3ee', paint3: '#101214', finish: 'gloss', rim: '#f4f3ee' }, [o, n] = v === 'bubble' ? [q, G] : [G, q]; for (const c in G) if (b[c] === o[c]) b[c] = n[c]; } // colors you never changed follow the skin
    if (a === 'set') { b[k] = ['kit', 'width', 'rimsize'].includes(k) ? +v : v; refresh(); store(); ui(true); }
    if (a === 'up') { const i = +v, mx = b['max_' + k] || 0; if (i > mx) { if (!save.owned.includes(look)) { t.textContent = 'Buy car first'; return; } if (save.cr < COST[i]) { t.textContent = 'Not enough credits'; return; } save.cr -= COST[i]; b['max_' + k] = i; } b[k] = i; refresh(); store(); ui(true); }
    if (a === 'more') { save.opt.stats = !save.opt.stats; store(); $('stats').outerHTML = stats(b); return; }
    if (a === 'swap') { if (!save.owned.includes(look)) { t.textContent = 'Buy car first'; return; } const c = SWAP[k].find(o => o[0] === v)[2], stock = k === 'drv' && v === CARS[look].drive; if (c && !stock && !b['own_' + v]) { if (save.cr < c) { t.textContent = 'Not enough credits'; return; } save.cr -= c; b['own_' + v] = 1; } b[k] = stock ? '' : v; refresh(); store(); ui(true); }
    if (a === 'pre') { Object.assign(b, Object.fromEntries(SL.flatMap(g => g[1]).map(e => [e[0], Physics.TUNE[e[0]] ?? 0])), PRE[v][1]); refresh(); store(); ui(true); }
    if (a === 'opt') { const val = v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v; if (k === 'time' || k === 'rain') { save[k] = val; lookOf = save.time + save.rain; W.setLook(scene, renderer, save.time, save.rain); lamps(); } else save.opt[k] = val; if (k === 'gfx') setGfx(val); if (k === 'fps') $('fps').hidden = !val; if (k === 'res') { Gfx.scale = 1; dpr = baseDpr(); resize(); } store(); setTouch(touch); if (mode === 'drive') setSheet(true); else ui(true); }
    if (a === 'optreset') { const f = fresh().opt; for (const q of ['inv', 'roll', 'sensP', 'sensC', 'lefty', 'rswap', 'auto', 'diff', 'assist', 'line', 'traffic', 'fov', 'shake', 'sound', 'kmh']) save.opt[q] = f[q]; store(); setTouch(touch); if (mode === 'drive') setSheet(true); else ui(true); }
    if (a === 'settings') setSheet(); if (a === 'setback') { store(); pause(); }
    if (netClick(a, v, t)) return;
    if (a === 'go') start(v); if (a === 'close') $('sheet').hidden = true; if (a === 'resume') resume(); if (a === 'garage') garage(); if (a === 'again') start(kindNow, lastCourse); if (a === 'reset') { reset(); resume(); }
  });
  $('pane').addEventListener('input', e => { const t = e.target, b = buildOf(look); if (t.type === 'range' && t.dataset.k) { const k = t.dataset.k; b[k] = k === 'ride' ? -t.value : +t.value; if (k === 'ride') me.body.position.y = -b.ride * .01; else if (k === 'camber') { clearTimeout(ui.t); ui.t = setTimeout(refresh, 80); } hand = Physics.handling(CARS[look], b); set('v-' + k, show(k, b[k])); clearTimeout(ui.s); ui.s = setTimeout(() => { if ($('stats')) $('stats').outerHTML = stats(b); store(); }, 60); } if (t.type === 'color' && t.dataset.p) { pbOf(wing)[t.dataset.p] = t.value; clearTimeout(ui.t); ui.t = setTimeout(() => { refresh(); store(); }, 60); } else if (t.type === 'color') { b[t.dataset.k] = t.value; clearTimeout(ui.t); ui.t = setTimeout(() => { refresh(); store(); }, 60); } if (t.id === 'num' || t.id === 'plate') { b[t.id] = t.value.toUpperCase().replace(/[^A-Z0-9 -]/g, ''); clearTimeout(ui.t); ui.t = setTimeout(() => { refresh(); store(); }, 200); } });
  canvas.addEventListener('pointerdown', e => { if (mode === 'garage') { orbit.drag = [e.clientX, e.clientY, orbit.a, orbit.h]; try { canvas.setPointerCapture(e.pointerId); } catch (x) { } } });
  canvas.addEventListener('pointermove', e => { const d = orbit.drag; if (d) { orbit.a = d[2] - (e.clientX - d[0]) * .009; orbit.h = clamp(d[3] + (e.clientY - d[1]) * .005, .03, 1.1); } });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => orbit.drag = null);

  // Out of graphics memory: come back in Low rather than a black screen
  canvas.addEventListener('webglcontextlost', e => { if (!hi) return; e.preventDefault(); save.opt.gfx = 'low'; store(); $('load').hidden = false; $('loadMsg').textContent = 'High graphics is too much for this device. Restarting in Low'; setTimeout(() => location.reload(), 1200); });

  // ---- main loop ----
  let last = 0, acc = 0, slow = 0, tier = 0;
  function advance(dt) {
    lastDt = dt; netTick(dt);     clock += dt;
    if (mode === 'drive' && !paused) {
      const rw = readInput(dt) && (kindNow === 'free' || kindNow === 'strip');
      if (fl) { acc = Math.min(acc + dt, .1); while (acc >= 1 / 120) { flyTick(1 / 120); acc -= 1 / 120; } if (!online) moveRivals(dt); events(dt); hud(dt); }
      else if (rw && hist.length) { rewind(dt); wasRew = true; chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }; zone = null; }
      else {
        if (wasRew) { wasRew = false; const h = hist[hist.length - 1]; if (h) { Object.assign(car, h); jump = h.jump && { ...h.jump }; stripF = h.sf; stripOn = h.so; } }
        acc = Math.min(acc + dt, .1); while (acc >= 1 / 120) { tick(1 / 120); acc -= 1 / 120; }
        histT += dt; if (histT > .05) { histT = 0; hist.push({ x: car.x, y: car.y, z: car.z, vx: car.vx, vz: car.vz, yaw: car.yaw, r: car.r, gear: car.gear, gy: car.gy, air: car.air, vy: car.vy, vyG: car.vyG, jump: car.stunt && jump ? { ...jump } : null, sf: stripF, so: stripOn, dir: 0, latch: 0, steer: car.steer, spin: 0, auto: 0, bite: 0, stunt: car.stunt, fr: car.fr, fp: car.fp, wr: car.wr, wp: car.wp, tr: car.tr }); if (hist.length > 240) hist.shift(); }
        if (!online) moveRivals(dt); moveProps(dt); wheelsFx(dt); events(dt);
      }
      if (!fl) { me.body.rotation.z += (clamp(car.ay * .0065 * hand.roll, -.12, .12) - me.body.rotation.z) * damp(9, dt); me.body.rotation.x += (clamp(-car.ax * .005 * hand.roll, -.07, .09) - me.body.rotation.x) * damp(9, dt);
      if (!onRoad && !car.air) { const q = Math.hypot(car.x, car.z) * .7 + clock * car.speed * .25, k = clamp(car.speed / 22, 0, 1); me.body.rotation.z += Noise.wobble(q) * k * .016; me.body.rotation.x += Noise.wobble(q * 1.3 + 40) * k * .012; shake = Math.max(shake, k * .16); }
      lamps(inp.brake > .1 || inp.hand); hud(dt); raceLine(); }
    }
    if (me && me.plane) posePlane(dt); else if (me) { pose(me, car.x, car.y, car.z, car.yaw, vis.pitch, vis.roll, mode === 'garage' ? -.32 : car.steer, vis.spin, vis.spinR); tumble(); me.g.visible = !(mode === 'drive' && camMode === 2 && !(car.air && car.stunt)); }
    if (W.night) { const s = Math.sin(car.yaw), k = Math.cos(car.yaw); spot.position.set(car.x + s * 2, car.y + .9, car.z + k * 2); spot.target.position.set(car.x + s * 22, car.y - .4 - Math.sin(vis.pitch) * 20, car.z + k * 22); }
    flairTick(dt); fl ? flyCam(dt) : camera(dt); W.follow(car.x, fl && car.y - (fl.gy || 0) < 90 ? Math.max(fl.gy || 0, car.y - 40) : car.y, car.z, dt); fx(dt); sound(); smoke.material.uniforms.h.value = Gfx.height();
  }
  // Frame-rate governor: aims for 60. Resolution moves first in small steps, then extras go, then Low
  function govern(ms) {
    if (ms > 250) return; gov.ms += (ms - gov.ms) * .06; if (++gov.n < 40) return; gov.n = 0; if (gov.hold > 0) gov.hold--; const S = Gfx.scale;
    if (gov.ms > 20.5) { gov.good = 0; gov.hold = 24; if (!hi) { if (dpr > .55) { dpr *= .86; resize(); } } else if (S > .64) Gfx.setScale(S * .87); else if (!Gfx.lean) { Gfx.lean = true; W.nature.show(true, .2); } else if (gov.ms > 34 && !save.opt.gfx) { setGfx('low'); if (mode === 'drive') say('Switched to Low graphics', 2); else ui(true); } }
    else if (gov.ms < 17.6 && hi && S < 1 && gov.hold <= 0 && ++gov.good > 6) { gov.good = 0; Gfx.setScale(Math.min(1, S / .87)); }
  }
  function frame(t) {
    requestAnimationFrame(frame); const real = (t - last) / 1000; last = t; if (paused && mode === 'drive') { sound(); return; } advance(clamp(real, .001, .05)); draw();
    if (mode !== 'load') govern(real * 1000); if (save.opt.fps && (gov.f = (gov.f || 0) + 1) % 15 === 0) set('fps', Math.round(1000 / gov.ms) + ' fps, ' + Math.round(Gfx.scale * 100) + '%');
  }
  async function boot() {
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping;
    } catch (e) { $('loadMsg').textContent = 'This game needs 3D graphics (WebGL), which this browser has turned off.'; return; }
    try { await Promise.race([document.fonts.load('italic 800 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
    await new Promise(r => setTimeout(r, 40));
    W.build(scene); effects(); flair(); scene.add(line); const A = W.arch; A(scene, 0, 'SIDEWINDER COAST', '#ff4b2e', '#240700'); for (const z of ZONES) A(scene, z.a, 'DRIFT ZONE', '#0e3038'); for (const t of TRAPS) A(scene, t.i, 'SPEED TRAP', '#f2c21a', '#0e2a30');
    $('loadMsg').textContent = 'Rolling out the cars'; await new Promise(r => setTimeout(r, 20));
    makeRivals(); Gfx.init(renderer, scene, cam); W.onLook = () => { W.showAll(); lodN = 13; scene.updateMatrixWorld(true); Gfx.bakeSun(W.sunDir, [smoke, skid, rain, trail, sparkM, W.neon, ...rivals.map(r => r.o.g), ...(me ? [me.g] : [])]); }; setGfx(save.opt.gfx || (weak() ? 'low' : 'high'), true); addEventListener('resize', resize); garage(); snapCam = true; $('load').hidden = true; $('fps').hidden = !save.opt.fps; { const h = /^#room-([A-Za-z0-9]{4,8})$/.exec(location.hash); if (h) { friends(); if (save.opt.name) netGo(() => Net.join(h[1])); else { $('code').value = h[1].toUpperCase(); set('netmsg', 'Add your name, then press Join'); } } }
    if (window.__still) window.__game = { net: () => ({ on: Net.on, host: Net.host, code: Net.code, peers: Net.peers.size, online, mates: mates.map(m => [m.o.g.visible, +m.x.toFixed(1), +m.z.toFixed(1), m.tag.textContent, m.gear]), st: online ? standings() : null, off: Net.clock, ping: Net.ping }), put: (x, z) => { car.x = x; car.z = z; }, set prog(v) { prog = v; }, putStrip, advance, start, garage, render: draw, setGfx, renderer, get car() { return car; }, inp, keys, tch, get me() { return me; }, get fl() { return fl; }, get flyers() { return flyers; }, get crs() { return crs; }, get gate() { return gateI; }, putCourse, get scene() { return scene; }, get cam() { return cam; }, info: () => renderer.info.render, state: () => ({ mode, prog, race, trial, chain, zone, rivals: rivals.map(r => [r.prog | 0, r.v | 0]), cr: save.cr }), putAt, orbit, setCam: v => { camMode = v; snapCam = true; } };
    if (!window.__still) requestAnimationFrame(t => { last = t; frame(t); });
  }
  const h = window.claude?.hot; if (h?.ready) h.ready(d => { adopt(d?.save); boot(); }); else { adopt(h?.data?.save); boot(); }
}
