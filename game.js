// Game: input, driving loop, rivals, scoring, garage UI, effects and sound.
{
  const T = THREE, $ = id => document.getElementById(id), { clamp } = Physics, { CARS, PARTS } = Cars, W = World;
  const TAU = Math.PI * 2, wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; }, damp = (k, dt) => 1 - Math.exp(-k * dt);

  // ---- save ----
  const KEY = 'sidewinder-coast-1';
  const fresh = () => ({ cr: 6000, car: 'kestrel', owned: ['kestrel'], builds: {}, time: 'golden', rain: false, best: {}, opt: { kmh: false, assist: 1, auto: false, sound: true, traffic: true, diff: 1, gfx: '', grade: 'natural', blur: true, res: 'high', v: 0 } });
  let save = fresh();
  const adopt = d => { if (!d || !Array.isArray(d.owned)) return; const f = fresh(); save = { ...f, ...d, opt: { ...f.opt, ...d.opt }, best: { ...d.best }, builds: { ...d.builds } }; save.owned = save.owned.filter(k => CARS[k]); if (!save.owned.includes('kestrel')) save.owned.push('kestrel'); if (!save.owned.includes(save.car)) save.car = 'kestrel'; };
  try { adopt(JSON.parse(localStorage.getItem(KEY))); } catch (e) { }
  if (!save.opt.v) { save.opt.v = 2; save.opt.grade = 'natural'; } // realistic color is the new default
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };
  window.claude?.hot?.snapshot(() => ({ save }));
  const buildOf = id => save.builds[id] = { ...Cars.stockBuild(id), ...save.builds[id] };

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
    renderer.shadowMap.enabled = hi; W.shadows(hi); W.shadowQuality(ultra ? 4096 : coarse ? 1536 : 2048, ultra ? 2 : 1); Noise.U.uD.value = hi ? 1 : 0; cam.far = hi ? 5200 : 1100; swap(scene); W.townHi.visible = hi; W.townLo.visible = !hi; W.nature.show(hi, ultra ? 1 : coarse ? .26 : .34); W.setLook(scene, renderer, save.time, save.rain); resize(); if (!first) { refresh(); remakeRemotes(); }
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
  function refresh() { const b = buildOf(look), old = me; me = Cars.build(look, b, hi ? false : 1); me.g.userData.car = 1; trailP = []; beams(); scene.add(me.g); if (old) { scene.remove(old.g); old.dispose(); } hand = Physics.handling(CARS[look], b); lamps(); }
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
    const on = hi && mode === 'drive', f = me.fit; trail.visible = on && flashy(); sparkM.visible = on; if (!on || !f) return;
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
  function sound() { if (!au) return; const t = au.c.currentTime, on = save.opt.sound && !paused && mode !== 'garage' && !document.hidden, S = (p, v, k = .05) => p.setTargetAtTime(v, t, k); S(au.out.gain, on ? .55 : 0); const v8 = ({ bulwark: .72, mule: .72, ridgeback: .66, cinder: .82, aether: 1.22, vanta: 1.1 })[look] || 1, f = (38 + car.rpm * 215) * v8; for (const [o, m] of au.os) S(o.frequency, f * m, .03); S(au.lp.frequency, 1100 + car.rpm * 1900 + inp.gas * 1500); S(au.eg.gain, .16 + inp.gas * .16); const sl = car.air || !onRoad ? 0 : clamp((Math.abs(car.beta) - .12) * 2.2, 0, 1) * clamp(car.speed / 12, 0, 1); S(au.sq[1].gain, Math.max(sl, inp.hand && car.speed > 5 ? .6 : 0) * (W.rain ? .1 : .24)); S(au.sq[0].frequency, 850 + car.speed * 12); S(au.wind[1].gain, clamp(car.speed / 80, 0, 1) * .22 + (onRoad ? 0 : Math.min(.25, car.speed * .02))); }
  function blip() { if (!au || !save.opt.sound || mode === 'drive' && !paused) return; const c = au.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(720, t); o.frequency.exponentialRampToValueAtTime(480, t + .07); g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + .1); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .12); }
  function thump(v) { if (au && save.opt.sound) { const g = au.hit[1].gain, t = au.c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(clamp(v, 0, 1) * 1.6, t); g.exponentialRampToValueAtTime(.001, t + .35); } }

  // ---- input ----
  addEventListener('keydown', e => { if (/^(text|color)$/.test(e.target.type)) return; const k = e.key.toLowerCase(); if (!e.repeat) { if (k === 'c') camMode = (camMode + 1) % 3, snapCam = true; if (k === 'escape' || k === 'p') (mode === 'drive') && !race?.done && (paused || online && !$('sheet').hidden ? resume() : pause()); if (k === 't' && mode === 'drive') reset(); } keys[k] = 1; if (mode === 'drive' && !paused && /^(arrow|\s)/.test(k)) e.preventDefault(); if (/^(arrow|[wasd ])/.test(k) && touch && !coarse) setTouch(false); });
  addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'drive' && !paused && !race?.done && !online) pause(); sound(); });
  function setTouch(v) { touch = v; $('hud').classList.toggle('touch', v); }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touch) setTouch(true); audio(); }, true);
  for (const t of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(t, audio, true); // phones only allow sound from a finished tap
  addEventListener('click', e => { if (e.target.closest?.('button')) setTimeout(blip, 30); }, true);
  addEventListener('contextmenu', e => e.preventDefault());
  function holdBtn(id, k) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { } tch[k] = 1; el.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { tch[k] = 0; el.classList.remove('on'); }); }
  holdBtn('gas', 'gas'); holdBtn('brake', 'brake'); holdBtn('hand', 'hand'); holdBtn('bRew', 'rew');
  { const el = $('steer'), kn = $('knob'); let id = null; const mv = e => { if (e.pointerId !== id) return; const r = el.getBoundingClientRect(), m = r.width / 2 - 30, d = clamp((e.clientX - r.left - r.width / 2) / m, -1, 1); tch.steer = -Math.sign(d) * Math.pow(Math.abs(d), 1.25); kn.style.transform = `translateX(${d * m}px)`; }; el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { } mv(e); }); el.addEventListener('pointermove', mv); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => { if (e.pointerId === id) { id = null; tch.steer = 0; kn.style.transform = ''; } }); }
  let padPrev = {};
  function readInput(dt) {
    let st = (keys.a || keys.arrowleft ? 1 : 0) - (keys.d || keys.arrowright ? 1 : 0), gas = keys.w || keys.arrowup ? 1 : 0, br = keys.s || keys.arrowdown ? 1 : 0, hb = keys[' '] ? 1 : 0, rw = keys.r ? 1 : 0, direct = false;
    if (tch.steer) { st = tch.steer; direct = true; } gas = Math.max(gas, tch.gas); br = Math.max(br, tch.brake); hb = hb || tch.hand; rw = rw || tch.rew;
    const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
    if (p) { const x = p.axes[0] || 0, b = i => p.buttons[i]?.value || 0; if (Math.abs(x) > .12) { st = -Math.sign(x) * Math.pow((Math.abs(x) - .12) / .88, 1.4); direct = true; } gas = Math.max(gas, b(7)); br = Math.max(br, b(6)); hb = hb || b(0) > .5; rw = rw || b(3) > .5; const now = { c: b(5) > .5, s: b(9) > .5 }; if (now.c && !padPrev.c) { camMode = (camMode + 1) % 3; snapCam = true; } if (now.s && !padPrev.s && mode === 'drive' && !race?.done) paused ? resume() : pause(); padPrev = now; }
    if (save.opt.auto && !br) gas = 1;
    const sr = dt * (car.spin && Math.abs(st) < .12 ? 22 : direct ? 9 : 4.6); inp.steer += clamp(st - inp.steer, -sr, sr); inp.gas = gas; inp.brake = br; inp.hand = hb ? 1 : 0; return rw;
  }

  // ---- rivals and traffic ----
  const NAMES = ['Okafor', 'Lindqvist', 'Marrero', 'Tanaka', 'Dubois'];
  function makeRivals() {
    const ids = ['hayate', 'bulwark', 'nordfell', 'cinder', 'vanta'], liv = ['race', 'stripes', 'fade', 'split', 'side'], cols = ['#38b6d8', '#f2c21a', '#f4f3ee', '#7ed957', '#6a2fb5'];
    rivals = ids.map((id, i) => { const o = Cars.build(id, { ...Cars.stockBuild(id), paint: cols[i], paint2: i === 2 ? '#c4122f' : '#101214', livery: liv[i], num: String(11 + i * 17), wheel: ['ten', 'steel', 'mesh', 'five', 'tri'][i], spoiler: ['wing', 'duck', 'duck', 'none', 'wing'][i], kit: i % 3 }, true); o.g.userData.car = 1; scene.add(o.g); return { o, s: 0, lat: 0, v: 0, dir: 1, name: NAMES[i], sk: 1 - i * .018, spin: 0, yawO: 0, prog: 0, bump: 0 }; });
  }
  function placeRivals(kind) { const m = W.main; rivals.forEach((r, i) => { r.o.g.visible = kind !== 'none'; r.v = 0; r.bump = 0; r.done = 0; if (kind === 'race') { r.dir = 1; r.prog = -52 + i * 9; r.s = m.len + r.prog; r.lat = i % 2 ? 3 : -3; } else { r.dir = i % 2 ? -1 : 1; r.s = (lastS + 300 + i * m.len / 5.3) % m.len; r.lat = r.dir * -3.4; r.v = 12; } }); }
  function moveRivals(dt) {
    const m = W.main, dif = [.8, .92, 1.03][save.opt.diff];
    for (const r of rivals) {
      if (!r.o.g.visible) continue; const i = m.at(Math.floor(r.s / m.step)), nx = m.at(i + r.dir * 2); let want, acc;
      if (race) { const gap = r.prog - prog, band = clamp(1 - gap / 900, .9, 1.08); want = race.t < 0 ? 0 : r.done ? 16 : Math.min(m.v[nx] * dif * r.sk * band, hand.vtop * .93 * dif * band); acc = Math.min(7.5, hand.P / hand.m / Math.max(r.v, 8) * .92) * (.85 + .15 * dif); r.latT = clamp(m.k[m.at(i + 10)] * 260, -3.6, 3.6) + (rivals.indexOf(r) - 2) * .8; for (const q of rivals) if (q !== r && q.prog > r.prog && q.prog - r.prog < 12 && Math.abs(q.lat - r.lat) < 2.3) r.latT += r.lat > q.lat ? 2.4 : -2.4; r.latT = clamp(r.latT, -5.2, 5.2); }
      else { want = Math.min(m.v[nx] * .6, 19); acc = 3; r.latT = -3.4 * r.dir; }
      r.v += clamp(want - r.v, -11 * dt, acc * dt); r.lat += clamp((r.latT - r.lat) * 1.2, -3.2, 3.2) * dt * Math.min(1, r.v / 10); r.bump *= 1 - 3 * dt;
      const ds = r.v * dt * r.dir; r.prog += ds; r.s = (r.s + ds + m.len) % m.len; if (race && !r.done && r.prog >= m.len) r.done = race.t;
      const f = r.s / m.step, a = Math.floor(f) % m.n, b = m.at(a + 1), t = f - Math.floor(f), L = W.lerp, tx = L(m.tx[a], m.tx[b], t), tz = L(m.tz[a], m.tz[b], t), lt = r.lat + r.bump; r.x = L(m.x[a], m.x[b], t) + tz * lt; r.z = L(m.z[a], m.z[b], t) - tx * lt; r.y = L(m.y[a], m.y[b], t) + .01;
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
    if (p && p.r === W.main && !car.air) { const a = p.lat > 0 ? 0 : 1, sg = a ? -1 : 1, lim = W.HW + 1.05, l = Math.abs(p.lat); if (l > lim && l < W.HW + 5 && W.main.rail[a][p.i]) { const m = W.main, nx = -m.tz[p.i] * sg, nz = m.tx[p.i] * sg; if (bounce(nx, nz, l - lim, 1.2) > 1) { const dirS = Math.sign(car.vx * m.tx[p.i] + car.vz * m.tz[p.i]) || 1, d = wrap(Math.atan2(m.tx[p.i] * dirS, m.tz[p.i] * dirS) - car.yaw); if (Math.abs(d) < 1.2) car.r += d * .9; car.vx *= .985; car.vz *= .985; } } }
    for (const q of W.props) { if (q.live || high) continue; const dx = q.x - car.x, dz = q.z - car.z; if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue; const f = dx * s + dz * k, l = dx * k - dz * s; if (Math.abs(f) < 2.4 && Math.abs(l) < 1.15 && car.speed > 2) { q.live = true; q.t = 0; const v = car.speed; q.vx = car.vx * 1.15 + (Math.random() - .5) * v * .5; q.vz = car.vz * 1.15 + (Math.random() - .5) * v * .5; q.vy = 2 + v * .22; if (q.k) { car.vx *= .96; car.vz *= .96; } thump(.12); if (v > 6) skill('Smash', 40); } }
  }
  function moveProps(dt) { for (const q of W.props) { if (!q.live) continue; q.t += dt; q.vy -= 12 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const g = W.ground(q.x, q.z).y; if (q.y < g) { q.y = g; q.vy = Math.abs(q.vy) > 1.5 ? -q.vy * .4 : 0; q.vx *= .7; q.vz *= .7; if (!q.vy) q.rx = 1.45; } else { q.rx += q.vx * dt * .8; q.ry += dt * 4; } if (q.t > 14) { q.live = false; q.x = q.x0; q.z = q.z0; q.y = W.ground(q.x, q.z).y; q.rx = 0; } W.setProp(q); } }

  // ---- driving tick ----
  const ENV = { grip: 1, drag: 0, assist: 1 };
  function tick(dt) {
    const g = W.ground(car.x, car.z); onRoad = g.road; ENV.grip = (onRoad ? 1 : .66) * (W.rain ? .8 : 1); ENV.drag = onRoad ? 0 : Math.min(3.2, .7 + car.speed * .07); ENV.assist = save.opt.assist ? .95 : .25;
    const hold = race && race.t < 0 || online && online.t < 0, I = hold ? { steer: inp.steer, gas: 0, brake: 0, hand: 0 } : race?.done || trial?.done ? { steer: inp.steer, gas: 0, brake: .5, hand: 0 } : inp;
    if (race?.done || trial?.done) { if (car.vf < 1) I.brake = 0; }
    Physics.step(car, I, hand, dt, ENV); if (hold) { car.rpm = .2 + inp.gas * .6 + Math.random() * .03 * inp.gas; }
    if (g.ramp && !car.air) { const q = g.ramp, v = car.vx * q.r.s + car.vz * q.r.k; if (v > 5) jump = { r: q.r, vy: v * q.slope + (car.vyR || 0), t: .22 }; } else if (!car.air) { if (jump && !jump.x) jump.t -= dt; car.vyR = clamp(car.vyG || 0, -6, 6); }
    const gp = groundPose(), slope = (gp.y - (car.gy ?? gp.y)) / dt; car.gy = gp.y;
    if (car.air) { car.vy -= 13 * dt; car.y += car.vy * dt; if (car.y < gp.y - 2.5 && stripOn) { say('Too short'); splash(); return; } if (car.y <= gp.y && !(car.stunt && car.vy > 0)) { const st = car.stunt, v = car.vy - slope; car.air = false; car.y = gp.y; if (st) { landed(); jump = null; } if (v < -5) { sparks(car.x, car.y + .1, car.z, Math.min(40, -v * 3 | 0)); thump(-v / 25); shake = Math.min(.7, -v / 30); } car.vy = 0; } }
    else { const fall = car.vyG - 13 * dt; if (car.speed > 14 && car.y + fall * dt > gp.y + .035) { car.air = true; car.vy = clamp(car.vyG, -6, 7); if (jump && jump.t > 0) { Object.assign(car, { stunt: true, vy: clamp(jump.vy, 2.5, jump.r.mega ? 45 : 15), fr: 0, fp: 0, wr: 0, wp: 0, tr: 0, dir: 0, spin: 0, auto: 0, bite: 0, latch: 0 }); jump.x = car.x; jump.z = car.z; set('msg', ''); msgT = 0; } } else car.y = gp.y; }
    car.vyG = (car.vyG || 0) + (clamp(slope, -12, 12) - (car.vyG || 0)) * Math.min(1, dt * 14);
    if (car.air && car.stunt) { vis.pitch += (-Math.atan2(car.vy, Math.max(car.speed, 8)) * .55 - vis.pitch) * damp(2.5, dt); vis.roll *= 1 - 2 * dt; }
    if (!car.air) { vis.pitch += (gp.pitch - vis.pitch) * damp(16, dt); vis.roll += (gp.roll - vis.roll) * damp(16, dt); }
    if (g.strip) causeway(g.strip); else if (g.p && Math.abs(g.p.lat) < 14 && !car.air) stripOn = false;
    const p = g.p; collide(p); scoring(dt, p);
    if (p && p.r === W.main) { const L = W.main.len; let d = p.s - lastS; d -= Math.round(d / L) * L; if (Math.abs(d) < 60) { prog += d; lastS = p.s; } }
    if (gp.y < .3 && car.y < .4) { say('Splash'); splash(); }
  }
  function splash() { thump(.6); if (stripOn && !race && !trial) { lose(); putStrip(Math.max(45, W.strip.L - 1700), 30); } else reset(); }
  function reset() { lose(); if (stripOn && !race && !trial) return putStrip(stripF >= W.strip.b0 ? W.strip.b0 + 30 : Math.max(45, Math.min(stripF, W.strip.L - 1700))); putAt(Math.floor(lastS / W.main.step)); }
  function rewind(dt) { histT += dt * 2.6; while (histT > .05 && hist.length > 1) { histT -= .05; hist.pop(); } const h = hist[hist.length - 1]; if (h) { const f = damp(20, dt); car.air = h.air; car.stunt = h.stunt; car.fr = h.fr; car.fp = h.fp; if (hist.length > 1) { car.x += (h.x - car.x) * f; car.z += (h.z - car.z) * f; car.y += (h.y - car.y) * f; car.yaw += wrap(h.yaw - car.yaw) * f; } else Object.assign(car, { x: h.x, y: h.y, z: h.z, yaw: h.yaw }); } }
  let wasRew = false;

  function wheelsFx(dt) {
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw), hot = !car.air && (car.spin || car.bite || (Math.abs(car.beta) > .17 && car.speed > 6) || (inp.hand && car.speed > 6) || (inp.gas > .8 && car.speed < 7 && car.speed > .5 && hand.P / hand.m > 140));
    vis.spin += car.vf * dt / me.wr; vis.spinR += (inp.hand ? 0 : car.vf + (hot && inp.gas > .4 ? 14 : 0)) * dt / me.wr;
    const zr = CARS[look].zf - CARS[look].wb;
    for (const w of [0, 1]) { const l = w ? -.72 : .72, x = car.x + s * zr + k * l, z = car.z + k * zr - s * l, y = W.ground(x, z).y; skidAt(w, x, y, z, hot && onRoad); if (hot && onRoad && Math.random() < dt * 34) puff(x, y + .25, z, car.vx * .25 + (Math.random() - .5) * 2, .9 + Math.random(), car.vz * .25 + (Math.random() - .5) * 2, W.rain ? '#dfe8ec' : buildOf(look).smoke, W.rain ? .2 : .3, .8); else if (!onRoad && car.speed > 6 && Math.random() < dt * 22) puff(x, y + .2, z, car.vx * .2, 1.3, car.vz * .2, '#b79c6c', .32, .8); }
  }

  // ---- camera ----
  let snapCam = true, airCam = 0; const cp = new T.Vector3(), ct = new T.Vector3(), cl = new T.Vector3();
  function camera(dt) {
    const port = cam.aspect < 1; let fov;
    if (mode === 'garage') {
      if (!orbit.drag) orbit.a += dt * .07; const d = port ? 9.4 : 6.6, L = CARS[look].L / 4.5; cp.set(car.x + Math.sin(orbit.a) * d * L * Math.cos(orbit.h), car.y + .7 + Math.sin(orbit.h) * d, car.z + Math.cos(orbit.a) * d * L * Math.cos(orbit.h)); cp.y = Math.max(cp.y, W.ground(cp.x, cp.z).y + .4); cam.position.copy(cp); cam.lookAt(car.x, car.y + .55, car.z); fov = port ? 52 : 40;
      const w = innerWidth, h = innerHeight; port || w < 640 ? cam.setViewOffset(w, h, 0, h * .2, w, h) : cam.setViewOffset(w, h, Math.min(w * .46, 410) / 2, 0, w, h);
    } else {
      if (port) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .09, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset(); const sp = car.speed, fly = car.air && car.stunt, want = (car.spin || fly) && sp > 3 ? Math.atan2(car.vx, car.vz) : car.vf > -1 && !car.bite ? car.yaw + car.beta * .62 : car.yaw; camYaw = snapCam ? want : camYaw + wrap(want - camYaw) * damp(car.bite ? 3.2 : 5.5, dt);
      const s = Math.sin(camYaw), k = Math.cos(camYaw), S = Math.sin(car.yaw), K = Math.cos(car.yaw); fov = (port ? 74 : 58) + clamp(sp * .22, 0, 16);
      airCam += ((fly ? 1 : 0) - airCam) * damp(4, dt); if (camMode === 2 && !fly) { const y = car.y + CARS[look].deck[4][1] + .34; cam.position.set(car.x + S * .55, y, car.z + K * .55); cam.lookAt(car.x + S * 20, y - .5 - Math.sin(vis.pitch) * 20, car.z + K * 20); }
      else { const d = (camMode === 1 ? 7.6 : 5.5) + sp * .018 + airCam * 2.6, h = (camMode === 1 ? 2.7 : 1.85) + airCam * .5; cp.set(car.x - s * d, car.y + h, car.z - k * d); cp.y = Math.max(cp.y, W.ground(cp.x, cp.z).y + 1.0); if (snapCam) { cam.position.copy(cp); cl.set(car.x, car.y, car.z); } if (snapCam) snapped = true; cam.position.x = cp.x; cam.position.z = cp.z; cam.position.y += (cp.y - cam.position.y) * damp(9, dt); ct.set(car.x + s * 3.5, car.y + 1.05, car.z + k * 3.5); cam.lookAt(ct); }
      if (shake > .01) { cam.position.x += Noise.wobble(clock * 24) * shake * .3; cam.position.y += Noise.wobble(clock * 27 + 50) * shake * .3; shake *= 1 - 5 * dt; } snapCam = false;
    }
    const nr = mode !== 'garage' && camMode === 2 && airCam < .5 ? .2 : .8; // a farther near plane keeps distant depth precise
    if (cam.near !== nr) { cam.near = nr; cam.updateProjectionMatrix(); }
    if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * (snapCam ? 1 : damp(4, dt)); cam.updateProjectionMatrix(); }
  }

  // ---- HUD ----
  const mapc = $('map').getContext('2d'), set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  function hud(dt) {
    const [u, un] = unit(); set('spd', String(Math.round(car.speed * u))); set('unit', un); set('gear', car.vf < -.5 ? 'R' : String(car.gear)); const tk = $('tach').firstChild; tk.style.transform = `scaleX(${clamp(car.rpm, 0, 1)})`; tk.style.background = car.rpm > .9 ? 'var(--hot)' : '#fff';
    const on = chain.pts >= 20; $('chain').style.opacity = on || skills.length ? 1 : 0; set('pts', on ? fmt(chain.pts) : ''); $('mult').style.display = on ? '' : 'none'; set('mult', '×' + chain.mult); $('bar').style.transform = `scaleX(${on ? clamp(chain.t / 1.8, 0, 1) : 0})`;
    skills.forEach(s => s.t -= dt); skills = skills.filter(s => s.t > 0).slice(0, 2); set('skill', skills.map(s => s.n).join('\n'));
    if (msgT > 0 && (msgT -= dt) <= 0) set('msg', '');
    const fly = car.air && car.stunt; set('hand', fly ? 'Roll' : 'Drift'); set('brake', fly ? 'Flip' : 'Brake');
    if (W.rampsOn && !fly && hintT < 3 && msgT <= 0) for (const r of W.ramps) { if (r.mega) continue; const dx = r.x - car.x, dz = r.z - car.z, f = dx * r.s + dz * r.k; if (f > 20 && f < 110 && Math.abs(dx * r.k - dz * r.s) < 9 && car.vx * r.s + car.vz * r.k > 9) { hintT++; say(touch ? r.n + ' ahead\nIn the air: steer to spin,\nFlip, or Roll + steer' : r.n + ' ahead\nIn the air: A/D spin, S backflip,\nSpace + A/D barrel roll', 2.4); break; } }
    let e = ''; if (online && (race || trial)) { const L = standings(), at = L.findIndex(q => q.me) + 1; if (race) race.pos = at; e = `P${at} of ${L.length}\n` + (race ? `${time(Math.max(0, race.t))}\n${Math.round(clamp(prog / W.main.len, 0, 1) * 100)}%` : `${Math.max(0, trial.t).toFixed(1)}s\n${fmt(trial.score)}`); } else if (online) e = `${Net.peers.size + 1} players\n${fmt(save.cr)} cr`; else if (race) { const pos = 1 + rivals.filter(r => r.prog > prog).length; race.pos = race.done ? race.pos : pos; e = `P${race.pos} of 6\n${time(Math.max(0, race.t))}\n${Math.round(clamp(prog / W.main.len, 0, 1) * 100)}%`; } else if (trial) e = `${Math.max(0, trial.t).toFixed(1)}s\n${fmt(trial.score)}`; else if (zone) e = `Zone\n${fmt(zone.p)}`; else e = fmt(save.cr) + ' cr'; set('ev', e);
    const c = mapc, m = W.main, z = .34, s = Math.sin(camYaw), k = Math.cos(camYaw), P = (x, y) => { const dx = (x - car.x) * z, dz = (y - car.z) * z; return [112 - (dx * k - dz * s), 124 - (dx * s + dz * k)]; };
    c.clearRect(0, 0, 224, 224); c.save(); c.beginPath(); c.arc(112, 112, 111, 0, 7); c.clip(); c.lineJoin = 'round';
    W.roads.forEach((r, ri) => { c.beginPath(); let pen = false; for (let i = 0; i <= r.n; i += 3) { const q = r.at(i), x = r.x[q], y = r.z[q]; if (Math.abs(x - car.x) + Math.abs(y - car.z) > 560) { pen = false; continue; } const [a, b] = P(x, y); pen ? c.lineTo(a, b) : c.moveTo(a, b); pen = true; } c.strokeStyle = ri ? '#7fa5a8' : '#fff'; c.lineWidth = ri ? 5 : 7; c.stroke(); });
    if (!race) for (const q of ZONES) { c.beginPath(); for (let i = q.a; i <= q.b; i += 3) { const [a, b] = P(m.x[i], m.z[i]); i === q.a ? c.moveTo(a, b) : c.lineTo(a, b); } c.strokeStyle = '#ff4b2e'; c.lineWidth = 8; c.stroke(); }
    { const S = W.strip, L = (a, b) => { const lo = Math.max(a, S.x - car.x - 650), hi = Math.min(b, S.x - car.x + 650); if (hi <= lo) return; const p = P(S.x - lo, S.z), q = P(S.x - hi, S.z); c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.strokeStyle = '#ffb59f'; c.lineWidth = 9; c.stroke(); }; L(0, S.L + S.ramp); L(S.b0, S.end); }
    if (W.rampsOn) for (const r of W.ramps) { const [a, b] = P(r.x, r.z); c.fillStyle = '#8fe3d8'; c.beginPath(); c.moveTo(a, b - 9); c.lineTo(a + 8, b + 7); c.lineTo(a - 8, b + 7); c.closePath(); c.fill(); }
    const [px, py] = P(W.PLAZA.x, W.PLAZA.z); c.fillStyle = '#7fa5a8'; c.beginPath(); c.arc(px, py, 72 * z, 0, 7); c.fill();
    for (const r of rivals.concat(mates)) if (r.o.g.visible) { const [a, b] = P(r.x, r.z); c.fillStyle = r.p ? '#8fe3d8' : '#f2c21a'; c.beginPath(); c.arc(a, b, 7, 0, 7); c.fill(); }
    c.translate(112, 124); c.rotate(-wrap(car.yaw - camYaw)); c.fillStyle = '#ff4b2e'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath(); c.fill(); c.stroke(); c.restore();
  }

  // ---- modes ----
  function garage() { clearTimeout(endT); online = null; if (lookOf !== save.time + save.rain) { lookOf = save.time + save.rain; W.setLook(scene, renderer, save.time, save.rain); } bankQuiet(); mode = 'garage'; paused = false; race = trial = zone = null; look = save.car; placeRivals('none'); W.setRamps(false); $('hud').hidden = true; $('sheet').hidden = true; $('garage').hidden = false; refresh(); putAt(24, 0); vis.spin = vis.spinR = 0; me.body.rotation.set(0, 0, 0); store(); ui(); }
  function bankQuiet() { if (chain.pts) bank(); skills = []; }
  function start(kind) {
    clearTimeout(endT);     look = save.car; refresh(); audio(); $('garage').hidden = true; $('sheet').hidden = true; $('hud').hidden = false; setTouch(touch); mode = 'drive'; paused = false; race = trial = zone = null; chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }; skills = []; set('msg', ''); prog = 0; inp.steer = 0;
    $('bRew').style.display = kind === 'free' || kind === 'strip' ? '' : 'none'; const m = W.main;
    if (kind === 'race') { prog = -61; putAt(m.n - Math.round(61 / m.step), 0); race = { t: -3.6, pos: 6 }; placeRivals('race'); }
    if (kind === 'trial') { putAt(262); trial = { t: 75, score: 0 }; say('Drift for points\n75 seconds', 2.2); placeRivals('none'); }
    W.setRamps(kind !== 'race' && kind !== 'trial');
    if (kind === 'stunt') { const r = W.roads[1], i = 8; putAt(0); car.x = r.x[i]; car.z = r.z[i]; car.yaw = camYaw = Math.atan2(r.tx[i], r.tz[i]); car.y = groundPose().y; trial = { t: 90, score: 0, stunt: 1 }; hintT = 0; say('Stunt show\nJump, spin, drift. 90 seconds', 2.4); placeRivals('none'); }
    if (kind === 'strip') { putStrip(45); placeRivals('none'); say('Two miles, dead straight\nHold it flat for the jump', 3); }
    if (kind === 'free') { putAt(14); placeRivals(save.opt.traffic ? 'free' : 'none'); say(touch ? 'Hold gas, steer,\ntap Drift to slide,\nhold Drift to spin' : 'WASD to drive, Space to drift, hold it to spin\nR rewind  C camera  T reset', 3.5); }
    lastI = Math.floor(lastS / m.step); kindNow = kind;
  }
  let kindNow = 'free';
  function pause() { if (online) return netMenu(); paused = true; sheet(`<h2>Paused</h2><p>${touch ? 'Hold Drift while steering to start a slide, then keep the gas on and steer to hold the angle. Steer the other way to link into the next corner.' : 'WASD or arrows drive, Space is the handbrake, R rewinds (free roam), C changes camera, T resets to the road. Gamepads work too.'}</p><p><b>Spin to any angle:</b> hold ${touch ? 'Drift' : 'Space'} and steer to rotate. Center the steering to freeze the angle, or steer back to undo it. Let go of ${touch ? 'Drift' : 'Space'} with the gas on to drive off where the nose points.<br><b>In the air:</b> steer for a flat spin, ${touch ? 'Flip' : 'S'} for a backflip, ${touch ? 'Roll' : 'Space'} plus steer for a barrel roll. Let go before you land and the car levels itself.</p><div class="acts"><button class="go" data-a="resume">Resume</button><button data-a="reset">Reset to road</button>${kindNow !== 'free' ? '<button data-a="again">Restart</button>' : ''}<button data-a="garage">Garage</button></div>`); }
  function resume() { paused = false; $('sheet').hidden = true; }
  function sheet(h) { $('card').innerHTML = h; $('sheet').hidden = false; $('card').querySelector('button')?.focus({ preventScroll: true }); }
  let endT; function finish(title, rows) { store(); endT = setTimeout(() => { if (mode !== 'drive') return; sheet(`<h2>${title}</h2><dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><div class="acts"><button class="go" data-a="again">Go again</button><button data-a="garage">Garage</button></div>`); }, 1500); }
  function events(dt) {
    if (race) { const o = race.t; race.t = race.done ? race.t : online ? online.t : race.t + dt; for (const n of [3, 2, 1]) if (o < -n + .001 && race.t >= -n || (n === 3 && o < -3 && race.t >= -3)) say(String(n), .9); if (o < 0 && race.t >= 0) say('Go', .9);
      if (!race.done && online && prog >= W.main.len) { bank(); race.done = 1; netDone(race.t); } else if (!race.done && prog >= W.main.len) { bank(); race.done = 1; const pos = 1 + rivals.filter(r => r.done).length; race.pos = pos; const pay = Math.round([9000, 6000, 4200, 3000, 2200, 1500][pos - 1] * [.8, 1, 1.35][save.opt.diff]), best = save.best.race; save.cr += pay; if (!best || race.t < best) save.best.race = race.t; if (!save.best.pos || pos < save.best.pos) save.best.pos = pos; say(pos === 1 ? 'You win' : 'Finished P' + pos, 2); finish(pos === 1 ? 'Race won' : `Finished P${pos}`, [['Time', time(race.t)], ['Best time', time(save.best.race)], ['Prize', '+' + fmt(pay) + ' cr'], ['Credits', fmt(save.cr)]]); }
      else if (!race.done && race.t > 0) { const i = Math.floor(lastS / W.main.step), m = W.main; if (Math.hypot(m.x[m.at(i)] - car.x, m.z[m.at(i)] - car.z) > 70 && msgT <= 0) say(touch ? 'Off course\nPause, then Reset' : 'Off course\nPress T to reset', 1); } }
    if (trial && !trial.done) { trial.t = online ? 75 - Math.max(0, online.t) : trial.t - dt; if (trial.t <= 0 && online) { bank(); trial.done = 1; netDone(trial.score); } else if (trial.t <= 0) { bank(); trial.done = 1; const s = trial.score, bk = trial.stunt ? 'stunt' : 'trial', G = trial.stunt ? [8000, 25000, 60000] : [8000, 25000, 55000], n = G.filter(g => s > g).length, pay = 600 + n * 2000; save.cr += pay; save.best[bk] = Math.max(save.best[bk] || 0, s); say('Time', 1.4); finish((trial.stunt ? 'Stunt show ' : 'Drift trial ') + stars(n), [['Score', fmt(s)], ['Best', fmt(save.best[bk])], ['Prize', '+' + fmt(pay) + ' cr'], ['Credits', fmt(save.cr)]]); } }
  }

  // ---- online play ----
  let online = null, mates = [], lookOf = save.time + save.rain, sendT = 0, tags = $('tags'), pubAt = 0, note = '';
  const EV = { race: ['Island race', 'One lap, first across the line wins'], drift: ['Drift battle', '75 seconds, biggest score wins'], cruise: ['Cruise', 'Free roam together, ramps on'] };
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const myName = () => save.opt.name || 'Driver', share = pub => { const b = buildOf(save.car); Net.share({ n: pub ? '' : myName(), c: save.car, b: { ...Net.pack(b), plate: pub ? 'COAST' : b.plate }, fin: null }); };
  function remakeRemotes() { for (const m of mates) { scene.remove(m.o.g); m.o.dispose(); m.tag.remove(); } mates = []; }
  function mateFor(p) {
    let m = mates.find(q => q.p.id === p.id); if (m && m.ver === p.ver) { m.p = p; return m; } if (m) { scene.remove(m.o.g); m.o.dispose(); m.tag.remove(); mates.splice(mates.indexOf(m), 1); }
    const o = Cars.build(p.car, p.build, level === 'ultra' ? false : true); o.g.userData.car = 1; o.g.visible = false; scene.add(o.g); const tag = document.createElement('div'); tag.textContent = Net.nameOf(p); tags.append(tag); m = { p, o, name: Net.nameOf(p), ver: p.ver, tag, x: 0, y: 0, z: 0, vx: 0, vz: 0, v: 0, yaw: 0, spin: 0, bump: 0, dir: 1 }; mates.push(m); return m;
  }
  const tv = new T.Vector3(), dist = d => save.opt.kmh ? (d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km') : d < 300 ? Math.round(d * 3.281 / 50) * 50 + ' ft' : (d / 1609).toFixed(1) + ' mi';
  // Until a player's first position arrives, their car stands on its starting spot
  const slot = (ev, i) => { const m = W.main, row = i >> 1, lat = i % 2 ? -3 : 3, q = ev === 'race' ? m.n - Math.round((20 + row * 9) / m.step) : (ev === 'drift' ? 262 : 20) - row * 3; return [m.at(q), lat]; };
  function waiting(p) { const g = Net.game; let i = g ? g.grid.indexOf(p.id) : -1; if (i < 0) return null; const m = W.main, [q, lat] = slot(online.ev, i), x = m.x[q] + m.tz[q] * lat, z = m.z[q] - m.tx[q] * lat; return [x, W.ground(x, z).y, z, Math.atan2(m.tx[q], m.tz[q]), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }
  // Line up a little behind another player
  function joinUp(id) { const m = mates.find(q => q.p.id === id); if (!m || !m.o.g.visible) return false; const s = Math.sin(m.yaw), k = Math.cos(m.yaw), v = Math.min(m.v, 22); bankQuiet(); car.x = m.x - s * 11 + k * 2.4; car.z = m.z - k * 11 - s * 2.4; car.yaw = camYaw = m.yaw; car.vx = s * v; car.vz = k * v; car.vy = 0; car.air = false; const g = groundPose(); car.y = g.y; vis.pitch = g.pitch; vis.roll = g.roll; snapCam = true; return true; }
  function sendState() { const r2 = v => Math.round(v * 1000) / 1000, fly = car.air && car.stunt, slide = !car.air && car.speed > 6 && (Math.abs(car.beta) > .2 || car.spin); Net.move([car.x, car.y, car.z, wrap(car.yaw), wrap(vis.pitch + (fly ? car.fp : 0)), wrap(vis.roll + (fly ? car.fr : 0)), car.vx, car.air ? car.vy : 0, car.vz, car.steer].map(r2).concat(Date.now(), Math.round(prog * 10) / 10, trial ? Math.round(trial.score + (trial.done ? 0 : chain.pts * chain.mult)) : 0, (inp.brake > .1 || inp.hand ? 1 : 0) | (slide ? 2 : 0) | (fly ? 4 : 0))); }
  setInterval(() => { if (document.hidden && online && Net.on && mode === 'drive') { car.vx = car.vz = 0; sendState(); } }, 900); // drawing stops in a hidden tab, so stay visible to the others from here
  function netTick(dt) {
    if (!Net.on) { if (mates.length) remakeRemotes(); return; }
    for (const m of mates.slice()) if (!Net.peers.has(m.p.id)) { scene.remove(m.o.g); m.o.dispose(); m.tag.remove(); mates.splice(mates.indexOf(m), 1); }
    if (online) online.t = (Net.hostNow() - online.at) / 1000; if (mode !== 'drive' || !online) { for (const m of mates) { m.o.g.visible = false; m.tag.style.display = 'none'; } return; }
    for (const p of Net.peers.values()) {
      const m = mateFor(p), v = p.rid === online.rid ? Net.at(p) || waiting(p) : null, o = m.o; o.g.visible = !!v; if (!v) { m.tag.style.display = 'none'; continue; }
      [m.x, m.y, m.z, m.yaw] = v; m.vx = v[6]; m.vz = v[8]; m.v = Math.hypot(m.vx, m.vz); const f = m.vx * Math.sin(m.yaw) + m.vz * Math.cos(m.yaw), fl = v[13] | 0; m.spin += f * dt / o.wr; pose(o, m.x, m.y, m.z, m.yaw, v[4], v[5], v[9], m.spin, m.spin);
      const fly = fl & 4; for (const u of o.under) u.visible = !fly; if (fly) { qv.set(0, .55, 0).applyEuler(o.g.rotation); o.g.position.set(m.x - qv.x, m.y + .55 - qv.y, m.z - qv.z); }
      o.head.emissiveIntensity = W.night ? 4 : .8; o.tail.emissiveIntensity = fl & 1 ? 4 : W.night ? 1.4 : .35; if (fl & 2 && Math.random() < dt * 30) puff(m.x - Math.sin(m.yaw) * 1.4, m.y + .3, m.z - Math.cos(m.yaw) * 1.4, m.vx * .2, 1, m.vz * .2, p.build.smoke, .3, .9);
      // name tag: over the car when it is in view, otherwise at the edge of the screen on the side to look
      const d = Math.hypot(m.x - car.x, m.z - car.z), away = Date.now() - p.seen > 5000 && v[10] !== 0, label = m.name + (d > 45 ? ' ' + dist(d) : '') + (away ? ' (away)' : ''); if (m.label !== label) m.tag.textContent = m.label = label;
      tv.set(m.x, m.y + 1.95, m.z).applyMatrix4(cam.matrixWorldInverse); const back = tv.z > -.5; if (back) tv.z = -.5; tv.applyMatrix4(cam.projectionMatrix); let X = tv.x, Y = tv.y; const out = back || Math.abs(X) > .92 || Math.abs(Y) > .8; if (out) { if (back) Y = -.1; X = clamp(X, -.92, .92); if (back && Math.abs(X) < .92) X = X < 0 ? -.92 : .92; Y = clamp(Y, -.35, .55); }
      m.tag.classList.toggle('out', out); m.tag.style.display = ''; m.tag.style.transform = `translate(${(X * .5 + .5) * innerWidth | 0}px,${(.5 - Y * .5) * innerHeight | 0}px) translate(${out ? (X > 0 ? '-100%' : '0') : '-50%'},-100%)`;
    }
    if (online.meet) { const h = mates.find(q => q.o.g.visible && q.p.snaps.length); if (h && joinUp(h.p.id)) online.meet = 0; else if ((online.meet -= dt) <= 0) online.meet = 0; }
    if ((sendT += dt) >= .048) { sendT = 0; sendState(); }
  }
  function standings() {
    const L = [{ me: true, name: Net.pub ? 'You' : myName() + ' (you)', fin: online.fin, prog, score: trial ? trial.score + (trial.done ? 0 : chain.pts * chain.mult) : 0 }]; for (const p of Net.peers.values()) if (p.rid === online.rid) L.push({ name: Net.nameOf(p), fin: p.fin == null ? null : online.ev === 'race' ? p.fin : p.fin * 1000, prog: p.prog, score: p.score });
    return L.sort(online.ev === 'race' ? (a, b) => (a.fin ?? 1e9) - (b.fin ?? 1e9) || b.prog - a.prog : (a, b) => (b.fin ?? b.score) - (a.fin ?? a.score));
  }
  function netDone(v) { online.fin = v; Net.share({ fin: online.ev === 'race' ? v : Math.min(v, 36000 * 1000) / 1000 }); const at = standings().findIndex(q => q.me) + 1, pay = [7000, 5000, 3800, 3000, 2400, 2000][at - 1] || 2000; online.pay = pay; save.cr += pay; store(); say(online.ev === 'race' ? (at === 1 ? 'You win' : 'Finished P' + at) : 'Time', 1.8); setTimeout(() => { if (online && online.fin === v) results(); }, 1700); }
  function results() { sheet(`<h2>${EV[online.ev][0]}</h2><div id="rank"></div><p>Prize +${fmt(online.pay)} cr</p><div class="acts">${Net.host ? '<button class="go" data-a="netstart">Go again</button><button data-a="netlobby">Back to lobby</button>' : `<p>${Net.pub ? 'The next race starts soon' : 'Waiting for the host'}</p>`}<button data-a="netleave">Leave room</button></div>`); fillRank(); }
  function rows(id, list) { const e = $(id); if (!e) return; e.textContent = ''; for (const [a, b] of list) { const d = document.createElement('div'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; d.append(x, y); e.append(d); } }
  function fillRank() { if (online && $('rank')) rows('rank', standings().map((q, i) => [`${i + 1}. ${q.name}`, online.ev === 'race' ? (q.fin == null ? 'Still racing' : time(q.fin)) : fmt(q.fin ?? q.score)])); }
  function netMenu() { sheet(`<h2>Menu</h2><p>The game keeps going while this is open.</p><div class="acts"><button class="go" data-a="resume">Resume</button>${online.ev === 'cruise' ? [...Net.peers.values()].map(p => `<button data-a="netgoto" data-v="${p.id.replace(/[^\w-]/g, '')}">Go to ${esc(Net.nameOf(p))}</button>`).join('') : ''}<button data-a="reset">Reset to road</button>${Net.host ? '<button data-a="netlobby">End round for everyone</button>' : ''}<button data-a="netleave">Leave room</button></div>`); }
  function friends() {
    sheet(`<h2>Play with friends</h2><label class="fld" for="nick">Your name</label><input type="text" id="nick" maxlength="14" autocomplete="off"><div class="acts" style="margin-top:14px"><button class="go" data-a="netcreate">Create a room</button><div class="joinrow"><input type="text" id="code" maxlength="8" placeholder="Room code" autocomplete="off" aria-label="Room code"><button data-a="netjoin">Join</button></div>${Net.canQuick ? '<button data-a="netquick">Quick race with anyone</button>' : ''}<button data-a="modes">Back</button></div><p id="netmsg" role="status"></p>`); $('nick').value = save.opt.name || ''; $('nick').addEventListener('input', e => { save.opt.name = e.target.value.replace(/[^\p{L}\p{N} _.\-]/gu, '').slice(0, 14); store(); }); $('code').addEventListener('keydown', e => { if (e.key === 'Enter') netGo(() => Net.join($('code').value)); }); set('netmsg', note); note = '';
  }
  let busy = false; async function netGo(f, pub) { if (busy) return; busy = true; audio(); share(pub); set('netmsg', 'Connecting'); try { await f(); pubAt = 0; if (!online) lobby(); } catch (e) { if ($('netmsg')) set('netmsg', e.message || 'Could not connect'); else { note = e.message; friends(); } } busy = false; }
  const invite = () => location.href.split('#')[0] + '#room-' + Net.code;
  function lobby() {
    const g = Net.game, H = Net.host; sheet(`<h2>${Net.pub ? 'Public room' : 'Room <span id="rc"></span>'}</h2>${Net.pub ? '<p>Races start by themselves once two people are here.</p>' : `<p>${Net.inClaude ? 'Friends you invited to this game can open it, pick Play with friends and enter the code.' : 'Send friends the link, or have them enter the code.'}</p>${Net.inClaude ? '' : '<button data-a="netcopy" style="width:100%;margin-bottom:12px">Copy invite link</button>'}`}<div id="who"></div>${H && !Net.pub ? `<h3 class="fld">Event</h3><div class="row">${Object.keys(EV).map(k => `<button data-a="netev" data-v="${k}" aria-pressed="${g.ev === k}">${EV[k][0]}</button>`).join('')}</div>` : ''}<p id="evd" style="margin-top:10px"></p><div class="acts">${H && !Net.pub ? '<button class="go" data-a="netstart" id="nstart">Start</button>' : ''}<button data-a="netleave">Leave room</button></div>`); if ($('rc')) set('rc', Net.code); $('card').dataset.v = 'lobby'; fillLobby();
  }
  function fillLobby() { if (!$('who')) return; const g = Net.game; rows('who', [[Net.pub ? 'You' : myName() + ' (you)', CARS[save.car].name], ...[...Net.peers.values()].map(p => [Net.nameOf(p) + (p.id === Net.hostId ? ' (host)' : ''), CARS[p.car].name])]); set('evd', g.ph === 'go' ? `${EV[g.ev][0]} in progress. You're in the next one` : `${EV[g.ev][0]}: ${EV[g.ev][1]}`); const b = $('nstart'); if (b) { const alone = !Net.peers.size && g.ev !== 'cruise'; b.disabled = alone; b.textContent = alone ? 'Waiting for players' : 'Start'; } }
  function round(ev) { Net.setGame({ ph: 'go', ev, rid: (Net.game.rid || 0) + 1, at: Date.now() + (ev === 'cruise' ? 0 : 5600), time: Net.pub ? ['golden', 'day', 'night'][Math.random() * 3 | 0] : save.time, rain: Net.pub ? Math.random() < .3 : save.rain, grid: [Net.me, ...Net.peers.keys()] }); }
  function begin(g) {
    let i = g.grid.indexOf(Net.me); const late = i < 0; if (late) { if (g.ev !== 'cruise') return; i = Net.peers.size; } const m = W.main, lk = g.time + g.rain; if (lookOf !== lk) { lookOf = lk; W.setLook(scene, renderer, g.time, g.rain); }
    start(g.ev === 'race' ? 'race' : g.ev === 'drift' ? 'trial' : 'free'); online = { ev: g.ev, rid: g.rid, at: g.at, t: (Net.hostNow() - g.at) / 1000, fin: null, pay: 0 }; if (g.ev === 'cruise') { online.t = 1; if (late) online.meet = 8; } placeRivals('none'); $('bRew').style.display = 'none'; const row = i >> 1, lat = i % 2 ? -3 : 3;
    if (g.ev === 'race') { const back = 20 + row * 9; putAt(m.n - Math.round(back / m.step), lat); prog = -Math.round(back / m.step) * m.step; race.t = online.t; say('Get ready', 1.6); } else putAt((g.ev === 'drift' ? 262 : 14 + 6) - row * 3, lat);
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
  setInterval(() => { if (!Net.on || !Net.pub || !Net.host) return; const g = Net.game, n = Date.now(); if (g.ph === 'lobby') { if (!Net.peers.size) { pubAt = 0; set('evd', 'Waiting for one more player'); } else { pubAt = pubAt || n + 15000; if ($('evd')) set('evd', `Starting in ${Math.max(0, Math.ceil((pubAt - n) / 1000))}`); if (n > pubAt) { pubAt = 0; round(Math.random() < .7 ? 'race' : 'drift'); } } } else { const L = online ? standings() : [], some = L.some(q => q.fin != null), all = L.length && L.every(q => q.fin != null); if (some && !pubAt) pubAt = n + 45000; if (all && pubAt > n + 12000) pubAt = n + 12000; if (pubAt && n > pubAt || n > g.at + 420000) { pubAt = 0; Net.setGame({ ...g, ph: 'lobby' }); } } }, 500);
  function netClick(a, v, t) {
    if (a === 'friends') friends(); else if (a === 'modes') modes(); else if (a === 'netcreate') netGo(Net.create); else if (a === 'netjoin') netGo(() => Net.join($('code').value)); else if (a === 'netquick') netGo(() => Net.quick(i => i > 1 && set('netmsg', 'Looking for an open room')), true);
    else if (a === 'netev') { Net.setGame({ ...Net.game, ev: v }); lobby(); } else if (a === 'netstart') { round(Net.game.ev); } else if (a === 'netlobby') Net.setGame({ ...Net.game, ph: 'lobby' }); else if (a === 'netleave') { Net.leave(); Net.tried = null; if (mode === 'drive') garage(); $('sheet').hidden = true; }
    else if (a === 'netgoto') { joinUp(v); resume(); } else if (a === 'netcopy') { const done = s => { t.textContent = s; }; try { navigator.clipboard.writeText(invite()).then(() => done('Link copied'), () => done(invite())); } catch (e) { done(invite()); } } else return false; return true;
  }

  // ---- garage UI ----
  const UP = { eng: ['Engine', 'Power and top speed'], tyre: ['Tires', 'Grip'], wt: ['Weight', 'Lighter body'], ang: ['Drift kit', 'More steering angle'] }, COST = [0, 2500, 6000, 12000], LV = ['Stock', 'Street', 'Sport', 'Race'];
  const cls = r => r >= 850 ? 'S' : r >= 700 ? 'A' : r >= 550 ? 'B' : r >= 400 ? 'C' : 'D';
  const btns = (k, l, v) => `<div class="row">${l.map(([a, n]) => `<button data-a="set" data-k="${k}" data-v="${a}" aria-pressed="${String(v) === a}">${n}</button>`).join('')}</div>`;
  const sws = (k, l, v, pick) => `<div class="row">${l.map(c => `<button class="sw" data-a="set" data-k="${k}" data-v="${c}" style="--c:${c}" aria-label="Color ${c}" aria-pressed="${v === c}"></button>`).join('')}${pick ? `<input type="color" id="pick-${k}" data-k="${k}" value="${v}" aria-label="Custom color">` : ''}</div>`;
  const opt = (k, l, v) => `<div class="row">${l.map(([a, n]) => `<button data-a="opt" data-k="${k}" data-v="${a}" aria-pressed="${String(v) === String(a)}">${n}</button>`).join('')}</div>`;
  const TABS = {
    Cars: b => stats(b) + Object.keys(CARS).map(id => { const c = CARS[id], own = save.owned.includes(id), r = Physics.rating(c, buildOf(id)); return `<button class="car" data-a="car" data-v="${id}" aria-pressed="${look === id}"><b>${c.name}</b><i>${cls(r)} ${r}</i><span>${c.kind}, ${c.drive}</span><span>${own ? 'Owned' : fmt(c.price) + ' cr'}</span></button>`; }).join(''),
    Paint: b => `<h3>Body color</h3>${sws('paint', PARTS.paints, b.paint, 1)}<h3>Finish</h3>${btns('finish', PARTS.finish, b.finish)}<h3>Livery</h3>${btns('livery', PARTS.livery, b.livery)}<h3>Livery color</h3>${sws('paint2', PARTS.paints, b.paint2, 1)}<h3>Race number and plate</h3><div class="row"><input type="text" id="num" maxlength="2" inputmode="numeric" aria-label="Race number" style="width:80px"><input type="text" id="plate" maxlength="8" aria-label="License plate"></div>`,
    Body: b => `<h3>Body kit</h3>${btns('kit', PARTS.kit, b.kit)}<h3>Spoiler</h3>${btns('spoiler', PARTS.spoiler, b.spoiler)}<h3>Hood</h3>${btns('hood', PARTS.hood, b.hood)}<h3>Window tint</h3>${btns('tint', PARTS.tint, b.tint)}<h3>Underglow</h3>${btns('glow', PARTS.glow, b.glow)}<h3>Tire smoke</h3>${sws('smoke', PARTS.smoke, b.smoke, 1)}`,
    Wheels: b => `<h3>Design</h3>${btns('wheel', PARTS.wheel, b.wheel)}<h3>Color</h3>${sws('rim', PARTS.rims, b.rim, 1)}`,
    Tune: b => stats(b) + Object.keys(UP).map(k => { const mx = b['max_' + k] || 0; return `<h3>${UP[k][0]}: ${UP[k][1].toLowerCase()}</h3><div class="row">${LV.map((n, i) => `<button data-a="up" data-k="${k}" data-v="${i}" aria-pressed="${b[k] === i}" ${i > mx + 1 ? 'disabled' : ''}>${n}${i > mx ? ' ' + fmt(COST[i]) : ''}</button>`).join('')}</div>`; }).join('') + [['bias', 'Balance', -100, 100, 'Planted', 'Tail-happy'], ['ride', 'Ride height', -4, 9, 'Low', 'High'], ['camber', 'Camber', 0, 9, 'None', 'Stanced']].map(([k, n, a, z, l, h]) => { const inv = k === 'ride'; return `<h3>${n}</h3><input type="range" id="t-${k}" data-k="${k}" min="${a}" max="${z}" value="${inv ? -b[k] : b[k]}" aria-label="${n}"><div class="lab"><span>${l}</span><span>${h}</span></div>`; }).join(''),
    World: () => `<h3>Time of day</h3>${opt('time', [['golden', 'Golden hour'], ['day', 'Midday'], ['night', 'Night']], save.time)}<h3>Weather</h3>${opt('rain', [['false', 'Dry'], ['true', 'Rain']], save.rain)}<h3>Graphics</h3>${opt('gfx', [['ultra', 'Ultra, for gaming PCs'], ['high', 'High, optimized'], ['low', 'Low']], level)}${hi ? `<h3>Color grade</h3>${opt('grade', [['natural', 'Realistic'], ['cinematic', 'Cinematic'], ['street', 'Street night'], ['vivid', 'Arcade']], save.opt.grade)}<h3>Resolution</h3>${opt('res', [['max', 'Maximum'], ['high', 'High'], ['fast', 'Faster']], save.opt.res)}<h3>Motion blur</h3>${opt('blur', [['true', 'On'], ['false', 'Off']], save.opt.blur)}` : Gfx.ok ? '' : '<p style="margin:8px 0 0">This device can only run Low.</p>'}<h3>Rival difficulty</h3>${opt('diff', [['0', 'Easy'], ['1', 'Normal'], ['2', 'Hard']], save.opt.diff)}<h3>Drift assist</h3>${opt('assist', [['1', 'On'], ['0', 'Off, simulation']], save.opt.assist)}<h3>Automatic gas</h3>${opt('auto', [['false', 'Off'], ['true', 'On']], save.opt.auto)}<h3>Free roam traffic</h3>${opt('traffic', [['true', 'On'], ['false', 'Off']], save.opt.traffic)}<h3>Show frame rate</h3>${opt('fps', [['true', 'On'], ['false', 'Off']], !!save.opt.fps)}<h3>Speed</h3>${opt('kmh', [['false', 'mph'], ['true', 'km/h']], save.opt.kmh)}<h3>Sound</h3>${opt('sound', [['true', 'On'], ['false', 'Off']], save.opt.sound)}`
  };
  function stats(b) { const h = Physics.handling(CARS[look], b), r = Physics.rating(CARS[look], b), [u, un] = unit(), S = [['Top speed', h.vtop / 110, Math.round(h.vtop * u)], ['Power', h.P / 720000, Math.round(h.P / 745.7)], ['Grip', (h.mu - .8) / .7, h.mu.toFixed(2)], ['Drift', (h.lock - .45 + (h.bias + 1) * .12 + (h.drive === 'RWD' ? .1 : 0)) / .75, Math.round(clamp((h.lock - .45 + (h.bias + 1) * .12 + (h.drive === 'RWD' ? .1 : 0)) / .75, 0, 1) * 100)]]; return `<div style="margin-bottom:12px"><h2 style="font-size:28px;margin-bottom:9px">Class ${cls(r)} ${r}</h2>${S.map(([n, v, t]) => `<div class="stat"><span>${n}</span><div><i style="width:${clamp(v, .04, 1) * 100}%"></i></div><b>${t}</b></div>`).join('')}<div class="lab" style="color:var(--dim)"><span>Top speed in ${un}, power in hp</span></div></div>`; }
  function ui(keep) {
    const b = buildOf(look), c = CARS[look], own = save.owned.includes(look), y = $('pane').scrollTop;
    $('tabs').innerHTML = Object.keys(TABS).map(t => `<button role="tab" data-a="tab" data-v="${t}" aria-selected="${t === tab}">${t}</button>`).join(''); $('pane').innerHTML = TABS[tab](b); $('pane').scrollTop = keep ? y : 0; set('cname', c.name); set('ckind', c.kind); set('crv', fmt(save.cr));
    const d = $('drive'); d.textContent = own ? 'Drive' : save.cr >= c.price ? `Buy for ${fmt(c.price)}` : `Need ${fmt(c.price - save.cr)} more credits`; d.disabled = !own && save.cr < c.price; if ($('num')) { $('num').value = b.num; $('plate').value = b.plate; }
  }
  function modes() { const B = save.best, st = ZONES.map((_, i) => B['z' + i] || 0).concat([0, 1, 2, 3].map(i => B['t' + i] || 0), W.ramps.map((_, i) => B['j' + i] || 0)).reduce((a, c) => a + c, 0); sheet(`<h2>Pick a drive</h2><button class="mode" data-a="friends"><b>Play with friends</b><span>Race, drift battle or cruise together, up to 6 players.</span></button><button class="mode" data-a="go" data-v="free"><b>Free roam</b><span>Explore the island, ${W.ramps.length} stunt jumps, 3 drift zones, 4 speed traps. ${st} of ${(W.ramps.length + 7) * 3} stars.</span></button><button class="mode" data-a="go" data-v="strip"><b>Top speed run</b><span>Two miles flat out over the sea, then the biggest jump in the game.${B.top ? ` Best ${Math.round(B.top * unit()[0])} ${unit()[1]}.` : ''}</span></button><button class="mode" data-a="go" data-v="race"><b>Island race</b><span>One lap against five rivals.${B.race ? ` Best ${time(B.race)}, P${B.pos}.` : ''}</span></button><button class="mode" data-a="go" data-v="trial"><b>Drift trial</b><span>75 seconds, biggest score wins.${B.trial ? ` Best ${fmt(B.trial)}.` : ''}</span></button><button class="mode" data-a="go" data-v="stunt"><b>Stunt show</b><span>90 seconds of ramps, flips and spins at the skidpad.${B.stunt ? ` Best ${fmt(B.stunt)}.` : ''}</span></button><div class="acts"><button data-a="close">Back</button></div>`); }
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const { a, k, v } = t.dataset, b = buildOf(look);
    if (t.id === 'drive') { if (save.owned.includes(look)) modes(); else if (save.cr >= CARS[look].price) { save.cr -= CARS[look].price; save.owned.push(look); save.car = look; store(); ui(true); } return; }
    if (t.id === 'bPause') return pause(); if (t.id === 'bCam') { camMode = (camMode + 1) % 3; snapCam = true; return; }
    if (a === 'tab') { tab = v; ui(); t.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }
    if (a === 'car') { look = v; if (save.owned.includes(v)) save.car = v; refresh(); store(); ui(true); }
    if (a === 'set') { b[k] = k === 'kit' ? +v : v; refresh(); store(); ui(true); }
    if (a === 'up') { const i = +v, mx = b['max_' + k] || 0; if (i > mx) { if (!save.owned.includes(look)) { t.textContent = 'Buy car first'; return; } if (save.cr < COST[i]) { t.textContent = 'Not enough credits'; return; } save.cr -= COST[i]; b['max_' + k] = i; } b[k] = i; refresh(); store(); ui(true); }
    if (a === 'opt') { const val = v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v; if (k === 'time' || k === 'rain') { save[k] = val; lookOf = save.time + save.rain; W.setLook(scene, renderer, save.time, save.rain); lamps(); } else save.opt[k] = val; if (k === 'gfx') setGfx(val); if (k === 'fps') $('fps').hidden = !val; if (k === 'res') { Gfx.scale = 1; dpr = baseDpr(); resize(); } store(); ui(true); }
    if (netClick(a, v, t)) return;
    if (a === 'go') start(v); if (a === 'close') $('sheet').hidden = true; if (a === 'resume') resume(); if (a === 'garage') garage(); if (a === 'again') start(kindNow); if (a === 'reset') { reset(); resume(); }
  });
  $('pane').addEventListener('input', e => { const t = e.target, b = buildOf(look); if (t.type === 'range') { b[t.dataset.k] = t.dataset.k === 'ride' ? -t.value : +t.value; if (t.dataset.k === 'ride') me.body.position.y = -b.ride * .01; else if (t.dataset.k === 'camber') refresh(); hand = Physics.handling(CARS[look], b); store(); } if (t.type === 'color') { b[t.dataset.k] = t.value; clearTimeout(ui.t); ui.t = setTimeout(() => { refresh(); store(); }, 60); } if (t.id === 'num' || t.id === 'plate') { b[t.id] = t.value.toUpperCase().replace(/[^A-Z0-9 -]/g, ''); clearTimeout(ui.t); ui.t = setTimeout(() => { refresh(); store(); }, 200); } });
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
      if (rw && hist.length) { rewind(dt); wasRew = true; chain = { pts: 0, mult: 1, t: 0, drift: 0, links: 0 }; zone = null; }
      else {
        if (wasRew) { wasRew = false; const h = hist[hist.length - 1]; if (h) { Object.assign(car, h); jump = h.jump && { ...h.jump }; stripF = h.sf; stripOn = h.so; } }
        acc = Math.min(acc + dt, .1); while (acc >= 1 / 120) { tick(1 / 120); acc -= 1 / 120; }
        histT += dt; if (histT > .05) { histT = 0; hist.push({ x: car.x, y: car.y, z: car.z, vx: car.vx, vz: car.vz, yaw: car.yaw, r: car.r, gear: car.gear, gy: car.gy, air: car.air, vy: car.vy, vyG: car.vyG, jump: car.stunt && jump ? { ...jump } : null, sf: stripF, so: stripOn, dir: 0, latch: 0, steer: car.steer, spin: 0, auto: 0, bite: 0, stunt: car.stunt, fr: car.fr, fp: car.fp, wr: car.wr, wp: car.wp, tr: car.tr }); if (hist.length > 240) hist.shift(); }
        if (!online) moveRivals(dt); moveProps(dt); wheelsFx(dt); events(dt);
      }
      me.body.rotation.z += (clamp(car.ay * .0065, -.075, .075) - me.body.rotation.z) * damp(9, dt); me.body.rotation.x += (clamp(-car.ax * .005, -.045, .06) - me.body.rotation.x) * damp(9, dt);
      if (!onRoad && !car.air) { const q = Math.hypot(car.x, car.z) * .7 + clock * car.speed * .25, k = clamp(car.speed / 22, 0, 1); me.body.rotation.z += Noise.wobble(q) * k * .016; me.body.rotation.x += Noise.wobble(q * 1.3 + 40) * k * .012; shake = Math.max(shake, k * .16); }
      lamps(inp.brake > .1 || inp.hand); hud(dt);
    }
    if (me) { pose(me, car.x, car.y, car.z, car.yaw, vis.pitch, vis.roll, mode === 'garage' ? -.32 : car.steer, vis.spin, vis.spinR); tumble(); me.g.visible = !(mode === 'drive' && camMode === 2 && !(car.air && car.stunt)); }
    if (W.night) { const s = Math.sin(car.yaw), k = Math.cos(car.yaw); spot.position.set(car.x + s * 2, car.y + .9, car.z + k * 2); spot.target.position.set(car.x + s * 22, car.y - .4 - Math.sin(vis.pitch) * 20, car.z + k * 22); }
    flairTick(dt); camera(dt); W.follow(car.x, car.y, car.z, dt); fx(dt); sound(); smoke.material.uniforms.h.value = Gfx.height();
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
    W.build(scene); effects(); flair(); const A = W.arch; A(scene, 0, 'SIDEWINDER COAST', '#ff4b2e', '#240700'); for (const z of ZONES) A(scene, z.a, 'DRIFT ZONE', '#0e3038'); for (const t of TRAPS) A(scene, t.i, 'SPEED TRAP', '#f2c21a', '#0e2a30');
    $('loadMsg').textContent = 'Rolling out the cars'; await new Promise(r => setTimeout(r, 20));
    makeRivals(); Gfx.init(renderer, scene, cam); W.onLook = () => { W.showAll(); lodN = 13; scene.updateMatrixWorld(true); Gfx.bakeSun(W.sunDir, [smoke, skid, rain, trail, sparkM, W.neon, ...rivals.map(r => r.o.g), ...(me ? [me.g] : [])]); }; setGfx(save.opt.gfx || (weak() ? 'low' : 'high'), true); addEventListener('resize', resize); garage(); snapCam = true; $('load').hidden = true; $('fps').hidden = !save.opt.fps; { const h = /^#room-([A-Za-z0-9]{4,8})$/.exec(location.hash); if (h) { friends(); if (save.opt.name) netGo(() => Net.join(h[1])); else { $('code').value = h[1].toUpperCase(); set('netmsg', 'Add your name, then press Join'); } } }
    if (window.__still) window.__game = { net: () => ({ on: Net.on, host: Net.host, code: Net.code, peers: Net.peers.size, online, mates: mates.map(m => [m.o.g.visible, +m.x.toFixed(1), +m.z.toFixed(1), m.tag.textContent]), st: online ? standings() : null, off: Net.clock, ping: Net.ping }), put: (x, z) => { car.x = x; car.z = z; }, set prog(v) { prog = v; }, putStrip, advance, start, garage, render: draw, setGfx, renderer, get car() { return car; }, inp, keys, tch, get me() { return me; }, get scene() { return scene; }, get cam() { return cam; }, info: () => renderer.info.render, state: () => ({ mode, prog, race, trial, chain, zone, rivals: rivals.map(r => [r.prog | 0, r.v | 0]), cr: save.cr }), putAt, orbit, setCam: v => { camMode = v; snapCam = true; } };
    if (!window.__still) requestAnimationFrame(t => { last = t; frame(t); });
  }
  const h = window.claude?.hot; if (h?.ready) h.ready(d => { adopt(d?.save); boot(); }); else { adopt(h?.data?.save); boot(); }
}
