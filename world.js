// The island: road spline, terrain, trees, town, sky and weather looks.
{
  const T = THREE, clamp = Physics.clamp, { merge, box } = Cars;
  const HW = 7, VERGE = 5, FINE = typeof matchMedia === 'function' && !matchMedia('(pointer:coarse)').matches ? 2 : 1, CELL = 10 / FINE, N = 252 * FINE, HALF = N * CELL / 2; // road half width, verge, terrain grid
  const lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  const fbm = (x, z) => noise(x, z) * .55 + noise(x * 2.1, z * 2.1) * .28 + noise(x * 4.3, z * 4.3) * .17;

  const LOOP = [[680,-100],[645,200],[690,480],[480,620],[330,470],[420,260],[300,120],[120,240],[160,480],[0,620],[-180,520],[-130,300],[-260,180],[-420,330],[-620,420],[-740,200],[-560,40],[-690,-150],[-600,-350],[-300,-480],[50,-430],[330,-530],[600,-400]];
  const PLAZA = { x: 0, z: -150, r: 72, y: 0 };

  function natural(x, z) {
    const r = Math.pow(Math.pow(Math.abs(x / 960), 3) + Math.pow(Math.abs(z / 840), 3), 1 / 3), land = ss(1.02, .74, r);
    const hills = Math.pow(fbm(x / 310 + 9, z / 310 + 4), 1.7) * 105;
    const up = ss(.98, .5, r) * lerp(1, .12, ss(330, 640, x)); return -9 + land * 14 + up * hills + (fbm(x / 46, z / 46) - .5) * 5 * land;
  }

  const W = { inst: [], HW, PLAZA, main: null, roads: [], samples: [], solids: new Map(), props: [] };
  const v3 = (x, y, z) => new T.Vector3(x, y, z);

  // ---- roads ----
  function sampleRoad(pts, closed, step) {
    const c = new T.CatmullRomCurve3(pts.map(p => v3(p[0], 0, p[1])), closed, 'centripetal'); c.arcLengthDivisions = 1200;
    const len = c.getLength(), n = Math.round(len / step), P = c.getSpacedPoints(n); if (closed) P.pop();
    return { closed, len, step: len / n, n: P.length, x: P.map(p => p.x), z: P.map(p => p.z), y: [], tx: [], tz: [], k: [], base: 0 };
  }
  function finish(r) {
    const at = i => r.closed ? (i + r.n) % r.n : clamp(i, 0, r.n - 1);
    r.at = at; r.slope = [];
    for (let i = 0; i < r.n; i++) { const a = at(i - 1), b = at(i + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = Math.hypot(dx, dz) || 1; r.tx[i] = dx / l; r.tz[i] = dz / l; r.slope[i] = (r.y[b] - r.y[a]) / l; }
    const raw = []; for (let i = 0; i < r.n; i++) { const a = at(i - 1), b = at(i + 1); raw[i] = (r.tz[a] * r.tx[b] - r.tx[a] * r.tz[b]) / (2 * r.step); } // + = left turn
    for (let i = 0; i < r.n; i++) { let s = 0; for (let j = -3; j <= 3; j++) s += raw[at(i + j)]; r.k[i] = s / 7; }
  }
  function buildRoads() {
    const m = W.main = sampleRoad(LOOP, true, 4);
    let y = m.x.map((x, i) => Math.max(natural(x, m.z[i]), 5));
    for (let p = 0; p < 3; p++) { const o = y.slice(), R = 13; let s = 0; for (let j = -R; j <= R; j++) s += o[(j + m.n) % m.n]; for (let i = 0; i < m.n; i++) { y[i] = s / (2 * R + 1); s += o[(i + R + 1) % m.n] - o[(i - R + m.n) % m.n]; } }
    m.y = y.map(v => Math.max(v, 4)); finish(m);
    const near = (x, z) => { let b = 0, d = 1e9; for (let i = 0; i < m.n; i++) { const q = (m.x[i] - x) ** 2 + (m.z[i] - z) ** 2; if (q < d) { d = q; b = i; } } return b; };
    const A = near(50, -430), B = near(-130, 300), py = PLAZA.y = (m.y[A] + m.y[B]) / 2;
    const side = (i, pts) => { const r = sampleRoad([[m.x[i], m.z[i]], ...pts], false, 4), n = r.n; r.y = r.x.map((_, j) => lerp(m.y[i], py, ss(.04, .8, j / n)) - .035); finish(r); return r; };
    W.roads = [m, side(A, [[30, -350], [5, -270], [0, -200]]), side(B, [[-85, 215], [-70, 90], [-25, -40], [0, -100]])];
    // Summit Pass climbs over the western ridge; the atoll is a circuit on its own sandy ring out at sea, with a link road
    const S0 = near(-690, -150), S1 = near(-260, 180), pass = sampleRoad([[m.x[S0], m.z[S0]], [-612, -196], [-520, -262], [-420, -300], [-318, -268], [-296, -190], [-372, -128], [-376, -52], [-286, -34], [-206, -46], [-186, 24], [-236, 100], [m.x[S1], m.z[S1]]], false, 4);
    pass.y = pass.x.map((_, j) => { const t = j / pass.n, h = ss(.03, .5, t) * ss(.97, .5, t); return lerp(m.y[S0], m.y[S1], ss(.04, .96, t)) + h * 44 - .035; }); finish(pass); pass.hill = 1; W.pass = pass; W.pass.ends = [S0, S1];
    const atoll = W.atoll = sampleRoad([[-420, 900], [-250, 862], [-60, 930], [120, 872], [330, 850], [510, 925], [545, 1050], [410, 1140], [262, 1075], [120, 1165], [-60, 1185], [-190, 1090], [-330, 1185], [-470, 1130], [-520, 1000]], true, 4); atoll.y = atoll.x.map((_, j) => 5 + Math.sin(j / atoll.n * Math.PI * 10) * .7); finish(atoll); atoll.isle = 1;
    { const C = near(0, 620); let k = 0, d = 1e9; for (let i = 0; i < atoll.n; i++) { const q = (atoll.x[i] + 60) ** 2 + (atoll.z[i] - 930) ** 2; if (q < d) { d = q; k = i; } } const l = sampleRoad([[m.x[C], m.z[C]], [-6, 700], [-40, 800], [atoll.x[k], atoll.z[k]]], false, 4); l.y = l.x.map((_, j) => lerp(m.y[C], atoll.y[k], ss(.05, .7, j / l.n)) - .035); finish(l); l.isle = 1; W.link = l; W.roads.push(pass, atoll, l); }
    let b = 0; for (const r of W.roads) { r.base = b; b += r.n; for (let i = 0; i < r.n; i++) W.samples.push([r, i]); }
  }

  // ---- Causeway: a dead-straight run west over the sea, a mega ramp, a gap, and a landing deck ----
  // f = metres along it from the loop, l = metres to the left
  const ST = W.strip = { x: 0, z: 0, y0: 0, Y: 11, hw: 9, L: 3200, ramp: 72, h: 15, gap: 110, B: 1400 };
  ST.b0 = ST.L + ST.ramp + ST.gap; ST.end = ST.b0 + ST.B; ST.gate = ST.end - 90;
  ST.y = f => lerp(ST.y0, ST.Y, ss(12, 170, f));
  W.onStrip = (x, z) => { const f = ST.x - x, l = ST.z - z; return f > 0 && f < ST.end + 9 && Math.abs(l) < ST.hw + 1 && (f <= ST.L + ST.ramp || f >= ST.b0) ? { f, l, y: ST.y(f) } : null; };
  const corridor = (x, z, w = 17) => x < ST.x - 9 && Math.abs(z - ST.z) < w;
  function placeStrip() { const m = W.main; let b = 0; for (let i = 0; i < m.n; i++) if (m.x[i] < m.x[b]) b = i; ST.i = b; ST.x = m.x[b]; ST.z = m.z[b]; ST.y0 = m.y[b] - .02; }

  // ---- nearest-road lookup, stamped into the terrain grid ----
  let near, dist; const cellOf = v => clamp(Math.round((v + HALF) / CELL), 0, N);
  function stamp() {
    near = new Int32Array((N + 1) * (N + 1)).fill(-1); dist = new Float32Array((N + 1) * (N + 1)).fill(1e9);
    W.samples.forEach(([r, i], q) => { const cx = cellOf(r.x[i]), cz = cellOf(r.z[i]); const K = 11 * FINE; for (let a = -K; a <= K; a++) for (let b = -K; b <= K; b++) { const X = cx + a, Z = cz + b; if (X < 0 || Z < 0 || X > N || Z > N) continue; const d = Math.hypot(X * CELL - HALF - r.x[i], Z * CELL - HALF - r.z[i]), k = Z * (N + 1) + X; if (d < dist[k]) { dist[k] = d; near[k] = q; } } });
  }
  // Position relative to the road. lat: + is left of travel
  function project(x, z) {
    const q = near[cellOf(z) * (N + 1) + cellOf(x)]; if (q < 0) return null;
    const [r, i0] = W.samples[q]; let b = i0, d = 1e9;
    for (let j = -4; j <= 4; j++) { const i = r.at(i0 + j), e = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (e < d) { d = e; b = i; } }
    const dx = x - r.x[b], dz = z - r.z[b], along = dx * r.tx[b] + dz * r.tz[b], lat = dx * r.tz[b] - dz * r.tx[b];
    if (!r.closed && (b === 0 || b === r.n - 1) && Math.abs(along) > 4) return null;
    return { r, i: b, lat, s: b * r.step + along, y: r.y[b] + r.slope[b] * clamp(along, -4, 4) };
  }
  let H; const gridH = (x, z) => { const u = clamp((x + HALF) / CELL, 0, N - .001), v = clamp((z + HALF) / CELL, 0, N - .001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * (N + 1) + i, a = H[k], b = H[k + 1], c = H[k + N + 1], d = H[k + N + 2]; return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g); };
  function ground(x, z) {
    const pd = Math.hypot(x - PLAZA.x, z - PLAZA.z); if (pd < PLAZA.r) { const k = W.rampsOn && rampAt(x, z); return { y: PLAZA.y + (k ? k.h : 0), road: true, p: null, ramp: k || undefined }; }
    const p = project(x, z), st = p && Math.abs(p.lat) < HW ? null : W.onStrip(x, z);
    if (st) { const k = W.rampsOn && rampAt(x, z); return { y: st.y + (k ? k.h : 0), road: true, p: null, strip: st, ramp: k || undefined }; }
    const g = gridH(x, z); let y = g, road = false;
    if (p) { const a = Math.abs(p.lat); if (a < HW) { y = p.y; road = true; } else if (a < HW + 4.6 && walk(p)) { y = p.y + .17 * clamp((a - HW) / .3, 0, 1); road = true; } else if (a < HW + VERGE) y = lerp(p.y, g, (a - HW) / VERGE); }
    if (pd < PLAZA.r + VERGE) y = Math.max(y, lerp(PLAZA.y, g, (pd - PLAZA.r) / VERGE));
    const k = W.rampsOn && rampAt(x, z); if (k) return { y: y + k.h, road: true, p, ramp: k };
    return { y, road, p };
  }

  function tex(w, h, f, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; }
  const speck = (x, w, h, n, a, lo = 0, hi = 255) => { for (let i = 0; i < n; i++) { const v = lo + Math.random() * (hi - lo) | 0; x.fillStyle = `rgba(${v},${v},${v},${a})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };

  function terrain(scene) {
    const V = N + 1, pos = new Float32Array(V * V * 3), col = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2); H = new Float32Array(V * V);
    const cap = new Float32Array(V * V).fill(1e9); // keep hillsides below the skidpad roads where they meet the loop
    for (const r of W.roads.slice(1)) for (let i = 0; i < r.n; i++) { const cx = cellOf(r.x[i]), cz = cellOf(r.z[i]); for (let a = -2 * FINE; a <= 2 * FINE; a++) for (let b = -2 * FINE; b <= 2 * FINE; b++) { const X = cx + a, Z = cz + b, k = Z * V + X; if (Math.hypot(X * CELL - HALF - r.x[i], Z * CELL - HALF - r.z[i]) < 18) cap[k] = Math.min(cap[k], r.y[i] - .45); } }
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const k = j * V + i, x = i * CELL - HALF, z = j * CELL - HALF; let h = natural(x, z);
      if (near[k] >= 0) { const [r, q] = W.samples[near[k]]; h = lerp(r.y[q] - .45, h, ss(22, 92, dist[k])); }
      if (x < ST.x - 6) { const f = ST.x - x, d = Math.abs(z - ST.z), k = ss(20, 75, d), y = ST.y(f) - .6; h = f < 95 ? lerp(y, h, k) : Math.min(h, lerp(y, Math.max(h, y), k)); }
      const pd = Math.hypot(x - PLAZA.x, z - PLAZA.z); if (pd < 170) h = lerp(PLAZA.y - .45, h, ss(PLAZA.r + 16, 165, pd));
      // ridged noise raises rocky hills in the wild areas, well clear of every road
      { const wild = near[k] < 0 ? 1 : ss(58, 108, dist[k]), away = ss(170, 250, pd), inl = ss(1.0, .7, Math.pow(Math.pow(Math.abs(x / 960), 3) + Math.pow(Math.abs(z / 840), 3), 1 / 3)); if (wild * away * inl > 0 && x > ST.x - 6) { let r = 0, a = 1, q = 1 / 190; for (let o = 0; o < 4; o++, a *= .48, q *= 2.1) { const n = 1 - Math.abs(2 * noise(x * q + 31 + o * 9, z * q + 17) - 1); r += a * n * n; } h += wild * away * inl * Math.max(0, r - .55) * 34; } }
      { const wild = near[k] < 0 ? 1 : ss(24, 60, dist[k]), away = ss(PLAZA.r + 20, PLAZA.r + 60, pd); if (FINE > 1 && h > 3 && x > ST.x - 6) h += wild * away * ((noise(x / 21, z / 21) - .5) * 1.5 + (noise(x / 9 + 5, z / 9) - .5) * .5); }
      h = Math.min(h, cap[k]); H[k] = h; pos.set([x, h, z], k * 3); uv.set([x / 9, z / 9], k * 2);
    }
    const c = new T.Color(), g1 = new T.Color('#6f8f3f'), g2 = new T.Color('#a9a552'), rock = new T.Color('#8a7666'), sand = new T.Color('#e6cf9c'), pine = new T.Color('#4d7038');
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const k = j * V + i, x = pos[k * 3], z = pos[k * 3 + 2], h = H[k], sl = Math.hypot((H[k + (i < N ? 1 : 0)] - H[k - (i ? 1 : 0)]) / (2 * CELL), (H[k + (j < N ? V : 0)] - H[k - (j ? V : 0)]) / (2 * CELL));
      c.copy(g1).lerp(g2, ss(.35, .7, noise(x / 60, z / 60))).lerp(pine, ss(18, 45, h) * .7).lerp(rock, ss(.42, .75, sl)).lerp(sand, ss(4.2, 2.2, h));
      const f = .9 + hash(i, j) * .18; col.set([c.r * f, c.g * f, c.b * f], k * 3);
    }
    W.grid = { H, col, HALF, CELL, N }; W.houses = [];
    const chunk = 42 * FINE, mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: tex(256, 256, (x, w, h) => { x.fillStyle = '#dcdcdc'; x.fillRect(0, 0, w, h); speck(x, w, h, 5200, .28, 110, 255); }, true) });
    Noise.surface(mat, 'ground'); W.lift(mat, 2, 16);
    const g0 = new T.BufferGeometry(); g0.setAttribute('position', new T.BufferAttribute(pos, 3)); const all = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * V + i; all.push(a, a + V, a + 1, a + 1, a + V, a + V + 1); } g0.setIndex(all); g0.computeVertexNormals(); const no = g0.attributes.normal.array;
    for (let cj = 0; cj < N; cj += chunk) for (let ci = 0; ci < N; ci += chunk) {
      const w = chunk + 1, P = new Float32Array(w * w * 3), Q = new Float32Array(w * w * 3), C = new Float32Array(w * w * 3), U = new Float32Array(w * w * 2), I = []; let hi = -99;
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const k = (cj + j) * V + ci + i, q = j * w + i; hi = Math.max(hi, H[k]); for (let e = 0; e < 3; e++) { P[q * 3 + e] = pos[k * 3 + e]; Q[q * 3 + e] = no[k * 3 + e]; C[q * 3 + e] = col[k * 3 + e]; } U[q * 2] = uv[k * 2]; U[q * 2 + 1] = uv[k * 2 + 1]; if (i < chunk && j < chunk) I.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); }
      if (hi < -6) continue;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(Q, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(I);
      const m = new T.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
    }
  }

  function strip(r, cols, i0 = 0, i1 = r.closed ? r.n : r.n - 1) { // cols: [offset, yFn, u]
    const P = [], U = [], I = [], n = cols.length;
    for (let i = i0; i <= i1; i++) { const q = r.at(i); for (const [o, f, u] of cols) { const x = r.x[q] + r.tz[q] * o, z = r.z[q] - r.tx[q] * o; P.push(x, f(r.y[q], x, z), z); U.push(u, i * r.step / 14); } }
    for (let i = 0; i < i1 - i0; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; I.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const nn = g.attributes.normal; if (nn.getY(0) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); }
    return g;
  }
  // Surfaces that lie flat on each other get a fixed depth order, so neither can flicker through at any distance
  const lift = W.lift = (m, f, u) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = u; return m; };
  let roadMats = [];
  function roadMesh(scene) {
    const asphalt = (x, w, h) => { const q = w / 512; x.fillStyle = '#5d5e60'; x.fillRect(0, 0, w, h); speck(x, w, h, 9000 * q * q, .16, 30, 170); for (const p of [.19, .34, .66, .81]) { const g = x.createLinearGradient(w * p - 34 * q, 0, w * p + 34 * q, 0); g.addColorStop(0, 'rgba(16,16,18,0)'); g.addColorStop(.5, 'rgba(16,16,18,.16)'); g.addColorStop(1, 'rgba(16,16,18,0)'); x.fillStyle = g; x.fillRect(w * p - 34 * q, 0, 68 * q, h); } };
    const rt = tex(1024, 1024, (x, w, h) => { asphalt(x, w, h); const worn = (c, X, Y, W2, H2) => { x.fillStyle = c; x.fillRect(X, Y, W2, H2); for (let i = 0; i < H2 * .9; i++) { x.fillStyle = `rgba(${88 + Math.random() * 12},${88 + Math.random() * 12},${90 + Math.random() * 12},.32)`; x.fillRect(X + Math.random() * W2, Y + Math.random() * H2, 1 + Math.random() * 3, 1 + Math.random() * 4); } }; worn('#c9c7be', w * .035, 0, 11, h); worn('#c9c7be', w * .965 - 11, 0, 11, h); worn('#c79a34', w / 2 - 14, 0, 9, h); worn('#c79a34', w / 2 + 5, 0, 9, h * .45); }, true);
    const mat = new T.MeshStandardMaterial({ map: rt, roughness: .92, metalness: 0 }), verge = new T.MeshStandardMaterial({ color: '#a8925f', roughness: 1 }); roadMats = [mat]; Noise.surface(mat, 'asphalt'); Noise.surface(verge, 'dirt'); lift(mat, -1, -8); lift(verge, 1, 8);
    W.roads.forEach((r, ri) => {
      const parts = 14, len = r.closed ? r.n : r.n - 1; for (let q = 0; q < parts; q++) { const a = Math.floor(len * q / parts), b = Math.floor(len * (q + 1) / parts); if (b - a < 2) continue;
        const g = strip(r, [[HW, y => y - ri * .012, 0], [0, y => y + .02 - ri * .012, .5], [-HW, y => y - ri * .012, 1]], a, b), m = new T.Mesh(g, mat); m.layers.set(1); m.receiveShadow = true; scene.add(m);
        for (const s of [1, -1]) { const e = strip(r, [[s * (HW - .05), y => y - .03 - ri * .02, 0], [s * (HW + VERGE + 1.5), (y, x, z) => gridH(x, z) - .1, 1]], a, b), v = new T.Mesh(e, verge); v.receiveShadow = true; scene.add(v); } }
    });
    const pg = new T.CircleGeometry(PLAZA.r + 3, 64); pg.rotateX(-Math.PI / 2); const pt = tex(1024, 1024, (x, w, h) => { asphalt(x, w, h); x.fillStyle = '#5b5e62'; x.fillRect(0, 0, w, h); speck(x, w, h, 26000, .2, 30, 180); x.lineWidth = 6; x.strokeStyle = '#eceae0'; for (const r of [470, 300, 110]) { x.setLineDash(r === 300 ? [40, 30] : []); x.beginPath(); x.arc(512, 512, r, 0, 7); x.stroke(); } x.strokeStyle = 'rgba(15,15,17,.35)'; x.lineWidth = 9; x.setLineDash([]); for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(512 + (Math.random() - .5) * 520, 512 + (Math.random() - .5) * 520, 50 + Math.random() * 130, Math.random() * 6, Math.random() * 6 + 2); x.stroke(); } });
    const pm = new T.MeshStandardMaterial({ map: pt, roughness: .92 }); roadMats.push(pm); lift(pm, -2, -16); Noise.surface(pm, 'asphalt'); const p = new T.Mesh(pg, pm); p.layers.set(1); p.position.set(PLAZA.x, PLAZA.y + .015, PLAZA.z); p.receiveShadow = true; scene.add(p);
  }

  // ---- scenery ----
  const solid = (x, z, r, h) => { const k = (x / 20 | 0) + ',' + (z / 20 | 0); (W.solids.get(k) || W.solids.set(k, []).get(k)).push([x, z, r, h || 9]); };
  W.hits = (x, z) => { const o = [], a = x / 20 | 0, b = z / 20 | 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = W.solids.get((a + i) + ',' + (b + j)); if (l) for (const s of l) if ((s[0] - x) ** 2 + (s[1] - z) ** 2 < (s[2] + 3) ** 2) o.push(s); } return o; };
  function instances(scene, geo, mat, list, size, shadow = true) { // split into tiles so off-screen ones are skipped
    const t = new Map(); for (const e of list) { const k = Math.floor(e.x / size) + ',' + Math.floor(e.z / size); (t.get(k) || t.set(k, []).get(k)).push(e); }
    const d = new T.Object3D(), c = new T.Color();
    for (const l of t.values()) { const m = new T.InstancedMesh(geo, mat, l.length); l.forEach((e, i) => { d.position.set(e.x, e.y, e.z); d.rotation.set(e.p || 0, e.r || 0, 0, 'YXZ'); d.scale.set(e.s || 1, e.h || e.s || 1, e.d || e.s || 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (e.c) m.setColorAt(i, c.set(e.c)); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); const hq = W.hq && W.hq.get(geo); if (hq) m.userData.hq = { geometry: hq[0], material: hq[1] }; { geo.boundingSphere || geo.computeBoundingSphere(); const big = geo.boundingSphere.radius * Math.max(...l.slice(0, 40).map(e => Math.max(e.s || 1, e.h || 0))); m.userData.far = hq ? 0 : big < .6 ? 130 : big < 1.7 ? 330 : big < 4 ? 520 : 0; W.inst.push(m); } scene.add(m); }
  }
  function blob(r, d, k, sx, sy) { const g = new T.IcosahedronGeometry(r, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + (hash(Math.round(p.getX(i) * 40) + k, Math.round(p.getZ(i) * 40 + p.getY(i) * 17)) - .5) * .34; p.setXYZ(i, p.getX(i) * f * sx, p.getY(i) * f * sy, p.getZ(i) * f * sx); } g.computeVertexNormals(); return g; }
  let lampMat, winMats = [], wallMaps;
  // Light you can see in the air: a cone that fades with distance and toward its edges
  const beamMat = W.beamMat = (color, a, len) => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false, uniforms: { c: { value: new T.Color(color) }, a: { value: a }, len: { value: len } }, vertexShader: `varying vec3 n,v;varying float k;uniform float len;void main(){vec4 p=vec4(position,1.);vec3 q=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;
#endif
k=clamp(-position.y/len,0.,1.);vec4 e=modelViewMatrix*p;v=-e.xyz;n=normalMatrix*q;gl_Position=projectionMatrix*e;}`, fragmentShader: 'varying vec3 n,v;varying float k;uniform vec3 c;uniform float a;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,a*pow(clamp(f,0.,1.),1.6)*pow(clamp(1.-k,0.,1.),1.5)*smoothstep(0.,.04,k)*smoothstep(1.,5.,length(v)));}' });
  function scenery(scene) {
    const m = W.main, veg = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true }); Noise.wind(veg, .0042);
    const cyl = (a, b, h, y, n = 6) => { const g = new T.CylinderGeometry(a, b, h, n); g.translate(0, y, 0); return g; }, cone = (r, h, y) => { const g = new T.ConeGeometry(r, h, 7); g.translate(0, y, 0); return g; };
    const pine = merge([[cyl(.16, .26, 2, 1), '#5d4532'], [cone(1.9, 3, 2.9), '#3a5f35'], [cone(1.5, 2.7, 4.5), '#436c3a'], [cone(1, 2.4, 6.1), '#4d7a41']]);
    const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
    const oak = merge([[cyl(.2, .34, 2.6, 1.3), '#6a4e38'], [at(blob(1.9, 1, 1, 1, .85), 0, 3.9, 0), '#6d8f3a'], [at(blob(1.35, 1, 5, 1, .85), 1.2, 3.3, .5), '#5f8234'], [at(blob(1.3, 1, 9, 1, .85), -1.1, 3.4, -.6), '#7a9a42']]);
    const palmParts = []; for (let i = 0; i < 6; i++) { const g = new T.CylinderGeometry(.13 - i * .008, .15 - i * .008, 1.25, 6); g.rotateZ(-.05 * i); g.translate(.03 * i * i, .6 + i * 1.18, 0); palmParts.push([g, i % 2 ? '#8d7355' : '#7d6549']); }
    for (let i = 0; i < 9; i++) { const g = new T.PlaneGeometry(.75, 3.3, 2, 5), p = g.attributes.position; for (let q = 0; q < p.count; q++) { const v = (p.getY(q) + 1.65) / 3.3, x = p.getX(q) * (1 - v * .75) * (v < .05 ? .4 : 1); p.setXYZ(q, x, Math.abs(x) * -.5 + v * 1.0 - v * v * 2.6, v * 3.1); } g.computeVertexNormals(); g.rotateY(i / 9 * 6.283 + .2); g.translate(.8, 7, 0); palmParts.push([g, i % 2 ? '#5f9440' : '#4f8238']); }
    W.trees = [pine, oak, veg]; const palm = merge(palmParts), lists = { pine: [], oak: [], palm: [], bush: [] };
    const bushG = merge([[at(blob(.9, 1, 3, 1, .7), 0, .4, 0), '#7b8f3f'], [at(blob(.6, 1, 8, 1, .7), .8, .3, .3), '#92a04c']]); if (W.leafy) W.leafy(pine, oak, palm, bushG);
    const clear = (x, z) => { const k = cellOf(z) * (N + 1) + cellOf(x); return Math.hypot(x - PLAZA.x, z - PLAZA.z) > PLAZA.r + 12 && dist[k] > 6 && !corridor(x, z); };
    const put = (l, x, z, s, r) => { lists[l].push({ x, z, y: gridH(x, z) - .15, s, r: rnd() * 6.28 }); if (r) solid(x, z, r); };
    const townI = i => { const [x, z] = [m.x[i], m.z[i]]; return z < -340 && x > -620 && x < 420; };
    W.town = townI;
    for (let i = 0; i < m.n; i += 2) { // roadside planting
      if (townI(i)) continue; const y = m.y[i];
      for (const s of [1, -1]) { if (rnd() < .42) continue; const o = s * (HW + 7 + rnd() * rnd() * 46), x = m.x[i] + m.tz[i] * o, z = m.z[i] - m.tx[i] * o, p = project(x, z); if (!p || Math.abs(p.lat) < HW + 6.5 || !clear(x, z)) continue; const h = gridH(x, z); if (h < 2.2) continue; const L = h < 9 ? (rnd() < .75 ? 'palm' : 'bush') : h > 24 ? 'pine' : rnd() < .5 ? 'oak' : rnd() < .5 ? 'pine' : 'bush'; put(L, x, z, .8 + rnd() * .6, L === 'bush' ? 0 : .35); }
    }
    for (let i = 0; i < 1500; i++) { const x = (rnd() - .5) * 1800, z = (rnd() - .5) * 1560, h = gridH(x, z), k = cellOf(z) * (N + 1) + cellOf(x); if (h < 3 || dist[k] < 26 || !clear(x, z) || fbm(x / 120, z / 120) < .45) continue; put(h > 20 ? 'pine' : 'oak', x, z, .9 + rnd() * .8, .4); }
    instances(scene, pine, veg, lists.pine, 260); instances(scene, oak, veg, lists.oak, 260);
    const pm = veg.clone(); pm.side = T.DoubleSide; Noise.wind(pm, .011); W.palm = [palm, pm]; instances(scene, palm, pm, lists.palm, 260);
    instances(scene, bushG, veg, lists.bush, 260, false);

    // town
    const wall = ['#f3e3c8', '#f0b7a0', '#a9d3cf', '#f4d58a', '#e98f76', '#dfe6e2'];
    const mk = () => tex(256, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }), wt = k => { const mp = tex(256, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = '#c9c2b6'; x.fillRect(i * 64 + 13, j * 64 + 9, 38, 46); x.fillStyle = '#32505c'; x.fillRect(i * 64 + 16, j * 64 + 12, 32, 40); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(i * 64 + 16, j * 64 + 12, 14, 40); } }, true), em = tex(256, 256, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (hash(i + k * 7, j + 3) > .45) { x.fillStyle = ['#ffd28a', '#ffc06a', '#ffe7bd'][(i + j) % 3]; x.fillRect(i * 64 + 16, j * 64 + 12, 32, 40); } }, true); wallMaps = wallMaps || Noise.fromDrawing(256, 256, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 214 + Math.random() * 41 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 3, 2); } for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = '#d2d2d2'; x.fillRect(i * 64 + 13, j * 64 + 9, 38, 46); x.fillStyle = '#222'; x.fillRect(i * 64 + 16, j * 64 + 12, 32, 40); x.fillStyle = '#bbb'; x.fillRect(i * 64 + 31, j * 64 + 12, 2, 40); } }, .9); return new T.MeshStandardMaterial({ ...wallMaps, normalScale: new T.Vector2(.9, .9), map: mp, emissiveMap: em, emissive: '#fff', emissiveIntensity: 0, roughness: .85 }); };
    winMats = [wt(1), wt(2), wt(3)]; const B = [[], [], []], roofs = [], awn = [], neon = [], signs = [[], [], []], blocks = [], NC = ['#ff2f92', '#1fd8ff', '#ffb02e', '#8d5bff', '#3dffb0'];
    for (let i = 0; i < m.n; i += 5) if (townI(i)) for (const s of [1, -1]) {
      const o = s * (22 + rnd() * 3), x = m.x[i] + m.tz[i] * o, z = m.z[i] - m.tx[i] * o, p = project(x, z); if (!p || Math.abs(p.lat) < 19 || !clear(x, z) || p.r !== m) continue; if (rnd() < .14) { put('palm', x, z, 1); continue; }
      const f = [2, 3, 4, 6][rnd() * rnd() * 4 | 0], h = f * 3.4, w = 15, y = gridH(x, z) - 1.5, r = Math.atan2(m.tx[i], m.tz[i]) + Math.PI / 2, c = wall[rnd() * 6 | 0]; B[rnd() * 3 | 0].push({ x, y, z, r, s: w, h: h + 1.5, d: 13, c });
      roofs.push({ x, y: y + h + 1.5, z, r, s: w + .7, h: .5, d: 13.7, c: '#b5624a' }); awn.push({ x: x - m.tz[i] * s * 7.2, y: y + 4.4, z: z + m.tx[i] * s * 7.2, r, s: w * .8, h: .16, d: 1.8, c: ['#ff4b2e', '#1f6f5c', '#f2c21a'][rnd() * 3 | 0] });
      blocks.push({ x, y: y + 1.5, z, r, f, c, s, q: rnd() });
      { const fx = -m.tz[i] * s, fz = m.tx[i] * s, c = NC[rnd() * 5 | 0], k = (rnd() - .5) * 9; neon.push({ x: x + fx * 7.05, y: y + h + 1.2, z: z + fz * 7.05, r, s: w + .3, h: .13, d: .13, c }, { x: x + fx * 8.15, y: y + 4.36, z: z + fz * 8.15, r, s: w * .8, h: .1, d: .1, c: NC[rnd() * 5 | 0] }); if (rnd() < .75) signs[rnd() * 3 | 0].push({ x: x + fx * 7.5 + m.tx[i] * k, y: y + 5.2, z: z + fz * 7.5 + m.tz[i] * k, r, s: .32, h: 5.4, d: 1.35 }); }
      W.houses.push([x, z]); for (const q of [-4, 4]) solid(x + m.tx[i] * q, z + m.tz[i] * q, 7, h + 2);
    }
    const bg = new T.BoxGeometry(1, 1, 1); bg.translate(0, .5, 0); const plain = Noise.surface(new T.MeshStandardMaterial({ roughness: .9 }), 'plain');
    const lo = W.townLo = new T.Group(); scene.add(lo); B.forEach((l, i) => l.length && instances(lo, bg, winMats[i], l, 300)); instances(lo, bg, plain, roofs, 300); instances(lo, bg, plain, awn, 300, false); if (Noise.HEAD) town(scene, blocks, bg);

    // neon: roof lines, shopfront tubes and hanging signs, lit at night
    { const g = W.neon = new T.Group(), hot = new T.Color(3.4, 3.4, 3.4); g.add = o => T.Group.prototype.add.call(g, o); instances(g, bg, new T.MeshBasicMaterial({ color: hot }), neon, 300, false);
      ['NOODLES', 'ARCADE', 'HOTEL'].forEach((t, i) => { const c = NC[i], mt = tex(128, 512, (x, w, h) => { x.fillStyle = '#0a0a12'; x.fillRect(0, 0, w, h); x.strokeStyle = c; x.lineWidth = 7; x.strokeRect(9, 9, w - 18, h - 18); x.fillStyle = NC[(i + 2) % 5]; x.font = '800 70px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; [...t].forEach((l, k) => x.fillText(l, w / 2, 44 + (k + .5) * (h - 88) / t.length)); }); if (signs[i].length) instances(g, bg, new T.MeshBasicMaterial({ map: mt, color: new T.Color(2.6, 2.6, 2.6) }), signs[i], 300, false); }); delete g.add; g.visible = false; scene.add(g); }

    // street lamps and guard rails
    lampMat = new T.MeshStandardMaterial({ color: '#fff', emissive: '#ffcf87', emissiveIntensity: 0 }); const posts = [], bulbs = [], glows = [];
    for (let i = 0; i < m.n; i += townI(i) ? 9 : 22) { const s = (i / 9 | 0) % 2 ? 1 : -1, o = s * (HW + 2.4), x = m.x[i] + m.tz[i] * o, z = m.z[i] - m.tx[i] * o, r = Math.atan2(-m.tz[i] * s, m.tx[i] * s); if (project(x, z).r !== m || (x < ST.x + 4 && Math.abs(z - ST.z) < 16)) continue; const y = gridH(x, z); posts.push({ x, y, z, r }); bulbs.push({ x, y, z, r }); glows.push(m.x[i] + m.tz[i] * (o - s * 2.1), y + 7, m.z[i] - m.tx[i] * (o - s * 2.1)); solid(x, z, .2); }
    instances(scene, merge([[cyl(.07, .1, 7.2, 3.6), '#4c5458'], [box(2.2, .08, .1, 0, 7.15, 0).translate(1, 0, 0), '#4c5458']]), plain0(), posts, 400, false); instances(scene, box(.7, .08, .22, 2, 7.08, 0), lampMat, bulbs, 400, false);
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(glows, 3)); W.glows = new T.Points(gg, new T.PointsMaterial({ map: tex(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.18, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }), color: '#ffc677', size: 6, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 })); W.glows.frustumCulled = false; scene.add(W.glows);
    { const cg = new T.ConeGeometry(3.4, 7, 48, 1, true); cg.translate(0, -3.5, 0); const cm = new T.InstancedMesh(cg, beamMat('#ffc677', .03, 7), glows.length / 3), d = new T.Matrix4(); for (let i = 0; i < glows.length / 3; i++) cm.setMatrixAt(i, d.makeTranslation(glows[i * 3], glows[i * 3 + 1], glows[i * 3 + 2])); cm.frustumCulled = false; cm.renderOrder = 4; cm.layers.set(1); W.cones = cm; cm.visible = false; scene.add(cm); }
    m.rail = [1, -1].map(() => new Uint8Array(m.n)); const seg = [];
    [1, -1].forEach((s, a) => { const want = i => { const x = m.x[i] + m.tz[i] * s * 30, z = m.z[i] - m.tx[i] * s * 30; return !townI(i) && ((m.k[i] * -s > .009) || gridH(x, z) < m.y[i] - 6); }; for (let i = 0; i < m.n; i++) { let w = 0; for (let j = -4; j <= 4; j++) if (want(m.at(i + j))) w = 1; if (w && W.roads.slice(1).some(r => !r.closed && [0, r.n - 1].some(e => Math.hypot(r.x[e] - m.x[i], r.z[e] - m.z[i]) < 30))) w = 0; if (Math.hypot(ST.x - m.x[i], ST.z - m.z[i]) < 26 && (m.tz[i] * s < 0)) w = 0; m.rail[a][i] = w; }
      for (let i = 0; i < m.n; i++) if (m.rail[a][i]) { const o = s * (HW + 2), x = m.x[i] + m.tz[i] * o, z = m.z[i] - m.tx[i] * o; seg.push({ x, y: ground(x, z).y, z, r: Math.atan2(m.tx[i], m.tz[i]), p: -Math.atan(m.slope[i]) }); } });
    // rails on the outside of bends and along drops on the pass and the atoll
    for (const r of [W.pass, W.atoll]) { r.rail = [1, -1].map(() => new Uint8Array(r.n)); [1, -1].forEach((s, a) => { const want = i => { const x = r.x[i] + r.tz[i] * s * 26, z = r.z[i] - r.tx[i] * s * 26; return r.k[i] * -s > .012 || r.hill && gridH(x, z) < r.y[i] - 5; }; for (let i = 0; i < r.n; i++) { let w = 0; for (let j = -4; j <= 4; j++) if (want(r.at(i + j))) w = 1; if (!r.closed && (i < 9 || i > r.n - 10)) w = 0; if (r === W.atoll && Math.hypot(W.link.x[W.link.n - 1] - r.x[i], W.link.z[W.link.n - 1] - r.z[i]) < 30) w = 0; r.rail[a][i] = w; if (w) { const o = s * (HW + 2), x = r.x[i] + r.tz[i] * o, z = r.z[i] - r.tx[i] * o; seg.push({ x, y: ground(x, z).y, z, r: Math.atan2(r.tx[i], r.tz[i]), p: -Math.atan(r.slope[i]) }); } } }); }
    const len = m.step * 1.06; instances(scene, merge([[box(.05, .3, len, 0, .62, 0), '#d5d9da'], [box(.07, .06, len, 0, .62, 0), '#9aa1a4'], [box(.1, .75, .1, 0, .3, 0), '#7b8286']]), new T.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .5 }), seg, 300, false);
  }
  const plain0 = () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .7 });

  // ---- High graphics town: framed windows, shopfronts, balconies, cornices, rooftop units ----
  function town(scene, blocks, unit) {
    const g = W.townHi = new T.Group(), M = o => Noise.surface(new T.MeshStandardMaterial(o), 'plaster'), wallM = M({ roughness: .9 }), trimM = M({ vertexColors: true, roughness: .75 }), frameM = lift(M({ vertexColors: true, roughness: .75 }), -2, -20), metal = Noise.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .5 }), 'plain'); g.visible = false; scene.add(g);
    const glass = lit => new T.MeshStandardMaterial({ color: '#0d161b', roughness: .06, metalness: .4, envMapIntensity: 1.4, emissive: lit || '#000', emissiveIntensity: 0 }), dark = glass(), warm = glass('#ffc27a'), cool = glass('#ffe9c9'), shop = glass('#ffd9a0'); for (const q of [dark, warm, cool, shop]) lift(q, -1, -10); lift(metal, -1, -14); W.townLit = [[warm, .9], [cool, .6], [shop, .62]];
    const win = merge([[box(1.5, .1, .2, 0, 1.02, .06), '#e9e5da'], [box(1.7, .12, .34, 0, -1.02, .12), '#d9d4c7'], [box(.1, 2, .16, -.73, 0, .05), '#e9e5da'], [box(.1, 2, .16, .73, 0, .05), '#e9e5da'], [box(.05, 1.95, .09, 0, 0, .01), '#3a3f42'], [box(1.4, .05, .09, 0, .25, .01), '#3a3f42']]), pane = box(1.42, 1.96, .04, 0, 0, 0);
    const shopF = merge([[box(6.4, .28, .5, 0, 3.05, .15), '#2a2f33'], [box(.14, 2.9, .22, -3.15, 1.5, .06), '#2a2f33'], [box(.14, 2.9, .22, 3.15, 1.5, .06), '#2a2f33'], [box(.08, 2.9, .14, -1.05, 1.5, .03), '#2a2f33'], [box(.08, 2.9, .14, 1.05, 1.5, .03), '#2a2f33'], [box(6.3, .35, .24, 0, .2, .05), '#5b5148'], [box(.05, .5, .1, .85, 1.35, .14), '#c9ccce']]), shopG = box(6.2, 2.6, .04, 0, 1.6, .03);
    const awnG = new T.BoxGeometry(6.6, .06, 1.5, 12, 1, 1); { const p = awnG.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { p.setY(i, p.getY(i) + 3.35 - (p.getZ(i) + .75) * .34); p.setZ(i, p.getZ(i) + .8); } awnG.computeVertexNormals(); const f = awnG.toNonIndexed(), q = f.attributes.position; const cc = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i += 3) { const mx = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3, v = Math.floor((mx + 3.3) / .55) % 2 ? 1 : .32; for (let e = 0; e < 3; e++) cc.set([v === 1 ? 1 : 1, v === 1 ? 1 : 1, v === 1 ? 1 : 1].map(k => k * (v === 1 ? .9 : .42)), (i + e) * 3); } f.setAttribute('color', new T.BufferAttribute(cc, 3)); awnG.copy(f); }
    const rail = [[box(3.4, .16, 1.15, 0, -1.2, .6), '#cfcabd'], [box(3.4, .05, .05, 0, -.15, 1.14), '#25292c']]; for (let i = 0; i <= 17; i++) rail.push([box(.025, .98, .025, -1.68 + i * .198, -.65, 1.14), '#25292c']); for (const s of [-1.68, 1.68]) { rail.push([box(.05, .05, 1.1, s, -.15, .6), '#25292c']); for (let i = 0; i < 5; i++) rail.push([box(.025, .98, .025, s, -.65, .15 + i * .22), '#25292c']); } const balc = merge(rail);
    const roofB = merge([[box(15.7, .32, 13.7, 0, .16, 0), '#d8d2c4'], [box(15.4, .22, 13.4, 0, -.12, 0), '#bdb6a7'], [box(15.2, .8, .25, 0, .65, 6.45), '#cfc8b9'], [box(15.2, .8, .25, 0, .65, -6.45), '#cfc8b9'], [box(.25, .8, 12.9, 7.5, .65, 0), '#cfc8b9'], [box(.25, .8, 12.9, -7.5, .65, 0), '#cfc8b9'], [box(15.3, .1, .4, 0, 1.08, 6.45), '#e6e1d5'], [box(15.3, .1, .4, 0, 1.08, -6.45), '#e6e1d5']]), belt = merge([[box(15.35, .24, 13.35, 0, 0, 0), '#d8d2c4']]), plinth = merge([[box(15.2, .9, 13.2, 0, .1, 0), '#7d766b']]);
    const cylG = new T.CylinderGeometry(.55, .55, .12, 20); cylG.translate(-.4, 1.02, 0); const ac = merge([[box(2.2, 1, 1.4, 0, .5, 0), '#aeb4b6'], [cylG, '#33383a'], [box(.9, .7, .05, .5, .5, .71), '#5a6062'], [box(.3, 1.8, .3, 1.8, .9, .3), '#8f9698']]);
    const L = { wall: [], roof: [], belt: [], plinth: [], win: [], dark: [], warm: [], cool: [], shopF: [], shopG: [], awn: [], balc: [], ac: [] }, aw = ['#9c3a2c', '#24584b', '#b98a2a', '#2f4a63', '#6b2f3c'];
    for (const b of blocks) {
      const k = Math.cos(b.r), n = Math.sin(b.r), H2 = b.f * 3.4, face = b.s > 0 ? 1 : -1, at = (lx, ly, lz, rot = 0, extra) => ({ x: b.x + k * lx + n * lz, y: b.y + ly, z: b.z - n * lx + k * lz, r: b.r + rot, ...extra });
      // which local side looks at the road
      const p = project(b.x, b.z), tx = -(p.r.tz[p.i]) * Math.sign(p.lat), tz = p.r.tx[p.i] * Math.sign(p.lat), fz = Math.sign(n * tx + k * tz) || 1, rf = fz > 0 ? 0 : Math.PI, soft = new T.Color(b.c).lerp(new T.Color('#c9bda9'), .45).multiplyScalar(.82);
      L.wall.push(at(0, -2, 0, 0, { s: 15, h: H2 + 2, d: 13, c: soft })); L.roof.push(at(0, H2, 0)); L.belt.push(at(0, 3.62, 0)); L.plinth.push(at(0, 0, 0)); if (b.f > 2) L.ac.push(at((b.q - .5) * 7, H2 + .3, (rnd() - .5) * 5, rnd() * 6));
      for (const e of [-3.65, 3.65]) { L.shopF.push(at(e * fz, .1, 6.5 * fz, rf)); L.shopG.push(at(e * fz, .1, 6.5 * fz, rf)); if (rnd() < .7) L.awn.push(at(e * fz, .1, 6.5 * fz, rf, { c: aw[rnd() * 5 | 0] })); }
      for (let fl = 1; fl < b.f; fl++) { const y = fl * 3.4 + 1.9, pick = q => (rnd() < .42 ? rnd() < .6 ? L.warm : L.cool : L.dark).push(q), put = q => { L.win.push(q); pick(q); };
        for (let c = 0; c < 5; c++) { const lx = -5.8 + c * 2.9; put(at(lx * fz, y, 6.53 * fz, rf)); put(at(lx * fz, y, -6.53 * fz, rf + Math.PI)); } for (let c = 0; c < 4; c++) { const lz = -4.6 + c * 3.07; put(at(7.53, y, lz, Math.PI / 2)); put(at(-7.53, y, lz, -Math.PI / 2)); }
        if (b.q > .35) for (const c of [-1, 1]) if ((fl + c + b.f) % 2 || b.q > .75) L.balc.push(at(c * 4.35 * fz, y, 6.5 * fz, rf)); }
    }
    const I = (geo, mat, l, sh = true) => l.length && instances(g, geo, mat, l, 260, sh); I(unit, wallM, L.wall); I(roofB, trimM, L.roof); I(belt, trimM, L.belt, false); I(plinth, trimM, L.plinth, false); I(win, frameM, L.win, false); I(pane, dark, L.dark, false); I(pane, warm, L.warm, false); I(pane, cool, L.cool, false); I(shopF, metal, L.shopF, false); I(shopG, shop, L.shopG, false); I(awnG, trimM, L.awn); I(balc, metal, L.balc); I(ac, metal, L.ac);
  }
  // Raised pavement with a kerb on both sides of the town road
  const walk = p => p && p.r === W.main && W.town && W.town(p.i) && !W.gapAt(p.i);
  W.gapAt = i => { const r = W.roads[1], m = W.main; return Math.hypot(r.x[0] - m.x[i], r.z[0] - m.z[i]) < 22; };
  function sidewalks(scene) {
    const m = W.main, pave = Noise.surface(new T.MeshStandardMaterial({ roughness: .92, side: T.DoubleSide, map: tex(512, 512, (x, w, h) => { x.fillStyle = '#a39d92'; x.fillRect(0, 0, w, h); speck(x, w, h, 9000, .16, 90, 220); for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { const v = 150 + Math.random() * 26 | 0; x.fillStyle = `rgba(${v},${v - 5},${v - 14},.35)`; x.fillRect(i * w / 4, j * h / 8, w / 4, h / 8); } x.strokeStyle = 'rgba(50,46,40,.7)'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * w / 4, 0); x.lineTo(i * w / 4, h); x.stroke(); } for (let j = 0; j <= 8; j++) { x.beginPath(); x.moveTo(0, j * h / 8); x.lineTo(w, j * h / 8); x.stroke(); } }, true) }), 'concrete'), kerb = Noise.surface(new T.MeshStandardMaterial({ color: '#b9b5ab', roughness: .85, side: T.DoubleSide }), 'concrete');
    let a = -1; const flush = e => { if (a < 0 || e - a < 3) return; for (let q = a; q < e; q += 40) { const b = Math.min(e, q + 40); for (const s of [1, -1]) for (const [c, mt] of [[[[s * (HW + .32), y => y + .16, 0], [s * (HW + 4.6), y => y + .19, 1], [s * (HW + 4.62), y => y - 1.2, 1.2]], pave], [[[s * HW, y => y - .02, 0], [s * HW, y => y + .13, .1], [s * (HW + .06), y => y + .165, .2], [s * (HW + .34), y => y + .165, .4]], kerb]]) { const o = new T.Mesh(strip(m, c, q, b), mt); o.receiveShadow = true; scene.add(o); } } };
    for (let i = 0; i < m.n; i++) { const w = W.town(i) && !W.gapAt(i); if (w && a < 0) a = i; if (!w && a >= 0) { flush(i - 1); a = -1; } } flush(m.n - 1);
  }

  // ---- roadside and street detail ----
  function details(scene) {
    const m = W.main, vc = (r = .7, me = .1) => Noise.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: me }), 'plain'), M = vc(), shiny = vc(.35, .4), cy = (a, b, h, x, y, z, n = 10) => { const g = new T.CylinderGeometry(a, b, h, n); g.translate(x, y, z); return g; };
    const spot = (i, o) => { const x = m.x[i] + m.tz[i] * o, z = m.z[i] - m.tx[i] * o, p = project(x, z); return p && p.r === m && Math.abs(p.lat) > Math.abs(o) - .8 && !W.onStrip(x, z) && !(x < ST.x + 8 && Math.abs(z - ST.z) < 26) && Math.hypot(x - PLAZA.x, z - PLAZA.z) > PLAZA.r + 8 && !W.gapAt(i) && !W.roads.slice(1).some(r => Math.hypot(r.x[0] - x, r.z[0] - z) < 24 || Math.hypot(r.x[r.n - 1] - x, r.z[r.n - 1] - z) < 24) ? { x, z, y: ground(x, z).y } : null; }, dir = i => Math.atan2(m.tx[i], m.tz[i]);
    const L = {}, put = (k, i, o, turn = 0, e) => { const p = spot(i, o); if (!p) return null; const q = { ...p, r: dir(i) + turn, ...e }; (L[k] = L[k] || []).push(q); return q; };
    // reflector posts, corner chevrons, distance boards, speed signs
    for (let i = 0; i < m.n; i += 6) if (!W.town(i)) for (const s of [1, -1]) if (!m.rail[s > 0 ? 0 : 1][i]) put('post', i, s * (HW + 1.7));
    for (let i = 0; i < m.n; i += 3) { const k = m.k[i], s = k > 0 ? -1 : 1; if (!W.town(i) && Math.abs(k) > .0125) put('chev' + (s > 0 ? 'A' : 'B'), i, s * (HW + 3.4)); }
    for (let i = 25; i < m.n; i += 90) if (!W.town(i)) { if (put('sign', i, -(HW + 3))) solid(m.x[i] - m.tz[i] * (HW + 3), m.z[i] + m.tx[i] * (HW + 3), .15); }
    // power line: crossarms, insulators, and wires that sag between poles
    const wires = []; let last = null; for (let i = 0; i < m.n; i += 12) { if (W.town(i)) { last = null; continue; } const q = put('pole', i, HW + 17); if (!q) { last = null; continue; } solid(q.x, q.z, .3); if (last && Math.hypot(last.x - q.x, last.z - q.z) < 70) for (const a of [-1.05, 0, 1.05]) { const w = (p, a) => [p.x + Math.cos(p.r) * a, p.y + 8.75, p.z - Math.sin(p.r) * a], A = w(last, a), B = w(q, a); for (let k = 0; k < 10; k++) for (const t of [k / 10, (k + 1) / 10]) wires.push(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 1.3 * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t); } last = q; }
    // field fences: posts with two rails, in runs
    for (let i = 0; i < m.n; i++) { if (W.town(i) || (i / 44 | 0) % 3 === 0) continue; put('fence', i, -(HW + 11)); }
    // town: planters, bins, hydrants, benches, bollards, parked cars, traffic lights, café tables
    for (let i = 0; i < m.n; i++) { if (!W.town(i)) continue; for (const s of [1, -1]) { const o = s * (HW + 3.6), t = s > 0 ? -Math.PI / 2 : Math.PI / 2, k = (i * 7 + (s > 0 ? 3 : 0)) % 24; if (k === 0) put('planter', i, o, t); if (k === 5) put('bench', i, o, t); if (k === 9) put('bin', i, o, t); if (k === 13) put('hydrant', i, s * (HW + .9), t); if (k === 17) put('cafe', i, s * (HW + 4.0), t); if (k === 21) put('box', i, o, t); if (i % 2) put('bollard', i, s * (HW + .62)); } }
    let tl = 0; for (let i = 0; i < m.n; i++) if (W.town(i) && ++tl % 46 === 20) for (const s of [1, -1]) { const q = put('light', i, s * (HW + .9), s > 0 ? 0 : Math.PI); if (q) solid(q.x, q.z, .15); }
    const G = {
      post: [[box(.1, .95, .05, 0, .47, 0), '#eceae2'], [box(.104, .16, .054, 0, .78, 0), '#17191b'], [box(.06, .1, .062, 0, .78, 0), '#ff5a1f']],
      pole: [[cy(.13, .19, 9.6, 0, 4.4, 0, 12), '#6b5540'], [box(2.6, .14, .12, 0, 8.45, 0), '#5d4a38'], [box(1.7, .12, .1, 0, 7.6, 0), '#5d4a38'], ...[-1.05, 0, 1.05].flatMap(x => [[cy(.05, .07, .13, x, 8.6, 0), '#8fb0a8'], [cy(.03, .05, .08, x, 8.72, 0), '#a9c6bf']]), [box(.05, 1.2, .05, .5, 8.0, 0, 0, 0, .9), '#4c5458'], [box(.05, 1.2, .05, -.5, 8.0, 0, 0, 0, -.9), '#4c5458'], [cy(.24, .24, .7, .42, 6.7, 0, 16), '#9aa3a6'], [cy(.05, .05, .2, .42, 7.12, 0), '#8fb0a8']],
      fence: [[box(.13, 1.25, .13, 0, .55, 0), '#7a6650'], ...[.42, .72, 1.02].map(y => [box(.045, .12, m.step + .06, .07, y, m.step / 2), '#8a7459'])],
      planter: [[box(1.5, .5, .6, 0, .25, 0), '#8d857a'], [box(1.58, .08, .68, 0, .5, 0), '#a39b8e'], [box(1.36, .04, .48, 0, .54, 0), '#3b2d20'], ...[-.5, -.17, .16, .5].flatMap((x, i) => [[blob(.23, 2, i, 1, 1.15).translate(x, .76, (i % 2 - .5) * .12), i % 2 ? '#4f7a33' : '#5f8a3a'], [blob(.06, 1, i, 1, 1).translate(x + .08, .99, .06), ['#ff4b7a', '#ffd23a', '#ffffff', '#ff7a2a'][i]]])],
      bench: [...[-.17, -.03, .11].map(z => [box(1.7, .04, .11, 0, .46, z), '#8a5f3a']), ...[.62, .78].map(y => [box(1.7, .11, .035, 0, y, -.27, -.2), '#8a5f3a']), ...[-.68, .68].flatMap(x => [[box(.05, .46, .05, x, .22, .1), '#22272a'], [box(.05, .9, .05, x, .43, -.24, -.12), '#22272a'], [box(.05, .04, .44, x, .43, -.06), '#22272a'], [box(.05, .035, .4, x, .66, -.05), '#22272a']])],
      bin: [[cy(.25, .21, .8, 0, .42, 0, 20), '#2c4a3f'], [cy(.28, .28, .07, 0, .85, 0, 20), '#1b2b26'], [cy(.12, .27, .1, 0, .93, 0, 20), '#1b2b26'], ...Array.from({ length: 12 }, (_, i) => [box(.025, .7, .02, Math.sin(i * .5236) * .245, .42, Math.cos(i * .5236) * .245), '#3a6153'])],
      hydrant: [[cy(.13, .15, .52, 0, .3, 0, 16), '#c12a1c'], [cy(.19, .19, .05, 0, .06, 0, 16), '#8e1c12'], [cy(.16, .16, .05, 0, .55, 0, 16), '#a3231a'], [cy(.05, .13, .12, 0, .63, 0, 16), '#c12a1c'], [cy(.035, .035, .05, 0, .71, 0, 6), '#d9b43a'], [box(.4, .11, .11, 0, .4, 0), '#a3231a'], [box(.12, .13, .3, 0, .38, .04), '#a3231a']],
      bollard: [[cy(.065, .075, .85, 0, .42, 0, 14), '#24292c'], [cy(.08, .08, .05, 0, .74, 0, 14), '#c9ccce'], [cy(.02, .07, .06, 0, .87, 0, 14), '#24292c']],
      box: [[box(.7, 1.1, .45, 0, .6, 0), '#58666a'], [box(.76, .06, .52, 0, 1.17, 0), '#475357'], [box(.02, .9, .02, 0, .6, .23), '#33403f'], [box(.05, .12, .03, .08, .62, .24), '#c9ccce'], [box(.5, .22, .01, 0, .95, .231), '#d9b43a']],
      cafe: [[cy(.36, .36, .03, 0, .74, 0, 24), '#e6e1d5'], [cy(.03, .03, .72, 0, .37, 0), '#22272a'], [cy(.2, .22, .03, 0, .03, 0, 20), '#22272a'], [cy(.022, .022, 2.3, 0, 1.2, 0), '#c9ccce'], (() => { const g = new T.ConeGeometry(1.25, .42, 8); g.translate(0, 2.4, 0); return [g, '#c8503a']; })(), ...[-1, 1].flatMap(s => [[box(.4, .04, .4, s * .72, .45, 0), '#8a5f3a'], [box(.035, .5, .4, s * .93, .7, 0), '#8a5f3a'], ...[-.17, .17].flatMap(z => [.55, .89].map(x => [box(.03, .45, .03, s * x, .22, z), '#22272a']))])],
      light: [[cy(.07, .1, 5.6, 0, 2.8, 0, 12), '#2b3033'], [box(.09, .09, 3.6, 0, 5.5, 0).rotateY(Math.PI / 2).translate(-1.7, 0, 0), '#2b3033'], ...[[-3.2, 5.05], [0.0, 3.2]].flatMap(([x, y]) => [[box(.34, .98, .22, x, y, -.12), '#15181a'], ...[['#ff2a1a', .3], ['#5a4310', 0], ['#0f3d22', -.3]].flatMap(([c, d]) => [[cy(.105, .105, .03, 0, 0, 0, 18).rotateX(Math.PI / 2).translate(x, y + d, -.24), c], [box(.24, .025, .13, x, y + d + .13, -.29), '#15181a']])])]
    };
    for (const k in G) if (L[k]) instances(scene, merge(G[k]), k === 'hydrant' || k === 'bollard' ? shiny : M, L[k], 220, !/post|bollard|hydrant|box/.test(k));
    const chev = f => tex(256, 256, (x, w, h) => { x.fillStyle = '#f3c51d'; x.fillRect(0, 0, w, h); x.strokeStyle = '#111'; x.lineWidth = 10; x.strokeRect(9, 9, w - 18, h - 18); x.lineWidth = 46; x.beginPath(); const d = f ? 1 : -1; x.moveTo(128 - d * 44, 40); x.lineTo(128 + d * 44, 128); x.lineTo(128 - d * 44, 216); x.stroke(); }), back = new T.MeshStandardMaterial({ color: '#7f888c', roughness: .5, metalness: .5 });
    const board = (list, t, w, h, y) => { if (!list) return; instances(scene, merge([[cy(.035, .035, y + h / 2, 0, (y + h / 2) / 2 - .1, .05), '#8b9296'], [box(w, h, .03, 0, y, .02), '#7f888c'], [box(w * .8, .04, .04, 0, y, .045), '#6d7579']]), shiny, list, 260, false); const g = new T.PlaneGeometry(w, h); g.rotateY(Math.PI); g.translate(0, y, -.004); instances(scene, g, new T.MeshStandardMaterial({ map: t, roughness: .45, emissive: '#fff', emissiveMap: t, emissiveIntensity: .1 }), list, 260, false); };
    board(L.chevA, chev(true), .85, .85, 1.35); board(L.chevB, chev(false), .85, .85, 1.35);
    board(L.sign, tex(512, 320, (x, w, h) => { x.fillStyle = '#0f5a4a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#f4f3ee'; x.lineWidth = 9; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#f4f3ee'; x.font = 'italic 800 78px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.fillText('SIDEWINDER', w / 2, 128); x.font = '700 58px "Barlow Condensed", Arial Narrow, sans-serif'; x.fillText('COAST ROAD', w / 2, 200); x.fillText('SCENIC ROUTE', w / 2, 268); }), 2.5, 1.55, 2.35);
    if (wires.length) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(wires, 3)); const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#1c2023', transparent: true, opacity: .75 })); W.wires = l; scene.add(l); }
    W.detailCount = Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]));
  }

  // Banner arch across the road
  W.arch = function (scene, i, label, color, ink = '#fff', at) {
    const m = W.main, g = new T.Group(), t = tex(1024, 128, (x, w, h) => { x.fillStyle = color; x.fillRect(0, 0, w, h); x.fillStyle = ink; x.font = 'italic 800 92px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.fillText(label, w / 2, 96); });
    const mm = new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#fff', emissiveIntensity: .25, roughness: .7 }), side = new T.MeshStandardMaterial({ color, roughness: .7 });
    side.color.set('#4a5054'); side.roughness = .5; side.metalness = .6; { const P = [], c = '#4a5054'; for (const y of [5.5, 7.7]) for (const z of [-.45, .45]) P.push([box(18.8, .1, .1, 0, y, z), c]); for (let i = 0; i < 16; i++) for (const z of [-.45, .45]) P.push([box(.06, 2.5, .06, -8.7 + i * 1.16, 6.6, z, 0, 0, i % 2 ? .48 : -.48), c]); for (const s of [1, -1]) P.push([box(1.1, .5, 1.1, s * 9.2, -.1, 0), '#8c8a84']); const tr = new T.Mesh(merge(P), Noise.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .6 }), 'plain')); tr.castShadow = true; g.add(tr); }
    const b = new T.Mesh(new T.BoxGeometry(12.6, 1.35, .3), [side, side, side, side, mm, mm]); b.position.z = -.62; b.position.y = 6.6; b.castShadow = true; g.add(b);
    for (const s of [1, -1]) { const p = new T.Mesh(new T.BoxGeometry(.55, 9, .55), side); p.position.set(s * 9.2, 2.6, 0); p.castShadow = true; p.scale.set(.75, 1, .75); g.add(p); if (!at) solid(m.x[i] + m.tz[i] * 9.2 * s, m.z[i] - m.tx[i] * 9.2 * s, .4); }
    if (at) { g.position.set(at.x, at.y, at.z); g.rotation.y = at.yaw; g.scale.x = 1.09; } else { g.position.set(m.x[i], m.y[i], m.z[i]); g.rotation.y = Math.atan2(m.tx[i], m.tz[i]); } scene.add(g); return g;
  };

  // ---- stunt ramps: rise along their length, sheer at the far end ----
  const RAMPS = W.ramps = []; W.rampsOn = false;
  const rise = (r, f) => r.h * Math.pow(clamp(f / r.len, 0, 1), 1.6);
  function rampAt(x, z) { for (const r of RAMPS) { const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > (r.len + 9) ** 2) continue; const f = dx * r.s + dz * r.k, l = dx * r.k - dz * r.s; if (f >= 0 && f <= r.len && Math.abs(l) <= r.w / 2) return { r, f, l, h: rise(r, f), slope: 1.6 * r.h / r.len * Math.pow(Math.max(f, .01) / r.len, .6) }; } return null; }
  function ramps(scene) {
    const m = W.main, add = (n, x, z, yaw, h, gold, big) => RAMPS.push({ n, x, z, yaw, s: Math.sin(yaw), k: Math.cos(yaw), len: h * 4.4, w: 4.4, h, gold, ...big }), on = (n, r, i, h, g) => add(n, r.x[i], r.z[i], Math.atan2(r.tx[i], r.tz[i]), h, g);
    on('Palm Gap', m, 100, 2.9, [45, 75, 105]); on('Ridge Drop', m, 768, 2.7, [50, 85, 115]); on('Town Hop', m, 1180, 2.9, [45, 75, 105]); on('Long Descent', m, 1260, 2.7, [45, 70, 100]); on('Homestretch', m, 1430, 3.1, [45, 80, 110]);
    on('Skidpad North', W.roads[1], 50, 2.9, [40, 70, 100]); on('Skidpad South', W.roads[2], 92, 2.9, [40, 70, 100]);
    add('Kicker East', PLAZA.x - 36, PLAZA.z - 32, Math.PI / 2, 2.3, [20, 34, 46]); add('Kicker West', PLAZA.x + 36, PLAZA.z + 32, -Math.PI / 2, 2.3, [20, 34, 46]);
    add('Leviathan Leap', ST.x - ST.L, ST.z, -Math.PI / 2, ST.h, [170, 280, 420], { mega: true, len: ST.ramp, w: 17.6 });
    const g = W.rampGroup = new T.Group(), t = tex(256, 512, (x, w, h) => { x.fillStyle = '#ff4b2e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff6e6'; x.lineWidth = 34; for (let i = 0; i < 4; i++) { const y = 90 + i * 128; x.beginPath(); x.moveTo(30, y + 40); x.lineTo(128, y - 40); x.lineTo(226, y + 40); x.stroke(); } x.fillStyle = '#0e3038'; x.fillRect(0, 0, 12, h); x.fillRect(w - 12, 0, 12, h); }, true), top = new T.MeshStandardMaterial({ map: t, roughness: .75, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .12, side: T.DoubleSide }), side = new T.MeshStandardMaterial({ color: '#0e3038', roughness: .8, side: T.DoubleSide });
    lift(top, -3, -24); for (const r of RAMPS) {
      const N = r.mega ? 40 : 14, P = [], U = [], I = [], Q = [], J = [];
      for (let i = 0; i <= N; i++) { const f = r.len * i / N; for (const s of [1, -1]) { const l = s * r.w / 2, x = r.x + r.s * f + r.k * l, z = r.z + r.k * f - r.s * l, b = ground(x, z).y, y = b + rise(r, f) + .03; P.push(x, y, z); U.push(s > 0 ? 0 : 1, i / N * (r.mega ? 3 : 1)); Q.push(x, y - .01, z, x, b - .3, z); } if (i < N) { const a = i * 2, c = i * 4; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); J.push(c, c + 1, c + 4, c + 1, c + 5, c + 4, c + 2, c + 6, c + 3, c + 3, c + 6, c + 7); } else { const c = i * 4; J.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); } }
      for (const [p, u, ix, mt] of [[P, U, I, top], [Q, null, J, side]]) { const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (u) e.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); e.setIndex(ix); e.computeVertexNormals(); const q = new T.Mesh(e, mt); q.castShadow = q.receiveShadow = true; g.add(q); }
    }
    g.visible = false; scene.add(g);
  }
  function causeway(scene) {
    const deckT = tex(512, 512, (x, w, h) => { x.fillStyle = '#5b5e63'; x.fillRect(0, 0, w, h); speck(x, w, h, 9000, .2, 30, 170); x.fillStyle = 'rgba(20,20,22,.14)'; for (const p of [.12, .22, .45, .55, .78, .88]) x.fillRect(w * p - 14, 0, 28, h); x.fillStyle = '#ff4b2e'; x.fillRect(4, 0, 12, h); x.fillRect(w - 16, 0, 12, h); x.fillStyle = '#eceae0'; for (const p of [1 / 3, 2 / 3]) x.fillRect(w * p - 5, 0, 10, h * .42); }, true);
    const deck = new T.MeshStandardMaterial({ map: deckT, roughness: .9 }), conc = Noise.surface(new T.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), 'concrete'); roadMats.push(deck); lift(deck, -1, -8); lift(conc, 1, 8); Noise.surface(deck, 'asphalt');
    const X = f => ST.x - f, Z = ST.z, hw = ST.hw;
    const run = (a, b) => { // one chunk of deck, walls, pillars
      const n = Math.max(1, Math.round((b - a) / (a < 200 ? 6 : 50))), P = [], U = [], I = []; for (let i = 0; i <= n; i++) { const f = a + (b - a) * i / n; for (const s of [1, -1]) { P.push(X(f), ST.y(f), Z - s * hw); U.push(s > 0 ? 0 : 1, f / 16); } if (i < n) { const q = i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); }
      const m = new T.Mesh(g, deck); m.layers.set(1); m.receiveShadow = true; scene.add(m);
      const parts = []; for (let i = 0; i < n; i++) { const f0 = a + (b - a) * i / n, f1 = a + (b - a) * (i + 1) / n, l = f1 - f0, y = ST.y((f0 + f1) / 2), t = Math.atan2(ST.y(f1) - ST.y(f0), l), cx = X((f0 + f1) / 2); if (f1 < 16) continue;
        for (const s of [1, -1]) { parts.push([box(l + .02, .85, .4, cx, y + .4, Z - s * (hw + .25), 0, 0, -t), '#d9dcd8'], [box(l, .14, .5, cx, y + .9, Z - s * (hw + .25), 0, 0, -t), Math.round(f0 / 50) % 2 ? '#ff4b2e' : '#fff6e6']); }
        if (f0 > 110) parts.push([box(l + .02, 1.5, hw * 2 + .7, cx, y - .82, Z), '#a9b0ae']); }
      for (let f = Math.ceil(a / 50) * 50; f < b; f += 50) if (f > 150) parts.push([box(2.2, 20, 12, X(f), ST.Y - 11.5, Z), '#8f9896']);
      if (parts.length) { const w = new T.Mesh(merge(parts), conc); w.receiveShadow = true; scene.add(w); }
    };
    for (let f = 5; f < ST.L + ST.ramp - .5; f += 200) run(f, Math.min(f + 200, ST.L + ST.ramp)); for (let f = ST.b0; f < ST.end; f += 200) run(f, Math.min(f + 200, ST.end));
    // end wall, lamps, landing island
    const tail = new T.Mesh(merge([[box(.6, 1.6, hw * 2 + 1, X(ST.end + .3), ST.Y + .7, Z), '#ff4b2e']]), conc); scene.add(tail);
    const posts = [], bulbs = [], gl = []; for (let f = 60; f < ST.end; f += 60) { if (f > ST.L - 20 && f < ST.b0 + 10) continue; for (const s of [1, -1]) { const e = { x: X(f), y: ST.y(f), z: Z - s * (hw + .6), r: s > 0 ? -Math.PI / 2 : Math.PI / 2 }; posts.push(e); bulbs.push(e); gl.push(X(f), ST.y(f) + 7, Z - s * (hw - 1.5)); } }
    const pole = new T.CylinderGeometry(.08, .12, 7.2, 6); pole.translate(0, 3.6, 0); instances(scene, merge([[pole, '#4c5458'], [box(2.2, .08, .1, 1, 7.15, 0), '#4c5458']]), plain0(), posts, 500, false); instances(scene, box(.7, .08, .22, 2, 7.08, 0), lampMat, bulbs, 500, false);
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gl, 3)); const gp = new T.Points(gg, W.glows.material); gp.frustumCulled = false; scene.add(gp);
    const mid = ST.b0 + ST.B / 2 + 20, isl = new T.CylinderGeometry(1, 1.12, 1, 48, 1), ip = isl.attributes.position; for (let i = 0; i < ip.count; i++) { const k = 1 + (hash(Math.round(ip.getX(i) * 9), Math.round(ip.getZ(i) * 9)) - .5) * .12; ip.setX(i, ip.getX(i) * k); ip.setZ(i, ip.getZ(i) * k); } isl.computeVertexNormals();
    for (const [r, y, h, c] of [[1, 1.6, 6, '#e6cf9c'], [.9, 4, 6, '#a9a552'], [.78, 7, 6, '#7f9a45']]) { const q = new T.Mesh(isl, Noise.surface(new T.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }), 'ground')); q.position.set(X(mid), y - h / 2, Z); q.scale.set((ST.B / 2 + 30) * r, h, 130 * r); q.receiveShadow = true; scene.add(q); }
    const pl = []; for (let i = 0; i < 150; i++) { const a = rnd() * 6.283, q = .3 + rnd() * .4, x = X(mid) + Math.cos(a) * (ST.B / 2) * q * 1.1, z = Z + Math.sin(a) * 130 * q; if (Math.abs(z - Z) < 17) continue; pl.push({ x, y: 6.9, z, s: .9 + rnd() * .5, r: rnd() * 6.28 }); } instances(scene, W.palm[0], W.palm[1], pl, 400);
    const sign = (f, t, c, ink) => W.arch(scene, 0, t, c, ink, { x: X(f), y: ST.y(f), z: Z, yaw: -Math.PI / 2 });
    sign(26, 'FLAT OUT  2 MILES', '#ff4b2e', '#240700'); sign(ST.L - 1609, 'JUMP  1 MILE', '#0e3038'); sign(ST.L - 805, 'JUMP  1/2 MILE', '#0e3038'); sign(ST.L - 140, 'SPEED TRAP', '#f2c21a', '#0e2a30'); sign(ST.gate, 'BACK TO START', '#0e3038');
  }
  W.setRamps = v => { W.rampsOn = v; W.rampGroup.visible = v; };

  // Things you can knock over
  function props(scene) {
    const add = (k, x, z) => W.props.push({ k, x, z, y: ground(x, z).y, vx: 0, vy: 0, vz: 0, rx: 0, ry: rnd() * 6, live: false, t: 0, x0: x, z0: z });
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; add(0, PLAZA.x + Math.cos(a) * 22, PLAZA.z + Math.sin(a) * 22); }
    for (let i = 0; i < 12; i++) add(1, PLAZA.x + 45 + (i % 4) * 1.3, PLAZA.z + 20 + (i / 4 | 0) * 1.3);
    const m = W.main; for (let q = 0; q < 26; q++) { const i = (q * 57 + 30) % m.n, s = q % 2 ? 1 : -1; if (m.rail[s > 0 ? 0 : 1][i]) continue; for (let e = 0; e < 3; e++) { const j = m.at(i + e), o = s * (HW + 1.1); add(q % 3 ? 0 : 1, m.x[j] + m.tz[j] * o, m.z[j] - m.tx[j] * o); } }
    const cn = new T.ConeGeometry(.2, .7, 12); cn.translate(0, .38, 0); const bd = new T.CylinderGeometry(.125, .165, .16, 12); bd.translate(0, .36, 0);
    const G = [merge([[cn, '#ff5a1f'], [bd, '#fff'], [box(.52, .05, .52, 0, .03, 0), '#ff5a1f']]), merge([[box(1, 1, 1, 0, .5, 0), '#b98a52'], [box(1.04, .12, 1.04, 0, .1, 0), '#8f673a'], [box(1.04, .12, 1.04, 0, .9, 0), '#8f673a']])];
    W.propMesh = G.map((g, k) => { const me = new T.InstancedMesh(g, plain0(), W.props.filter(p => p.k === k).length); me.castShadow = true; me.frustumCulled = false; scene.add(me); return me; });
    const c = [0, 0]; W.props.forEach(p => { p.i = c[p.k]++; W.setProp(p); });
  }
  const dm = new T.Object3D(); W.setProp = p => { dm.position.set(p.x, p.y, p.z); dm.rotation.set(p.rx, p.ry, 0); dm.updateMatrix(); W.propMesh[p.k].setMatrixAt(p.i, dm.matrix); W.propMesh[p.k].instanceMatrix.needsUpdate = true; };

  // ---- sky, sun, weather ----
  const TIMES = {
    golden: { top: '#3a719f', mid: '#e9bf96', low: '#f3a878', sun: [-.62, .3, .62], sc: '#ffcf9f', si: 5.4, hs: '#a4bdd6', hg: '#75614c', hi: 1.15, fog: '#dcb59b', sea: '#2f7f92', fd: .00075, exp: 1.0 },
    day: { top: '#2f86d6', mid: '#a9dcf2', low: '#dff1f2', sun: [-.45, .75, .4], sc: '#fff3e0', si: 5, hs: '#b4d2ea', hg: '#7d7a5c', hi: 1.05, fog: '#c9e6ee', sea: '#1ea0b8', fd: .0006, exp: 1 },
    night: { top: '#071326', mid: '#1c3a5c', low: '#4a4a72', sun: [-.45, .55, .5], sc: '#9dbcff', si: .75, hs: '#4d6a9a', hg: '#1c2230', hi: 1.5, fog: '#1b2c47', sea: '#0f3048', fd: .001, exp: 1.6, night: 1 }
  };
  let sky, skyBake, cube, sun, hemi, sea;
  function atmosphere(scene) {
    const u = { top: { value: new T.Color() }, mid: { value: new T.Color() }, low: { value: new T.Color() }, sc: { value: new T.Color() }, sd: { value: v3(0, 1, 0) }, night: { value: 0 }, rain: { value: 0 } };
    // The sky is baked once per look into a high dynamic range cube map (a generated HDRI), with ray-marched clouds
    u.uN = Noise.U.uN; u.steps = { value: 26 };
    const VS = 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position*500.,1.);gl_Position.z=0.;}';
    skyBake = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false, uniforms: u, vertexShader: VS, fragmentShader: `varying vec3 d;uniform vec3 top,mid,low,sc,sd;uniform float night,rain,steps;uniform sampler2D uN;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float dens(vec3 p){float y=clamp((p.y-1.5)/.6,0.,1.);vec2 q=p.xz;float c=texture2D(uN,q*.031).r*.62+texture2D(uN,q*.093+.3).g*.27+texture2D(uN,q*.29+y*.05).r*.13;float cov=mix(.575,.33,rain);float prof=smoothstep(0.,.16,y)*smoothstep(1.,.35,y);c=(c-cov)*4.2*prof;return clamp(c-(texture2D(uN,q*.83+y*.21).g-.3)*.38,0.,1.);}
void main(){vec3 v=normalize(d),L=normalize(sd);float y=max(v.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.16,y));c=mix(c,top,smoothstep(.08,.65,y));float s=max(dot(v,L),0.);
c+=sc*(pow(s,6.)*.2+pow(s,50.)*.55+pow(s,700.)*3.)*(1.-rain)*(1.-night*.75);
if(night>.5){vec2 g=floor(v.xz/(y+.4)*330.);float r=h(g);c+=step(.9984,r)*(1.-rain)*smoothstep(.05,.3,y)*(.5+3.*fract(r*917.))*vec3(.9,.95,1.1);}
if(v.y>.015){float t0=1.5/v.y,t1=min(2.1/v.y,t0+7.),st=(t1-t0)/steps,T=1.;vec3 acc=vec3(0.);float t=t0+st*h(gl_FragCoord.xy);
float g=.6,ph=.35+.9*(1.-g*g)/pow(1.+g*g-2.*g*s,1.5)*.25;vec3 sunL=sc*(1.-rain*.8)*mix(2.3,.5,night),amb=mix(mid,top,.35)*mix(.95,.6,rain)+.06*(1.-night);
for(float i=0.;i<steps;i++){vec3 p=v*t;float e=dens(p);if(e>.005){float sh=dens(p+L*.16)+dens(p+L*.4)*1.4+dens(p+L*.8)*1.6;float bl=exp(-sh*1.5),pw=1.-exp(-e*3.);vec3 li=sunL*bl*ph*(.45+.55*pw)+amb*(.55+.45*clamp((p.y-1.5)/.6,0.,1.));float a=1.-exp(-e*st*12.);acc+=T*a*li;T*=1.-a;if(T<.02)break;}t+=st;}
float f=smoothstep(.015,.13,v.y);c=mix(c,c*T+acc,f);}
gl_FragColor=vec4(max(c,0.),1.);}` })); skyBake.frustumCulled = false;
    sky = new T.Mesh(new T.SphereGeometry(1, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { m: { value: null }, sd: u.sd, sc: u.sc, disc: { value: 1 }, hz: { value: new T.Color() } }, vertexShader: VS, fragmentShader: `varying vec3 d;uniform samplerCube m;uniform vec3 sd,sc,hz;uniform float disc;void main(){vec3 v=normalize(d);vec3 c=textureCube(m,vec3(v.x,max(v.y,.004),v.z)).rgb;c=mix(hz,c,smoothstep(-.004,.075,v.y));float s=dot(v,normalize(sd));c+=sc*smoothstep(.99955,.9998,s)*disc;gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
    hemi = new T.HemisphereLight(); scene.add(hemi); sun = new T.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.set(2048 * FINE, 2048 * FINE); const c = sun.shadow.camera; c.left = c.bottom = -48; c.right = c.top = 48; c.near = 10; c.far = 420; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; scene.add(sun, sun.target);
    const sg = new T.PlaneGeometry(18000, 18000); sg.rotateX(-Math.PI / 2); sea = new T.Mesh(sg, new T.MeshStandardMaterial({ roughness: .14, metalness: .25 })); Noise.surface(sea.material, 'sea'); sea.layers.set(1); sea.position.y = .4; scene.add(sea);
    scene.fog = new T.FogExp2('#fff', .0007);
  }
  W.setLook = function (scene, renderer, time, rain) {
    const t = TIMES[time], u = skyBake.material.uniforms, grey = new T.Color(t.night ? '#1a2434' : '#8d9ba3'), mixc = (c, k) => new T.Color(c).lerp(grey, rain ? k : 0);
    u.top.value.copy(mixc(t.top, .8)); u.mid.value.copy(mixc(t.mid, .75)); u.low.value.copy(mixc(t.low, .75)); u.sc.value.set(t.sc); u.sd.value.set(...t.sun).normalize(); u.night.value = t.night || 0; u.rain.value = rain ? 1 : 0;
    scene.fog.color.copy(mixc(t.fog, .75)); scene.fog.density = t.fd * (rain ? 2 : 1);
    W.sunDir = u.sd.value.clone(); sun.color.set(t.sc); sun.intensity = t.si * (rain ? .35 : 1); hemi.color.set(t.hs); hemi.groundColor.set(t.hg); hemi.intensity = t.hi * (rain ? 1.25 : 1);
    sea.material.color.copy(mixc(t.sea, .4)); renderer.toneMappingExposure = t.exp; W.night = !!t.night; W.rain = rain; Noise.U.uWet.value = rain ? 1 : 0;
    for (const m of roadMats) { m.roughness = rain ? .42 : .92; m.metalness = rain ? .1 : 0; m.color.set(rain ? '#8d9196' : '#ffffff'); }
    for (const m of winMats) m.emissiveIntensity = t.night ? .95 : time === 'golden' ? .18 : 0; for (const m of [...winMats, lampMat]) if (m.userData.low) m.userData.low.emissiveIntensity = m === lampMat ? (t.night ? 3 : 0) : m.emissiveIntensity; lampMat.emissiveIntensity = t.night ? 3 : 0; W.glows.material.opacity = t.night ? (W.low ? .55 : 0) : 0;
    sky.material.uniforms.hz.value.copy(scene.fog.color); W.neon.visible = !!t.night;
    Noise.U.uSun.value.copy(W.sunDir); Noise.U.uAmbS.value.copy(u.mid.value).lerp(u.top.value, .45).multiplyScalar(t.night ? 1.1 : .95); Noise.U.uAmbG.value.copy(mixc(t.hg, .4)).multiplyScalar(t.night ? .4 : .7); Noise.U.uSunC.value.set(t.sc).multiplyScalar(sun.intensity * .32); W.time = time;
    if (W.townLit) for (const [m, v] of W.townLit) m.emissiveIntensity = t.night ? v : time === 'golden' ? v * .12 : rain ? v * .2 : 0;
    if (!W.low) scene.fog.density *= .55;
    if (W.low) scene.fog.density = Math.max(scene.fog.density, .0021);
    { const n = W.skySize || 768; if (cube) cube.dispose(); cube = new T.WebGLCubeRenderTarget(n, { type: T.HalfFloatType, generateMipmaps: false }); u.steps.value = W.low ? 12 : 26; const bs = new T.Scene(); bs.add(skyBake); const cc = new T.CubeCamera(.1, 1000, cube), tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; cc.update(renderer, bs); renderer.toneMapping = tm; sky.material.uniforms.m.value = cube.texture; sky.material.uniforms.disc.value = rain ? 0 : t.night ? 3 : 26; }
    // image-based lighting: filter that same HDR sky (with a dark ground, without the sun disc) for reflections
    const es = new T.Scene(), s2 = skyBake; es.add(s2); const fl = new T.Mesh(new T.CircleGeometry(400, 24), new T.MeshBasicMaterial({ color: mixc(t.hg, .4).multiplyScalar(t.night ? .4 : .7), depthTest: false })); fl.rotation.x = -Math.PI / 2; fl.position.y = -14; fl.renderOrder = 5; es.add(fl);
    const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(es, 0, .1, 1000); if (W.env) W.env.dispose(); W.env = rt; scene.environment = rt.texture; pm.dispose(); if (W.onLook) W.onLook();
  };
  W.follow = (x, y, z, dt) => { sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(W.sunDir, 200); Noise.U.uT.value += dt; };
  // Skip tiny things far away, and draw distant trees with the simple model
  W.lod = function (x, z, hi, ultra) { const k = ultra ? 1.7 : hi ? 1 : .8, tree = ultra ? 620 : 165; for (const m of W.inst) { const s = m.boundingSphere, d = Math.hypot(s.center.x - x, s.center.z - z) - s.radius, u = m.userData; if (u.far) m.visible = d < u.far * k; if (hi && u.hq && u.lo) { const p = d < tree ? u.hq : u.lo; if (m.geometry !== p.geometry) { m.geometry = p.geometry; m.material = ultra ? p.material : Noise.mid(p.material); } } } };
  W.showAll = () => { for (const m of W.inst) m.visible = true; };
  W.shadowQuality = (size, soft) => { sun.shadow.radius = soft; if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } };
  W.shadows = on => { sun.castShadow = on; }; Object.defineProperty(W, 'sea', { get: () => sea });

  // Speed each part of the loop can carry, for rival drivers
  function speeds() { const m = W.main, v = m.k.map(k => Math.min(75, Math.sqrt(10.5 / Math.max(Math.abs(k), .0012)))); for (let p = 0; p < 2; p++) for (let i = m.n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[m.at(i + 1)] ** 2 + 2 * 8 * m.step)); m.v = v; }

  W.build = function (scene) { W.mirrorOff = []; Noise.bake(); buildRoads(); placeStrip(); stamp(); terrain(scene); roadMesh(scene); atmosphere(scene); scenery(scene); props(scene); ramps(scene); causeway(scene); if (Noise.HEAD) sidewalks(scene); details(scene); if (W.nature) { W.nature.groundMaps(); W.rocks(scene, instances, solid); W.nature.grass(scene, matchMedia('(pointer:coarse)').matches); } speeds(); planting(scene); if (W.makeCourses) W.makeCourses(); };
  // Trees along the pass, palms on the atoll
  function planting(scene) {
    const [pine, oak, veg] = W.trees, P = [], O = [], L = []; for (const r of [W.pass, W.atoll, W.link]) for (let i = 3; i < r.n - 3; i += r.hill ? 1 : 3) for (const s of [1, -1]) { if (rnd() < (r.hill ? .5 : .45)) continue; const o = s * (HW + 7.5 + rnd() * rnd() * (r.hill ? 60 : 26)), x = r.x[i] + r.tz[i] * o, z = r.z[i] - r.tx[i] * o, p = project(x, z), h = gridH(x, z); if (!p || Math.abs(p.lat) < HW + 6.5 || h < 2.6 || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 12) continue; const e = { x, y: h - .15, z, s: .8 + rnd() * .7, r: rnd() * 6.28 }; (r.isle && h < 9 ? L : rnd() < .8 ? P : O).push(e); solid(x, z, .35); }
    instances(scene, pine, veg, P, 260); instances(scene, oak, veg, O, 260); instances(scene, W.palm[0], W.palm[1], L, 260);
  }
  Object.assign(W, { ground, project, gridH, lerp, ss, sampleRoad, finish }); window.World = W;
}
