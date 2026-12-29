// Planes: specs, models, a forgiving flight model, and the air race courses.
{
  const T = THREE, clamp = Physics.clamp, W = World, { merge, box } = Cars;
  // speeds in m/s. turn: how fast it carves, agile: how fast it rolls and pitches
  const PLANES = {
    gull: { name: 'Gull 180', kind: 'Bush trainer', price: 0, cruise: 50, max: 70, boost: 92, turn: 1.0, agile: 1.0, land: .8, paint: '#ff4b2e', paint2: '#f4f3ee', span: 10.4, len: 7.6 },
    dragonfly: { name: 'Dragonfly', kind: 'Stunt biplane', price: 9000, cruise: 48, max: 68, boost: 94, turn: 1.42, agile: 1.5, land: .9, paint: '#f2c21a', paint2: '#1f6f5c', span: 8.2, len: 6.6 },
    harrow: { name: 'Harrow R1', kind: 'Air racer', price: 22000, cruise: 66, max: 94, boost: 122, turn: 1.18, agile: 1.3, land: .7, paint: '#2457d6', paint2: '#f2c21a', span: 8.6, len: 8.0 },
    comet: { name: 'Twin Comet', kind: 'Twin-engine racer', price: 38000, cruise: 72, max: 104, boost: 134, turn: 1.02, agile: .95, land: .7, paint: '#9aa3a8', paint2: '#c4122f', span: 12, len: 10 },
    javelin: { name: 'Javelin J4', kind: 'Light jet', price: 75000, cruise: 88, max: 128, boost: 164, turn: 1.12, agile: 1.25, land: .6, jet: 1, paint: '#f4f3ee', paint2: '#2457d6', span: 8.8, len: 11.4 },
    peregrine: { name: 'Peregrine S7', kind: 'Forward-swept jet', price: 110000, cruise: 98, max: 144, boost: 186, turn: 1.3, agile: 1.5, land: .58, jet: 1, paint: '#c4122f', paint2: '#f4f3ee', span: 9.4, len: 11.6 },
    manta: { name: 'Manta X', kind: 'Hypersonic jet', price: 160000, cruise: 106, max: 158, boost: 208, turn: 1.34, agile: 1.6, land: .55, jet: 1, paint: '#1b1e22', paint2: '#3df0c4', span: 9.6, len: 12 }
  };
  const UPS = { pe: ['Engine', 'more speed'], pa: ['Airframe', 'tighter turns'], pb: ['Boost tank', 'longer boosts'] };
  const stock = id => ({ paint: PLANES[id].paint, paint2: PLANES[id].paint2, trail: '#f2f2f2', pe: 0, pa: 0, pb: 0 });
  function spec(id, b) { const p = PLANES[id], e = 1 + .045 * (b.pe || 0); return { ...p, cruise: p.cruise * (1 + .02 * (b.pe || 0)), max: p.max * e, boost: p.boost * e, turn: p.turn * (1 + .05 * (b.pa || 0)), agile: p.agile * (1 + .05 * (b.pa || 0)), tank: 1 + .25 * (b.pb || 0), burn: 1 / (3.2 * (1 + .25 * (b.pb || 0))) }; }
  function rating(id, b) { const s = spec(id, b); return Math.round(clamp(s.max * 3.9 + s.boost * 1.1 + s.turn * 150 + s.agile * 40 + (s.tank - 1) * 60 - 150, 100, 999)); }

  // ---- modelling helpers: +z is forward, +x is the left wing ----
  function hull(sec, n = 26) { // sections: [z, half width, half height, centre y, squareness]
    const P = [], I = []; for (const [z, w, h, y = 0, q = 2] of sec) for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), f = Math.pow(Math.pow(Math.abs(c), q) + Math.pow(Math.abs(s), q), -1 / q); P.push(c * f * w, y + s * f * h, z); }
    for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const spline = (sec, k = 5) => { const o = [], v = sec.map(s => [s[0], s[1], s[2], s[3] || 0, s[4] || 2]); for (let i = 0; i < v.length - 1; i++) for (let q = 0; q < k; q++) { const t = q / k, p = [v[Math.max(0, i - 1)], v[i], v[i + 1], v[Math.min(v.length - 1, i + 2)]]; o.push(v[0].map((_, e) => { const [a, b, c, d] = p.map(r => r[e]); const r = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); return e === 1 || e === 2 ? Math.max(.004, r) : r; })); } o.push(v[v.length - 1]); return o; };
  // Wing half with a real aerofoil section. up: 1 lays it flat, 0 stands it up as a fin
  function foil(L, c0, c1, sweep, rise, x, y, z, side, th = .12, fin = 0, i0 = 0, i1 = 1) {
    const S = [], N = 9, prof = []; for (let i = 0; i <= N; i++) { const u = i / N, t = u * u * (3 - 2 * u); prof.push([.5 - t, th * 2.6 * (.2969 * Math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t * t * t - .1015 * t * t * t * t)]); } const ring = prof.concat(prof.slice(1, -1).reverse().map(([a, b]) => [a, -b * .7])), m = ring.length, P = [], I = [], K = 6;
    for (let k = 0; k <= K; k++) { const s = i0 + (i1 - i0) * k / K, c = c0 + (c1 - c0) * s, tip = s > .97 ? .35 : 1; for (const [a, b] of ring) { const px = L * s, py = rise * s, pz = a * c * (tip < 1 ? .86 : 1) - sweep * s, t = b * c * tip; fin ? P.push(x + t, y + px, z + pz) : P.push(x + side * px, y + py + t, z + pz); } }
    const f = fin ? -1 : side; for (let k = 0; k < K; k++) for (let j = 0; j < m; j++) { const a = k * m + j, b = k * m + (j + 1) % m; f > 0 ? I.push(a, a + m, b, b, a + m, b + m) : I.push(a, b, a + m, b, b + m, a + m); } for (const [o, r] of [[K * m, 0], [0, 1]]) for (let j = 1; j < m - 1; j++) (f > 0) === !r ? I.push(o, o + j + 1, o + j) : I.push(o, o + j, o + j + 1);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const cyl = (a, b, h, x, y, z, ax = 'z', n = 20) => { const g = new T.CylinderGeometry(a, b, h, n); if (ax === 'z') g.rotateX(Math.PI / 2); if (ax === 'x') g.rotateZ(Math.PI / 2); g.translate(x, y, z); return g; };
  const rod = (a, b, r) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), g = new T.CylinderGeometry(r, r, A.distanceTo(B), 8); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };

  function build(id, b, lite) {
    const s = PLANES[id], g = new T.Group(), body = new T.Group(), c1 = b.paint, c2 = b.paint2, K = '#16181a', M = '#aeb5b9', P = [], glass = [], props = [], glow = []; g.add(body); let wr = .24, gear = 1.05;
    const wheel = (x, y, z, r = .24) => { const t = new T.TorusGeometry(r * .7, r * .32, 10, 24); t.rotateY(Math.PI / 2); t.translate(x, y, z); P.push([t, K], [cyl(r * .5, r * .5, .1, x, y, z, 'x'), M]); };
    const prop = (x, y, z, r, n = 3) => props.push([x, y, z, r, n]);
    const pilot = (y, z, k = 1) => { P.push([new T.SphereGeometry(.15 * k, 18, 12).translate(0, y, z), '#f4f3ee'], [new T.SphereGeometry(.142 * k, 18, 12).scale(1, .5, 1).translate(0, y + .01, z + .035), '#0a0b0d'], [box(.4, .34, .22, 0, y - .3, z - .02), '#3a4148'], [box(.44, .5, .1, 0, y - .22, z - .18, -.15), K]); };
    if (id === 'gull') {
      P.push([hull(spline([[-3.7, .05, .12, .28], [-2.6, .2, .3, .2], [-1.1, .5, .62, .12, 3], [.4, .58, .74, .1, 3.2], [1.5, .55, .6, 0, 3], [2.5, .47, .48, -.02, 2.6], [3.0, .36, .38, -.02], [3.08, .2, .22, -.02]])), c1], [hull(spline([[-3.5, .07, .05, .26], [-1.1, .515, .13, .0, 3], [.6, .595, .13, -.05, 3], [2.4, .485, .12, -.04, 2.6], [3.0, .37, .1, -.03]])), c2]);
      for (const q of [1, -1]) { P.push([foil(5.2, 1.6, 1.15, .12, .16, 0, .98, .55, q), c1], [foil(5.2, 1.6, 1.15, .12, .16, 0, .98, .55, q, .124, 0, .8, 1.002), c2], [rod([q * .55, -.42, .5], [q * 2.7, .98, .6], .035), M], [rod([q * .55, -.42, .2], [q * 2.6, .98, .1], .03), M], [foil(1.75, .95, .6, .15, 0, 0, .34, -3.2, q, .1), c1], [rod([q * .45, -.5, .9], [q * 1.15, -.98, 1.0], .05), c2]); wheel(q * 1.2, -.98, 1.0, .27); }
      P.push([foil(1.5, 1.25, .65, .55, 0, 0, .35, -3.1, 1, .09, 1), c1], [foil(1.5, 1.25, .65, .55, 0, 0, .35, -3.1, 1, .094, 1, .72, 1), c2], [cyl(.06, .06, .3, .3, -.42, 2.6), M]); wheel(0, -.98, 2.4, .22); P.push([rod([0, -.4, 2.35], [0, -.98, 2.4], .04), M]); gear = 1.27;
      glass.push(hull(spline([[-1.2, .35, .28, .62, 3], [-.5, .585, .4, .55, 3.4], [.8, .57, .4, .55, 3.4], [1.55, .5, .1, .5, 3]]))); pilot(.62, .55); prop(0, -.02, 3.12, 1.02, 2);
    } else if (id === 'dragonfly') {
      P.push([hull(spline([[-3.2, .05, .16, .2], [-2.2, .2, .3, .14], [-.6, .42, .5, .06, 2.4], [.9, .5, .56, 0, 2.4], [1.9, .54, .56, 0], [2.35, .52, .53, 0], [2.5, .4, .42, 0]])), c1], [cyl(.55, .55, .5, 0, 0, 2.15, 'z', 36), c2], [cyl(.4, .4, .06, 0, 0, 2.5, 'z', 30), K]); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; P.push([rod([Math.cos(a) * .16, Math.sin(a) * .16, 2.52], [Math.cos(a) * .42, Math.sin(a) * .42, 2.5], .06), '#5d6367']); }
      for (const q of [1, -1]) { P.push([foil(4.1, 1.15, 1.0, .1, .1, 0, 1.12, 1.0, q), c1], [foil(3.8, 1.1, .95, .1, .26, 0, -.36, .55, q), c1], [foil(4.1, 1.15, 1.0, .1, .1, 0, 1.12, 1.0, q, .124, 0, .55, .8), c2], [foil(3.8, 1.1, .95, .1, .26, 0, -.36, .55, q, .124, 0, .55, .8), c2]); for (const z of [.35, -.3]) P.push([rod([q * 2.9, -.14, .5 + z], [q * 2.95, 1.2, .92 + z], .035), c2], [rod([q * .3, .45, .95 + z], [q * .45, 1.12, .95 + z], .03), c2]); for (const [a, d] of [[[q * .4, -.35, .6], [q * 2.95, 1.18, .95]], [[q * .45, 1.1, .95], [q * 2.9, -.14, .5]]]) P.push([rod(a, d, .009), M]); P.push([foil(1.4, .85, .55, .15, 0, 0, .22, -2.8, q, .1), c1], [rod([q * .35, -.4, 1.2], [q * .85, -1.1, 1.35], .05), c2]); wheel(q * .92, -1.1, 1.35, .27); }
      P.push([foil(1.15, 1.05, .6, .35, 0, 0, .22, -2.75, 1, .09, 1), c2], [rod([0, .05, -2.9], [0, -.32, -3.2], .035), M]); gear = 1.4; pilot(.72, -.35, 1.05); glass.push(hull([[.0, .3, .02, .58], [.12, .24, .22, .62], [.22, .02, .02, .5]])); prop(0, 0, 2.62, 1.1, 2);
    } else if (id === 'harrow') {
      P.push([hull(spline([[-4.0, .04, .14, .2], [-2.8, .2, .3, .15], [-.8, .42, .52, .06, 2.4], [.8, .46, .56, 0, 2.5], [2.4, .42, .47, -.02, 2.6], [3.3, .36, .4, -.02], [3.55, .28, .3, -.02]])), c1], [hull(spline([[-1.2, .2, .1, -.42], [-.2, .3, .24, -.48], [.9, .3, .22, -.46], [1.6, .16, .1, -.38]])), c2]);
      for (const q of [1, -1]) { P.push([foil(4.25, 1.9, .75, .35, .42, 0, -.3, .5, q, .11), c1], [foil(4.25, 1.9, .75, .35, .42, 0, -.3, .5, q, .114, 0, .7, .86), c2], [foil(1.5, .85, .45, .2, .05, 0, .2, -3.4, q, .1), c1], [rod([q * 1.3, -.28, .75], [q * 1.35, -1.0, .85], .055), M]); wheel(q * 1.35, -1.0, .85, .25); for (let i = 0; i < 5; i++) P.push([cyl(.035, .035, .16, q * .42, .12, 1.7 + i * .28, 'x', 10), '#5b4a42']); }
      P.push([foil(1.35, 1.4, .6, .6, 0, 0, .2, -3.25, 1, .09, 1), c1], [foil(1.35, 1.4, .6, .6, 0, 0, .2, -3.25, 1, .094, 1, .55, .8), c2], [rod([0, -.0, -3.3], [0, -.36, -3.55], .035), M]); gear = 1.25; pilot(.58, -.35, .9); glass.push(hull(spline([[-1.5, .06, .06, .5], [-.8, .27, .3, .52], [-.1, .29, .34, .52], [.55, .1, .08, .5]]))); prop(0, -.02, 3.62, 1.12, 4);
    } else if (id === 'comet') {
      P.push([hull(spline([[-4.9, .05, .18, .3], [-3.4, .28, .4, .2], [-1.2, .56, .66, .08, 2.5], [1.4, .58, .68, 0, 2.6], [3.4, .46, .5, -.06, 2.4], [4.7, .2, .22, -.12], [5.0, .03, .04, -.14]])), c1], [hull(spline([[-4.6, .07, .06, .24], [-1.2, .575, .11, .0, 2.5], [1.5, .595, .11, -.06, 2.6], [3.6, .45, .1, -.1], [4.9, .1, .05, -.14]])), c2]);
      for (const q of [1, -1]) { P.push([foil(5.9, 2.0, .9, .35, .5, 0, -.2, .3, q, .12), c1], [foil(5.9, 2.0, .9, .35, .5, 0, -.2, .3, q, .124, 0, .88, 1.002), c2], [hull(spline([[-1.6, .05, .05, 0], [-.4, .34, .34, 0], [1.2, .42, .42, 0], [2.0, .38, .38, 0], [2.2, .28, .28, 0]])).translate(q * 2.0, .02, .5), c1], [cyl(.43, .43, .3, q * 2, .02, 1.9, 'z', 30), c2], [foil(2.0, 1.0, .6, .2, .1, 0, .34, -4.2, q, .1), c1], [foil(1.35, 1.1, .6, .45, 0, q * 1.95, .1, -4.2, 1, .09, 1), c1], [foil(1.35, 1.1, .6, .45, 0, q * 1.95, .1, -4.2, 1, .094, 1, .6, .85), c2], [rod([q * 2, -.3, .7], [q * 2, -1.1, .8], .06), M]); wheel(q * 2, -1.1, .8, .28); prop(q * 2, .02, 2.76, 1.02, 3); }
      wheel(0, -1.1, 3.4, .22); P.push([rod([0, -.4, 3.4], [0, -1.1, 3.4], .05), M]); gear = 1.4; pilot(.7, 1.7); glass.push(hull(spline([[-.6, .1, .06, .62], [.4, .44, .36, .58], [1.9, .44, .38, .5], [3.0, .28, .1, .36]])));
    } else if (id === 'peregrine') {
      P.push([hull(spline([[-5.3, .4, .4, .08], [-4.2, .54, .52, .08], [-1.8, .72, .58, .04, 2.6], [.8, .62, .6, 0, 2.5], [3.2, .42, .42, -.05], [5.0, .17, .17, -.13], [6.2, .012, .012, -.18]])), c1], [hull(spline([[-3.6, .08, .06, .56], [-1.4, .16, .16, .56], [.4, .14, .1, .54]])), c2]);
      for (const q of [1, -1]) P.push([foil(4.2, 2.9, 1.15, -1.7, .12, q * .5, .02, -2.1, q, .06), c1], [foil(4.2, 2.9, 1.15, -1.7, .12, q * .5, .02, -2.1, q, .064, 0, .74, .86), c2], [foil(1.75, 1.25, .5, .75, .1, q * .35, .16, 2.15, q, .055), c2], [foil(1.7, 1.7, .75, .95, 0, 0, 0, 0, 1, .06, 1).rotateZ(q * -.24).translate(q * .62, .3, -4.0), c1], [foil(1.7, 1.7, .75, .95, 0, 0, 0, 0, 1, .064, 1, .7, .88).rotateZ(q * -.24).translate(q * .62, .3, -4.0), c2], [hull(spline([[-2.6, .1, .16, 0, 3], [-.7, .28, .36, 0, 3.2], [1.1, .3, .38, 0, 3.6], [1.35, .27, .35, 0, 3.6]])).translate(q * .68, -.16, 0), c1], [box(.4, .56, .06, q * .7, -.16, 1.33, 0, q * .15), '#050607'], [rod([q * .7, -.35, -1.2], [q * 1.05, -1.1, -1.25], .06), M]), wheel(q * 1.05, -1.1, -1.25, .27);
      P.push([cyl(.43, .37, .5, 0, .08, -5.35, 'z', 30), '#3a4148'], [rod([0, -.3, 3.0], [0, -1.1, 3.1], .05), M]); wheel(0, -1.1, 3.1, .2); gear = 1.38; pilot(.6, 2.2, .93); glass.push(hull(spline([[.2, .1, .06, .52], [1.2, .38, .34, .48], [2.4, .36, .37, .4], [3.8, .09, .05, .22]]))); glow.push([0, .08, -5.65, .36]);
    } else {
      const X = id === 'manta'; if (!X) {
        P.push([hull(spline([[-5.2, .34, .34, .12], [-4, .46, .46, .1], [-1.5, .62, .56, .06, 2.4], [1.2, .56, .58, 0, 2.3], [3.6, .36, .38, -.06], [5.4, .12, .13, -.16], [6.1, .012, .012, -.2]])), c1]);
        for (const q of [1, -1]) P.push([hull(spline([[-2.6, .12, .2, 0, 3], [-.6, .3, .42, 0, 3.4], [1.3, .3, .44, 0, 3.6], [1.55, .27, .41, 0, 3.6]])).translate(q * .72, .02, 0), c2], [box(.4, .66, .06, q * .73, .02, 1.53), '#050607'], [foil(4.0, 3.0, 1.0, 1.9, -.1, q * .4, -.08, -.4, q, .07), c1], [foil(4.0, 3.0, 1.0, 1.9, -.1, q * .4, -.08, -.4, q, .074, 0, .82, 1.002), c2], [foil(1.8, 1.4, .7, .8, .05, q * .2, .1, -4.3, q, .07), c1], [cyl(.09, .09, 2.2, q * 4.4, -.18, -2.3), c2]);
        P.push([foil(1.9, 2.0, .8, 1.3, 0, 0, .4, -3.9, 1, .07, 1), c1], [foil(1.9, 2.0, .8, 1.3, 0, 0, .4, -3.9, 1, .074, 1, .7, .9), c2]); pilot(.6, 2.5, .95); glass.push(hull(spline([[.7, .1, .06, .5], [1.5, .36, .34, .46], [2.7, .34, .36, .4], [4.0, .1, .05, .22]]))); glow.push([0, .12, -5.25, .32]);
      } else {
        P.push([hull(spline([[-4.8, .9, .16, .05, 3.2], [-3, 1.15, .36, .05, 2.8], [-.5, .95, .5, .05, 2.3], [2, .58, .48, .02], [4.4, .26, .24, -.06], [6.3, .012, .012, -.14]])), c1]);
        for (const q of [1, -1]) P.push([foil(4.3, 6.0, .9, 3.9, .1, q * .5, .0, -1.0, q, .045), c1], [foil(4.3, 6.0, .9, 3.9, .1, q * .5, .0, -1.0, q, .049, 0, .72, .78), c2], [foil(1.6, 1.7, .7, 1.1, 0, 0, 0, 0, 1, .06, 1).rotateZ(q * -.5).translate(q * 1.0, .2, -3.8), c1], [foil(1.6, 1.7, .7, 1.1, 0, 0, 0, 0, 1, .064, 1, .82, 1.0).rotateZ(q * -.5).translate(q * 1.0, .2, -3.8), c2], [foil(1.3, 1.1, .4, .8, 0, q * .4, .12, 2.6, q, .05), c1], [box(.62, .3, .08, q * .85, -.24, 1.0, 0, q * .2), '#050607'], [box(.72, .4, 2.4, q * .82, -.22, -.3), c1]);
        pilot(.58, 2.3, .92); glass.push(hull(spline([[.2, .1, .05, .52], [1.2, .38, .3, .46], [2.5, .34, .34, .36], [4.0, .08, .04, .16]]))); for (const q of [1, -1]) glow.push([q * .46, .05, -4.85, .26]);
      }
      for (const q of [1, -1]) { P.push([rod([q * .7, -.3, -1], [q * 1.05, -1.1, -1.05], .06), M]); wheel(q * 1.05, -1.1, -1.05, .27); } wheel(0, -1.1, 3.2, .2); P.push([rod([0, -.3, 3.1], [0, -1.1, 3.2], .05), M]); gear = 1.38;
    }
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .15, envMapIntensity: 1.1 }), gm = new T.MeshStandardMaterial({ color: '#0d1a20', roughness: .04, metalness: .2, transparent: true, opacity: .5, envMapIntensity: 1.5 }); if (!lite && window.CarDetail) { mat.color.setScalar(.72); CarDetail.shine(mat, 'plain'); CarDetail.shine(gm, 'glass'); }
    const mesh = new T.Mesh(merge(P), mat); mesh.castShadow = true; body.add(mesh); for (const q of glass) { const m = new T.Mesh(q, gm); m.renderOrder = 2; body.add(m); }
    const spin = [], disc = new T.MeshBasicMaterial({ color: '#20262a', transparent: true, opacity: .16, side: T.DoubleSide, depthWrite: false }), bl = new T.MeshStandardMaterial({ vertexColors: true, roughness: .4 });
    for (const [x, y, z, r, n] of props) { const p = new T.Group(), L = [[new T.ConeGeometry(.17, .42, 20).rotateX(Math.PI / 2).translate(0, 0, .16), c2]]; for (let i = 0; i < n; i++) { const q = box(.15, r * .92, .03, 0, r * .5, 0, 0, .45); L.push([q.rotateZ(i / n * 6.283), K], [box(.15, .13, .034, 0, r * .9, 0, 0, .45).rotateZ(i / n * 6.283), '#f2c21a']); } const m = new T.Mesh(merge(L), bl); p.add(m); p.position.set(x, y, z); const d = new T.Mesh(new T.CircleGeometry(r, 32), disc); d.position.set(x, y, z + .01); d.renderOrder = 3; body.add(p, d); spin.push(p); }
    const fl = []; for (const [x, y, z, r] of glow) { const m = new T.Mesh(new T.CircleGeometry(r * .92, 24).rotateY(Math.PI), new T.MeshBasicMaterial({ color: new T.Color(3.2, 1.5, .5) })); m.position.set(x, y, z + .02); body.add(m); }
    for (const [x, y, z, r] of glow.length ? glow : props.map(p => [p[0], p[1] - .1, -s.len * .42, .2])) for (const [k, l, c] of [[1, 3.2, [2.6, .9, .2]], [.6, 2.0, [1.6, 2.4, 6]]]) { const q = new T.ConeGeometry(r * k, l, 14, 1, true); q.rotateX(-Math.PI / 2); q.translate(0, 0, -l / 2); const m = new T.Mesh(q, new T.MeshBasicMaterial({ color: new T.Color(...c), transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false })); m.position.set(x, y, z); m.visible = false; m.renderOrder = 6; body.add(m); fl.push(m); }
    const nav = new T.MeshStandardMaterial({ color: '#fff', emissive: '#fff3d8', emissiveIntensity: .8 }), tail = new T.MeshStandardMaterial({ color: '#7a0d0d', emissive: '#ff1a0d', emissiveIntensity: .6 }); { const y = { gull: 1.14, dragonfly: 1.22, harrow: .12, comet: .3, javelin: -.18, peregrine: .14, manta: .1 }[id], z = { gull: .5, dragonfly: 1, harrow: .1, comet: .2, javelin: -1.2, peregrine: -.4, manta: -4.2 }[id]; for (const [q, m] of [[1, tail], [-1, nav]]) { const n = new T.Mesh(new T.SphereGeometry(.07, 10, 8), m); n.position.set(q * s.span / 2 * .99, y, z); body.add(n); } }
    return { g, body, under: [], wheels: [], spin, flames: fl, head: nav, tail, wr, gear, plane: id, half: s.span / 2, dispose() { g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } };
  }

  // ---- flight ----
  const fresh = () => ({ bank: 0, pitch: 0, v: 0, tank: 1, ground: false, ra: 0, rv: 0, rh: 0, rd: 0, rt: null, cut: 0, dead: 0, on: 0, yr: 0 });
  // c: position and heading shared with cars. f: flight state. inp: {steer, lift, gas, brake, boost}
  function step(c, f, inp, s, dt) {
    f.cut = Math.max(0, f.cut - dt);
    // Rolling. Hold a side to keep rolling, hold both to freeze the angle, let go to swing back level. A tap is one full roll
    { const TA = Math.PI * 2, R = f.ground ? 0 : inp.roll || 0; if (f.ground) { f.ra = f.rv = f.rh = 0; f.rt = null; }
      else if (R === 2) { f.rt = null; f.rh = 9; f.rv -= f.rv * Math.min(1, dt * 45); } else if (R) { if (R !== f.rd || !f.held) f.rh = 0; f.rd = R; f.rt = null; f.rh += dt; f.rv += (R * 7.4 - f.rv) * Math.min(1, dt * 12); }
      else if (f.held && f.rh < .24) f.rt = (f.rd > 0 ? Math.floor(f.ra / TA + 1e-6) + 1 : Math.ceil(f.ra / TA - 1e-6) - 1) * TA; else if (f.held || f.rt === null) f.rt = Math.round(f.ra / TA) * TA;
      f.held = !!R; if (!R && f.rt !== null) { const e = f.rt - f.ra; f.rv += (clamp(e * 6, -7.4, 7.4) - f.rv) * Math.min(1, dt * 14); if (Math.abs(e) < .01 && Math.abs(f.rv) < .3) { f.ra = f.rv = 0; f.rt = 0; } } f.ra += f.rv * dt; }
    f.on = inp.boost && f.tank > .01 && !f.cut && !f.ground ? 1 : 0; if (f.on) f.tank = Math.max(0, f.tank - s.burn * dt);
    if (f.ground) {
      const g = W.ground(c.x, c.z), want = inp.gas ? s.max : 0; f.v += (inp.gas ? 13 * (1 - f.v / (s.max * 1.1)) : -2.2) * dt - (inp.brake ? 17 : 0) * dt - (g.road ? 0 : f.v * .05) * dt; f.v = clamp(f.v, 0, s.max); f.bank += -f.bank * Math.min(1, dt * 7);
      f.yr += (inp.steer * clamp(f.v / 8, 0, 1) * clamp(30 / Math.max(f.v, 10), .2, 1) * .95 - f.yr) * Math.min(1, dt * 6); c.yaw += f.yr * dt; const a = 3, y1 = W.ground(c.x + Math.sin(c.yaw) * a, c.z + Math.cos(c.yaw) * a).y, y0 = W.ground(c.x - Math.sin(c.yaw) * a, c.z - Math.cos(c.yaw) * a).y, sl = Math.atan2(y1 - y0, 2 * a), rot = f.v > s.cruise * .55 && inp.lift > .1 ? .16 : 0; f.pitch += (sl + rot - f.pitch) * Math.min(1, dt * 6);
      c.vx = Math.sin(c.yaw) * f.v; c.vz = Math.cos(c.yaw) * f.v; c.vy = 0; c.x += c.vx * dt; c.z += c.vz * dt; c.y = g.y;
      if (f.v > s.cruise * .6 && (inp.lift > .1 || f.v > s.cruise * .95) || g.y - W.ground(c.x + Math.sin(c.yaw) * 6, c.z + Math.cos(c.yaw) * 6).y > 3) { f.ground = false; f.pitch = Math.max(f.pitch, .1); c.y += .25; }
      if (g.y < .35) f.dead = 1; c.speed = f.v; return;
    }
    const tgt = f.cut ? s.cruise * .62 : f.on ? s.boost : inp.brake > .1 ? s.cruise * (1 - .42 * inp.brake) : s.cruise + (s.max - s.cruise) * inp.gas;
    f.v += (tgt - f.v) * Math.min(1, dt * (f.on ? 1.5 : f.v > tgt ? .7 : .55)) - Math.sin(f.pitch) * 7 * dt; f.v = Math.max(f.v, s.cruise * .42);
    f.bank += (inp.steer * 1.22 - f.bank) * Math.min(1, dt * 3.6 * s.agile); const grip = Math.pow(s.cruise / Math.max(f.v, 20), .35) * (inp.brake > .1 ? 1.25 : 1);
    f.yr = Math.sin(f.bank) * s.turn * grip; c.yaw += f.yr * dt;
    const up = Math.abs(inp.lift) < .06 ? -f.pitch * .9 : inp.lift * s.agile * .98; f.pr = (f.pr || 0) + (up - (f.pr || 0)) * Math.min(1, dt * 6); f.pitch = clamp(f.pitch + f.pr * dt, -1.15, 1.15); if (c.y > 620) f.pitch = Math.min(f.pitch, (640 - c.y) * .02);
    const cp = Math.cos(f.pitch), q = Math.sin(f.ra) * 9 + (f.rh < .24 && f.rt ? f.rd * 11 * Math.min(1, Math.abs(f.rv) / 7) : 0); c.vx = Math.sin(c.yaw) * cp * f.v + Math.cos(c.yaw) * q; c.vz = Math.cos(c.yaw) * cp * f.v - Math.sin(c.yaw) * q; c.vy = Math.sin(f.pitch) * f.v;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.speed = f.v;
    // ground, sea, trees and buildings
    const g = W.ground(c.x, c.z), gy = Math.max(g.y, .4), h = c.y - gy; if (h < 0) {
      const g2 = W.ground(c.x + Math.sin(c.yaw) * 5, c.z + Math.cos(c.yaw) * 5).y, sl = Math.atan2(g2 - g.y, 5), hit = Math.sin(clamp(f.pitch - sl, -1.4, 1.4)) * f.v; if (g.y < .35 || h < -3.5 || hit < -11 || Math.abs(f.bank) > .75 || Math.cos(f.ra) < .72 || sl > .5) { f.dead = 1; return; } c.y = gy; f.ground = true; f.touch = hit; f.pitch = sl; f.ra = f.rv = 0; f.rt = null; return;
    }
    if (h < 26) for (const o of W.hits(c.x, c.z)) if (h < (o[3] || 9) && Math.hypot(o[0] - c.x, o[1] - c.z) < o[2] + 1.7) { f.dead = 1; return; }
  }

  // ---- air race courses: [x, z, metres above ground or sea] ----
  W.makeAir = function (A) {
    const add = (id, name, laps, line, pts, r = 17) => {
      const c = W.sampleRoad(pts, true, 8); W.finish(Object.assign(c, { y: c.x.map(() => 0) })); const at = i => (i + c.n) % c.n; const gi = pts.map(([x, z]) => { let b = 0, d = 1e9; for (let i = 0; i < c.n; i++) { const q = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2; if (q < d) { d = q; b = i; } } return b; });
      const floor = c.x.map((x, i) => { let m = .4; for (let j = -4; j <= 4; j++) for (const l of [-14, 0, 14]) { const q = at(i + j), X = c.x[q] + c.tz[q] * l, Z = c.z[q] - c.tx[q] * l; m = Math.max(m, W.ground(X, Z).y); } return m; }); const want = pts.map((p, k) => floor[gi[k]] + p[2]);
      let y = c.x.map(() => 0); for (let k = 0; k < gi.length; k++) { const a = gi[k], n = (gi[(k + 1) % gi.length] - a + c.n) % c.n || c.n; for (let i = 0; i < n; i++) { const t = i / n, e = t * t * (3 - 2 * t); y[at(a + i)] = want[k] + (want[(k + 1) % gi.length] - want[k]) * e; } }
      for (let p = 0; p < 6; p++) { y = y.map((v, i) => Math.max(v, floor[i] + 13)); const o = y.slice(); y = y.map((_, i) => { let s = 0; for (let j = -5; j <= 5; j++) s += o[at(i + j)]; return s / 11; }); } y = y.map((v, i) => Math.max(v, floor[i] + 11)); c.y = y; W.finish(c);
      c.gates = gi.map(i => ({ i, x: c.x[i], y: c.y[i], z: c.z[i], tx: c.tx[i], tz: c.tz[i], sl: c.slope[i], r })); A[id] = Object.assign(c, { id, name, laps, line, total: c.len * laps, air: 1 });
    };
    add('coast', 'Coast Run', 1, 'Around the island low over the surf.', [[840, -60, 20], [820, 260, 16], [700, 560, 24], [380, 780, 14], [20, 790, 18], [-330, 760, 14], [-660, 600, 22], [-860, 330, 34], [-930, 0, 16], [-800, -330, 24], [-480, -620, 18], [-60, -700, 26], [340, -760, 16], [690, -560, 24]]);
    add('ridge', 'Ridge Runner', 2, 'Between the hills, over town and through the valleys.', [[20, -210, 20], [190, -90, 20], [390, 30, 18], [540, 210, 22], [450, 440, 18], [190, 400, 20], [-40, 470, 26], [-240, 330, 18], [-370, 110, 20], [-300, -90, 22], [-430, -250, 18], [-280, -430, 34], [-80, -370, 26]]);
    add('pylon', 'Lagoon Pylons', 3, 'A tight, flat-out slalom over the atoll.', [[-430, 1010, 13], [-250, 930, 18], [-40, 1030, 13], [190, 950, 20], [420, 940, 13], [520, 1040, 16], [380, 1120, 13], [150, 1060, 20], [-70, 1120, 13], [-290, 1100, 16]], 15);
    add('sky', 'Skyline', 1, 'Climb above the clouds\u2019 shadows, then dive back to the sea.', [[640, -640, 40], [180, -860, 120], [-420, -820, 210], [-900, -480, 300], [-1080, 80, 330], [-820, 620, 240], [-260, 760, 130], [140, 480, 60], [300, 120, 34], [620, 40, 70], [900, -250, 50]], 20);
  };
  window.Planes = { PLANES, UPS, stock, spec, rating, build, fresh, step };
}
