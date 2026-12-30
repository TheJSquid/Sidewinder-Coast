// The Deel's original look, kept as a skin: a three-wheeled bubble with a wind-up key. Too small for the shared car builder, so it has its own.
{
  const T = THREE;
  function build(sp, b, lite, H) {
    const { merge, box, glowTex, M, paintMat } = H, { hull, spline, cyl, rod } = Planes.shape, HQ = !lite, g = new T.Group(), body = new T.Group(); g.add(body);
    const flat = paintMat(b, null, lite); flat.color.set(b.paint); if (HQ) { flat.color.multiplyScalar(.8); CarDetail.shine(flat); }
    const K = '#121416', C = '#d5dadd', P = [], D = [], hl = [], tl = [], put = (l, q, c) => l.push([q, c]);
    const add = (geo, m, sh = true) => { const q = new T.Mesh(geo, m); q.castShadow = sh; body.add(q); return q; }, ball = (r, x, y, z, a = 1, e = 1, i = 1, n = 24) => new T.SphereGeometry(r, HQ ? n : 14, HQ ? 16 : 9).scale(a, e, i).translate(x, y, z);
    // tub, fat as an egg, with wheel pods
    const tub = [[-.94, .05, .05, .52], [-.86, .27, .17, .52], [-.62, .4, .27, .52], [-.2, .475, .31, .53], [.25, .48, .31, .53], [.62, .41, .27, .5], [.84, .26, .18, .47], [.93, .05, .05, .46]];
    put(P, hull(spline(tub.map(q => [...q, 2.5]), HQ ? 6 : 3)), '#fff');
    for (const s of [1, -1]) { { const c = new T.SphereGeometry(1, HQ ? 28 : 14, HQ ? 12 : 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(.12, .24, .27).translate(s * .6, .2, .5), u = c.clone(); for (let i = 0, I = u.index.array; i < I.length; i += 3) { const q = I[i]; I[i] = I[i + 1]; I[i + 1] = q; } put(P, c, '#fff'); put(D, u.scale(.97, .985, .97).translate(s * .018, .002, .015), K); put(D, rod([s * .3, .36, .5], [s * .6, .19, .5], .028), K); put(D, rod([s * .38, .5, .5], [s * .58, .43, .5], .02), C); } }
    put(P, ball(.25, 0, .3, -.68, .6, .9, 1.05), '#fff');
    // belt line, bumpers, sill
    const belt = new T.TorusGeometry(1, .03, 8, HQ ? 64 : 28).rotateX(Math.PI / 2).scale(.435, .7, .66).translate(0, .765, -.03); put(D, belt, C);
    for (const [z, w, y] of [[.95, .3, .36], [-.95, .28, .38]]) { put(D, cyl(.032, .032, w * 2, 0, y, z, 'x'), C); for (const s of [1, -1]) { put(D, ball(.04, s * w, y, z), C); put(D, rod([s * w * .6, y, z], [s * w * .5, y + .04, z * .82], .016), C); } }
    // a grin, and googly eyes on top of the nose
    
    for (const s of [1, -1]) { const x = s * .2, y = .76, z = .7; put(P, ball(.125, x, y, z - .035, 1, 1, .9), '#fff'); put(D, cyl(.108, .108, .05, x, y, z + .07, 'z', 30), C); hl.push([ball(.096, x, y, z + .085, 1, 1, .4)]); put(D, ball(.034, x - s * .018, y + .01, z + .118, 1, 1, .5), '#0a0b0d'); tl.push([ball(.058, s * .2, .6, -.915, 1, 1, .7)]); put(D, cyl(.07, .06, .14, s * .2, .6, -.85, 'z', 22), C); }
    // accent stripe over the nose and tail, race number on the sides
    const at = z => { const l = spline(tub, 6); let i = 0; while (i < l.length - 2 && l[i + 1][0] < z) i++; const a = l[i], c = l[i + 1], t = (z - a[0]) / (c[0] - a[0]); return [1, 2, 3].map(k => a[k] + (c[k] - a[k]) * t); };
    { const p = []; for (let i = 0; i <= 16; i++) { const a = Math.PI * (1 + i / 16), x = Math.cos(a) * .15, y = .55 + Math.sin(a) * .13; let z = .94; for (; z > .5; z -= .004) { const [w, h, c] = at(z); if (Math.pow(Math.abs(x) / w, 2.5) + Math.pow(Math.abs(y - c) / h, 2.5) < 1) break; } p.push([x, y, z + .006]); } for (let i = 0; i < 16; i++) put(D, rod(p[i], p[i + 1], .014), K); for (const q of [p[0], p[16]]) put(D, ball(.026, ...q), K); }
    const sheet = (nx, nz, f) => { const V = [], I = []; for (let i = 0; i <= nz; i++) for (let j = 0; j <= nx; j++) { V.push(...f(j / nx, i / nz)); if (i < nz && j < nx) { const a = i * (nx + 1) + j; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(V, 3)); q.setIndex(I); q.computeVertexNormals(); return q; };
    const top = (x, z) => { const [w, h, y] = at(z); return y + h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / w, 2.5)), .4); };
    const stripe = (z0, z1) => sheet(8, 18, (u, v) => { const x = (u - .5) * (b.livery === 'none' ? .13 : .24), z = z0 + (z1 - z0) * v; return [x, top(x, z) + .008, z]; }); put(D, stripe(.52, .88), b.paint2); put(D, stripe(-.88, -.6), b.paint2);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; { const x = cv.getContext('2d'); x.fillStyle = '#f6f4ea'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.fillStyle = '#14161a'; x.font = '700 82px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.fillText(b.num, 64, 93); }
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; const nm = new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: .4 });
    for (const s of [1, -1]) { const q = new T.PlaneGeometry(.36, .36, 10, 10).rotateY(s * Math.PI / 2), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) - .08, y = p.getY(i) + .52, [w, h, c] = at(z); p.setXYZ(i, s * (w * Math.pow(Math.max(.01, 1 - Math.pow(Math.abs(y - c) / h, 2.5)), .4) + .008), y, z); } q.computeVertexNormals(); add(q, nm, false); }
    // driver, folded up inside a soap bubble
    put(D, ball(.17, 0, 1.0, -.1), '#f4f3ee'); put(D, ball(.16, 0, 1.01, -.06, 1, .5, 1), '#0a0b0d'); put(D, box(.42, .34, .24, 0, .77, -.12), '#c4122f'); for (const s of [1, -1]) { put(D, ball(.085, s * .13, .84, .16), '#2a3a55'); put(D, rod([s * .2, .84, -.08], [s * .1, .86, .26], .035), '#c4122f'); }
    put(D, new T.TorusGeometry(.12, .014, 8, 26).rotateX(-.5).translate(0, .88, .29), K);
    const dome = new T.SphereGeometry(1, HQ ? 48 : 22, HQ ? 24 : 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(.42, .56, .645).translate(0, .765, -.03);
    const gm = new T.MeshPhysicalMaterial({ color: b.tint, roughness: .04, metalness: .1, transparent: true, opacity: .34, envMapIntensity: 1.5, depthWrite: false }), dm = add(dome, gm, false); dm.renderOrder = 4;
    put(D, new T.TorusGeometry(1, .024, 8, HQ ? 44 : 20, Math.PI).scale(.424, .566, 1).translate(0, .765, -.12), C);
    // aerial with a ball on it, twin cannon exhausts, and a wing as wide as the car is long
    put(D, rod([.3, .74, -.5], [.36, 1.55, -.72], .006), K); put(D, ball(.045, .36, 1.56, -.72), '#ffd21f');
    for (const s of [1, -1]) { const e = cyl(.075, .06, .34, s * .3, .34, -.89); put(D, e, C); put(D, cyl(.062, .062, .02, s * .3, .34, -1.055), '#050607'); }
    const big = b.spoiler !== 'none', wy = big ? 1.62 : 1.42, ww = big ? 1.9 : 1.5; put(P, box(ww, .03, .32, 0, wy, -.86, .17), '#fff'); for (const s of [1, -1]) { put(D, box(.018, .24, .4, s * ww / 2, wy + .02, -.86), b.paint3 || K); put(D, rod([s * .25, .68, -.7], [s * .28, wy - .01, -.84], .017), K); }
    add(merge(P), flat); add(merge(D), HQ ? CarDetail.mats().gloss : M.dark);
    const hm = new T.MeshStandardMaterial({ color: '#fff', emissive: b.hl || '#fff3d8', emissiveIntensity: .7, roughness: .2 }), tm = new T.MeshStandardMaterial({ color: '#7a0d0d', emissive: '#ff1a0d', emissiveIntensity: .35, roughness: .3 }); add(merge(hl), hm, false); add(merge(tl), tm, false);
    // three wheels
    const R = sp.wr, wheels = [], tyre = merge([[new T.TorusGeometry(R - .052, .052, HQ ? 14 : 8, HQ ? 36 : 18).rotateY(Math.PI / 2).scale(1.15, 1, 1), '#17181a'], [cyl(R - .05, R - .05, .075, 0, 0, 0, 'x', 28), b.rim], [cyl(.04, .04, .1, 0, 0, 0, 'x', 16), '#e8ecee'], ...[0, 1, 2, 3, 4].map(i => [cyl(.02, .02, .084, 0, Math.sin(i * 1.2566) * .085, Math.cos(i * 1.2566) * .085, 'x', 12), K])]), wm = new T.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .2 });
    for (const [x, z, f] of [[.6, sp.zf, 1], [-.6, sp.zf, 1], [0, sp.zf - sp.wb, 0]]) { const piv = new T.Group(), inner = new T.Group(), m = new T.Mesh(tyre, wm); m.castShadow = true; inner.add(m); piv.add(inner); piv.position.set(x, R, z); g.add(piv); wheels.push({ piv, inner, f, s: Math.sign(x) || 1, z }); }
    // the wind-up key turns with the back wheel
    { const piv = new T.Group(), inner = new T.Group(), k = [[rod([0, 0, 0], [.2, 0, 0], .022), '#e0b23a']]; for (const s of [1, -1]) k.push([new T.TorusGeometry(.085, .024, 10, 28).rotateY(Math.PI / 2).translate(.24, 0, s * .1), '#e0b23a']); const m = new T.Mesh(merge(k), new T.MeshStandardMaterial({ vertexColors: true, metalness: .8, roughness: .25 })); m.castShadow = true; inner.add(m); piv.rotation.y = Math.PI / 2; piv.position.set(0, .52, -.92); piv.add(inner); body.add(piv); wheels.push({ piv, inner, f: 0, s: 1, z: -.9 }); }
    body.position.y = -b.ride * .005; const under = [], pl = (w, l, o, y) => { const m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, ...o })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1; g.add(m); under.push(m); };
    if (b.glow) pl(2.4, 3, { color: b.glow, blending: T.AdditiveBlending, opacity: .8 }, .06); pl(1.7, 2.4, { color: '#000', opacity: .6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }, .045);
    const keep = HQ ? Object.values(CarDetail.mats()) : [];
    return { g, body, under, wheels, swheel: null, fit: null, spec: sp, head: hm, tail: tm, L: sp.L, wr: R, F: sp.L / 2, baseY: body.position.y, dispose() { g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== M.dark && !keep.includes(o.material)) o.material.dispose(); } }); tx.dispose(); } };
  }
  window.TinyBubble = { build };
}
