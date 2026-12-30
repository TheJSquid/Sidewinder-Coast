// The joke car: a moulded-plastic ride-on toy with three fat wheels, rocket boosters and a wind-up key. Too small for the shared car builder, so it has its own.
{
  const T = THREE;
  function build(sp, b, lite, H) {
    const { merge, box, glowTex, M, paintMat } = H, { hull, spline, cyl, rod } = Planes.shape, HQ = !lite, g = new T.Group(), body = new T.Group(); g.add(body);
    const flat = paintMat(b, null, lite); flat.color.set(b.paint); if (HQ) { flat.color.multiplyScalar(.8); CarDetail.shine(flat); }
    const K = '#121416', C = '#d5dadd', P = [], D = [], hl = [], tl = [], put = (l, q, c) => l.push([q, c]);
    const add = (geo, m, sh = true) => { const q = new T.Mesh(geo, m); q.castShadow = sh; body.add(q); return q; }, ball = (r, x, y, z, a = 1, e = 1, i = 1, n = 24) => new T.SphereGeometry(r, HQ ? n : 14, HQ ? 16 : 9).scale(a, e, i).translate(x, y, z);
    const rb = (w, h, d, r, ...q) => CarDetail.rbox(w, h, d, r, ...q), A1 = b.paint2, A2 = b.paint3;
    // blocky tub, moulded in one piece, with a second-colour skirt
    const tub = [[-.93, .02, .02, .5], [-.92, .31, .17, .5], [-.84, .39, .235, .5], [-.45, .425, .25, .5], [.05, .43, .24, .49], [.4, .415, .21, .47], [.72, .37, .155, .435], [.92, .31, .1, .4], [.955, .26, .06, .39], [.965, .02, .02, .39]];
    put(P, hull(spline(tub.map(q => [...q, 5]), HQ ? 5 : 3), 40), '#fff');
    put(D, hull(spline([[-.95, .02, .02, .3], [-.94, .3, .05, .3], [-.8, .43, .062, .3], [0, .465, .065, .3], [.75, .41, .06, .3], [.98, .32, .045, .3], [.99, .02, .02, .3]].map(q => [...q, 4]), 4), 32), A1);
    for (const s of [1, -1]) {
      put(P, rb(.27, .09, .52, .04, s * .6, .475, .5), '#fff'); put(P, rb(.268, .088, .24, .04, s * .6, .412, .79, 1.0), '#fff'); put(P, rb(.268, .088, .24, .04, s * .6, .412, .21, -1.0), '#fff'); put(P, rb(.24, .13, .3, .05, s * .42, .44, .5), '#fff'); // mudguards
      for (let i = 0; i < 3; i++) put(D, rb(.02, .05, .17, .009, s * .427, .42 + i * .085, -.58 + i * .035), A1); // moulded side ribs
      for (const [z, y] of [[-.18, .66], [.2, .635]]) put(D, cyl(.024, .024, .02, s * .425, y, z, 'x', 6), C); // toy bolts
      put(D, rb(.21, .1, .1, .02, s * .6, .475, .775), K); hl.push([rb(.17, .066, .03, .012, s * .6, .475, .822)]); tl.push([rb(.05, .14, .03, .02, s * .32, .56, -.925)]); put(D, rb(.075, .17, .03, .025, s * .32, .56, -.915), K);
    }
    for (let i = -2; i <= 2; i++) put(D, rb(.022, .07, .03, .009, i * .045, .385, .962), K); put(D, rb(.66, .07, .09, .034, 0, .29, .99), A2);
    // cockpit, driver, chunky wheel
    const at = z => { const l = spline(tub, 6); let i = 0; while (i < l.length - 2 && l[i + 1][0] < z) i++; const a = l[i], c = l[i + 1], t = (z - a[0]) / (c[0] - a[0]); return [1, 2, 3].map(k => a[k] + (c[k] - a[k]) * t); };
    put(D, rb(.62, .05, .74, .024, 0, .742, -.13), A1); put(D, rb(.52, .052, .63, .024, 0, .746, -.13), K);
    put(D, ball(.165, 0, 1.055, -.16), '#f4f3ee'); put(D, ball(.156, 0, 1.065, -.125, 1, .48, 1), '#0a0b0d'); put(D, rb(.4, .32, .24, .08, 0, .84, -.2), '#2457d6');
    for (const s of [1, -1]) { put(D, ball(.082, s * .19, .82, .06, 1, 1.15, 1), '#2a3a55'); put(D, rod([s * .19, .92, -.16], [s * .12, .9, .13], .036), '#2457d6'); put(D, ball(.042, s * .12, .9, .14), '#f4f3ee'); }
    put(D, new T.TorusGeometry(.125, .024, 10, 28).rotateX(-.55).translate(0, .89, .17), A2); put(D, cyl(.034, .034, .05, 0, .89, .17, 'z', 18), '#ffd21f'); put(D, rod([0, .7, .28], [0, .88, .18], .02), K);
    // a proper windshield: thick frame, real glass, one wiper
    const B0 = [.68, .4], B1 = [1.285, .17], len = Math.hypot(B1[0] - B0[0], B1[1] - B0[1]), tilt = -Math.atan2(B0[1] - B1[1], B1[0] - B0[0]), my = (B0[0] + B1[0]) / 2, mz = (B0[1] + B1[1]) / 2;
    for (const s of [1, -1]) put(P, rb(.06, len + .05, .07, .025, s * .325, my, mz, tilt), '#fff'); put(P, rb(.71, .07, .08, .028, 0, B0[0] + .015, B0[1] + .005, tilt), '#fff');
    const gm = new T.MeshPhysicalMaterial({ color: b.tint, roughness: .04, metalness: .1, transparent: true, opacity: .32, envMapIntensity: 1.5, depthWrite: false }), dm = add(box(.6, len - .04, .012, 0, my, mz, tilt), gm, false); dm.renderOrder = 4;
    { const w = (x, y) => [x, B0[0] + y, B0[1] - .38 * y + .02]; put(D, rod(w(.02, .06), w(-.12, .28), .008), K); put(D, rod(w(-.2, .14), w(-.05, .43), .012), K); }
    // flat surfboard roof on a single spine behind the driver
    put(D, hull(spline([[-.8, .02, .01, 1.36], [-.77, .15, .022, 1.355], [-.55, .29, .034, 1.335], [-.15, .36, .038, 1.325], [.12, .36, .036, 1.315], [.25, .33, .026, 1.295], [.27, .02, .01, 1.293]].map(q => [...q, 3.5]), 5), 32), A1);
    for (const x of [-.14, 0, .14]) put(D, rb(.05, .018, .62, .008, x, 1.366, -.18, .015), A2); put(P, rb(.17, .66, .11, .045, 0, 1.03, -.565, -.12), '#fff');
    // race number on the sides
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; { const x = cv.getContext('2d'); x.fillStyle = '#f6f4ea'; x.fillRect(6, 6, 116, 116); x.fillStyle = '#14161a'; x.font = '700 88px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.fillText(b.num, 64, 95); }
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; const nm = new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: .4 });
    for (const s of [1, -1]) { const q = new T.PlaneGeometry(.25, .25, 8, 8).rotateY(s * Math.PI / 2), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) - .04, y = p.getY(i) + .515, [w, h, c] = at(z); p.setXYZ(i, s * (w * Math.pow(Math.max(.01, 1 - Math.pow(Math.abs(y - c) / h, 5)), .2) + .008), y, z); } q.computeVertexNormals(); add(q, nm, false); }
    // two toy rockets strapped to the tail
    for (const s of [1, -1]) { put(D, hull(spline([[-1.1, .075, .075, 0], [-1.0, .092, .092, 0], [-.7, .095, .095, 0], [-.5, .06, .06, 0], [-.4, .008, .008, 0]], 5), 24).translate(s * .27, .84, 0), A2); put(D, cyl(.066, .105, .1, s * .27, .84, -1.13, 'z', 26), C); put(D, cyl(.09, .09, .012, s * .27, .84, -1.183, 'z', 26), '#2a0d04'); for (const z of [-.62, -.9]) put(D, new T.TorusGeometry(.097, .014, 8, 26).translate(s * .27, .84, z), K); for (const a of [.9, 2.3]) put(D, rb(.012, .11, .16, .005, s * (.27 + Math.sin(a) * .12), .84 + Math.cos(a) * .12, -1.0, 0, 0, -s * a), A1); put(D, rb(.05, .12, .3, .02, s * .27, .74, -.72), K); }
    if (b.spoiler !== 'none') { put(P, rb(1.5, .035, .3, .015, 0, 1.6, -.86, .17), '#fff'); for (const s of [1, -1]) { put(D, rb(.025, .22, .38, .01, s * .75, 1.62, -.86), A2); put(D, rod([s * .12, 1.33, -.62], [s * .2, 1.59, -.82], .02), K); } }
    add(merge(P), flat); add(merge(D), HQ ? CarDetail.mats().gloss : M.dark);
    const hm = new T.MeshStandardMaterial({ color: '#fff', emissive: b.hl || '#fff3d8', emissiveIntensity: .7, roughness: .2 }), tm = new T.MeshStandardMaterial({ color: '#7a0d0d', emissive: '#ff1a0d', emissiveIntensity: .35, roughness: .3 }); add(merge(hl), hm, false); add(merge(tl), tm, false);
    // three wheels
    const R = sp.wr, wheels = [], wm = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .05 }), wheel = w => { const l = [[cyl(R - .012, R - .012, w, 0, 0, 0, 'x', HQ ? 36 : 20), '#17181a'], [cyl(R - .06, R - .06, w + .014, 0, 0, 0, 'x', 30), b.rim], [cyl(.045, .045, w + .05, 0, 0, 0, 'x', 6), A2]]; for (let i = 0; i < 14; i++) l.push([box(w * .96, .02, .045).translate(0, R - .012, 0).rotateX(i / 14 * Math.PI * 2), '#17181a']); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; l.push([cyl(.02, .02, w + .022, 0, Math.sin(a) * .088, Math.cos(a) * .088, 'x', 12), K]); } return merge(l); }, wf = wheel(.17), wb = wheel(.3);
    for (const [x, z, f] of [[.6, sp.zf, 1], [-.6, sp.zf, 1], [0, sp.zf - sp.wb, 0]]) { const piv = new T.Group(), inner = new T.Group(), m = new T.Mesh(f ? wf : wb, wm); m.castShadow = true; inner.add(m); piv.add(inner); piv.position.set(x, R, z); g.add(piv); wheels.push({ piv, inner, f, s: Math.sign(x) || 1, z }); }
    // the wind-up key turns with the back wheel
    { const piv = new T.Group(), inner = new T.Group(), k = [[rod([0, 0, 0], [.2, 0, 0], .022), '#e0b23a']]; for (const s of [1, -1]) k.push([new T.TorusGeometry(.085, .024, 10, 28).rotateY(Math.PI / 2).translate(.24, 0, s * .1), '#e0b23a']); const m = new T.Mesh(merge(k), new T.MeshStandardMaterial({ vertexColors: true, metalness: .8, roughness: .25 })); m.castShadow = true; inner.add(m); piv.rotation.y = Math.PI / 2; piv.position.set(0, .52, -.9); piv.add(inner); body.add(piv); wheels.push({ piv, inner, f: 0, s: 1, z: -.9 }); }
    body.position.y = -b.ride * .005; const under = [], pl = (w, l, o, y) => { const m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, ...o })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1; g.add(m); under.push(m); };
    if (b.glow) pl(2.4, 3, { color: b.glow, blending: T.AdditiveBlending, opacity: .8 }, .06); pl(1.7, 2.4, { color: '#000', opacity: .6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }, .045);
    const keep = HQ ? Object.values(CarDetail.mats()) : [];
    return { g, body, under, wheels, swheel: null, fit: null, spec: sp, head: hm, tail: tm, L: sp.L, wr: R, F: sp.L / 2, baseY: body.position.y, dispose() { g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== M.dark && !keep.includes(o.material)) o.material.dispose(); } }); tx.dispose(); } };
  }
  window.Tiny = { build };
}
