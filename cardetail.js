// High-detail car parts: interior and driver, lamps, grille, trim, brakes, tires, and paint that mirrors its surroundings.
{
  const T = THREE, clamp = Physics.clamp, C = Cars;
  // Box with rounded, smoothly shaded edges
  function rbox(w, h, d, r, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = new T.BoxGeometry(1, 1, 1, 4, 4, 4), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], a = [0, 0, 0], q = [0, 0, 0]; r = Math.min(r, H[0], H[1], H[2]);
    for (let i = 0; i < p.count; i++) { let l = 0; for (let k = 0; k < 3; k++) { const u = p.getComponent(i, k) * 2, m = Math.abs(u); a[k] = Math.sign(u) * (m > .75 ? H[k] : m > .25 ? H[k] - r : 0); const c = clamp(a[k], r - H[k], H[k] - r); q[k] = a[k] - c; a[k] = c; l += q[k] * q[k]; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) { p.setComponent(i, k, a[k] + q[k] / l * r); n.setComponent(i, k, q[k] / l); } }
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g;
  }
  const tube = (pts, r, seg = 40, closed = false) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), closed), seg, r, 6, closed);
  const cyl = (r1, r2, l, x, y, z, n = 24) => { const g = new T.CylinderGeometry(r1, r2, l, n); g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; };
  const ring = (r, t, x, y, z, n = 32) => { const g = new T.TorusGeometry(r, t, 10, n); g.translate(x, y, z); return g; };
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new T.SphereGeometry(r, 24, 16); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
  // Rounded bar running across the car, with enough slices to wrap around the corners
  function sweep(w, h, d, r, x, y, z, taper = 0, n = 30) {
    const P = [], I = [], sec = [], k = 4; r = Math.min(r, h / 2, d / 2); for (const [sy, sz, a0] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) for (let i = 0; i <= k; i++) { const a = (a0 + i / k) * Math.PI / 2; sec.push([sy * (h / 2 - r) + r * Math.sin(a), sz * (d / 2 - r) + r * Math.cos(a)]); }
    const m = sec.length; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, f = 1 - taper * Math.pow(Math.abs(u), 6), e = i === 0 || i === n ? .55 : 1; for (const [a, b] of sec) P.push(x + u * w / 2, y + a * f * e, z + b * f * e); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; I.push(a, a + m, b, b, a + m, b + m); } for (const [o, q] of [[0, 1], [n * m, 0]]) for (let j = 1; j < m - 1; j++) q ? I.push(o, o + j, o + j + 1) : I.push(o, o + j + 1, o + j);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const canvasTex = (w, h, f, srgb = true, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

  // ---- shading: live cube map reflections, water beads in the rain, glass that turns mirror-like at an angle ----
  function shine(m, kind = 'paint') {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, Noise.U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp,vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=objectNormal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOp,vOn;uniform samplerCube uCube;uniform float uCubeOn,uWet,uT;uniform mat4 uCarM;
vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
vec2 beads(vec2 p){vec2 o=vec2(0.);for(int k=0;k<2;k++){float s=k==0?34.:71.;vec2 q=p*s,i=floor(q),f=fract(q),r=h2(i+float(k)*17.),c=.25+.5*r;vec2 d=f-c;float R=.12+.2*fract(r.x*7.3+r.y*3.1),l=length(d);if(l<R&&r.y>.25)o+=d/R*.75;}return o;}`)
        .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
#ifdef BEADS
if(uWet>.5){vec3 an=abs(vOn);vec2 b;vec3 o3;if(an.y>.55){b=beads(vOp.xz);o3=vec3(b.x,0.,b.y);}else{b=beads(vec2(vOp.z,vOp.y*.8+floor(vOp.z*34.)*.37));o3=vec3(0.,b.y,b.x);}vec3 wv=(viewMatrix*uCarM*vec4(o3,0.)).xyz;float bk=1.-smoothstep(4.,16.,length(vViewPosition));normal=normalize(normal+wv*.12*bk);
#ifdef USE_CLEARCOAT
clearcoatNormal=normalize(clearcoatNormal+wv*.34*bk);
#endif
}
#endif`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
if(uCubeOn>.5){vec3 rb=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);radiance=mix(radiance,textureLod(uCube,rb,sqrt(material.roughness)*7.).rgb,1.-smoothstep(.35,.7,material.roughness));
#ifdef USE_CLEARCOAT
vec3 rc=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);clearcoatRadiance=textureLod(uCube,rc,.6).rgb;
#endif
}`)
        .replace('#include <opaque_fragment>', kind === 'glass' ? 'float fg=.04+.96*pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);diffuseColor.a=clamp(diffuseColor.a+fg,0.,1.);\n#include <opaque_fragment>' : '#include <opaque_fragment>');
    };
    m.defines = { ...m.defines }; if (kind !== 'plain') m.defines.BEADS = ''; m.customProgramCacheKey = () => 'shine-' + kind; return m;
  }

  // ---- shared materials ----
  const K = {}; function mats() {
    if (K.trim) return K;
    K.trim = shine(new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .05 }), 'plain'); K.gloss = shine(new T.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .3 }), 'plain');
    K.chrome = shine(new T.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: 1 }), 'plain'); K.cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 }); K.liner = new T.MeshStandardMaterial({ color: '#141618', roughness: 1, side: T.BackSide }); K.none = new T.MeshBasicMaterial({ visible: false });
    K.lens = shine(new T.MeshStandardMaterial({ color: '#dfeaf0', roughness: .02, metalness: 0, transparent: true, opacity: .1, depthWrite: false }), 'glass'); K.red = shine(new T.MeshStandardMaterial({ color: '#8c0a08', roughness: .05, transparent: true, opacity: .55, depthWrite: false }), 'glass');
    const hex = (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 5; const s = w / 8; for (let j = -1; j < 10; j++) for (let i = -1; i < 9; i++) { const cx = i * s + (j % 2 ? s / 2 : 0), cy = j * s * .866; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; x.lineTo(cx + Math.cos(a) * s * .56, cy + Math.sin(a) * s * .56); } x.closePath(); x.stroke(); } };
    K.mesh = new T.MeshStandardMaterial({ map: canvasTex(256, 222, hex, true, true), color: '#33373a', alphaTest: .4, roughness: .35, metalness: .7, side: T.DoubleSide });
    K.disc = new T.MeshStandardMaterial({ roughness: .32, metalness: .9, map: canvasTex(256, 256, (x, w) => { x.fillStyle = '#8f9498'; x.fillRect(0, 0, w, w); x.translate(128, 128); for (let r = 40; r < 128; r += 2) { x.strokeStyle = `rgba(${r % 4 ? 255 : 0},${r % 4 ? 255 : 0},${r % 4 ? 255 : 0},.09)`; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } x.fillStyle = '#0b0c0d'; for (let i = 0; i < 24; i++) for (let k = 0; k < 3; k++) { const a = i / 24 * 6.2832 + k * .13, r = 72 + k * 17; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, 3.6, 0, 7); x.fill(); } x.fillStyle = '#2b2e31'; x.beginPath(); x.arc(0, 0, 52, 0, 7); x.fill(); }) });
    return K;
  }

  // Tire: rounded shoulders, tread blocks, raised sidewall lettering
  let tyT; function tyreMat() {
    if (tyT) return tyT; const draw = bump => (x, w, h) => {
      x.fillStyle = bump ? '#808080' : '#1a1b1d'; x.fillRect(0, 0, w, h); const a = h * .3, b = h * .7;
      x.fillStyle = bump ? '#202020' : '#0c0d0e'; for (const q of [.38, .46, .54, .62]) x.fillRect(0, h * q - 3, w, 6); for (let i = 0; i < 72; i++) { const u = i * w / 72; x.save(); x.translate(u, 0); x.transform(1, 0, .22, 1, 0, 0); x.fillRect(-20, a, 5, h * .1); x.fillRect(-10, h * .47, 4, h * .06); x.restore(); x.save(); x.translate(u, 0); x.transform(1, 0, -.22, 1, 0, 0); x.fillRect(48, b - h * .1, 5, h * .1); x.restore(); }
      x.strokeStyle = bump ? '#a8a8a8' : '#222427'; x.lineWidth = 2; for (const q of [.06, .24, .76, .94]) { x.beginPath(); x.moveTo(0, h * q); x.lineTo(w, h * q); x.stroke(); }
      x.fillStyle = bump ? '#c8c8c8' : '#55575a'; x.font = `800 ${h * .066}px "Barlow Condensed", Arial Narrow, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 4; i++) for (const q of [.15, .85]) { x.save(); x.translate((i + .5) * w / 4, h * q); if (q < .5) x.rotate(Math.PI); x.scale(1.25, 1); x.fillText(i % 2 ? 'DRIFT COMPOUND' : 'SIDEWINDER', 0, 0); x.restore(); }
    };
    return tyT = new T.MeshStandardMaterial({ map: canvasTex(2048, 256, draw(false)), bumpMap: canvasTex(2048, 256, draw(true), false), bumpScale: 2.2, roughness: .86 });
  }
  function wheel(sp, b) {
    const R = sp.wr, W = .25 + .03 * Math.min(2, +b.kit) + .03 * (+b.width || 0), r = R * [.68, .74, .8][b.rimsize ?? 1], h = W / 2, sy = h - .05, rim = [], bolts = [], P = [];
    for (let i = 0; i <= 5; i++) P.push([r + (R * .955 - r) * i / 5, -h - Math.sin(i / 5 * Math.PI) * .012]); for (const [a, q] of [[.985, .9], [.998, .76], [1, .5], [1, 0], [1, -.5], [.998, -.76], [.985, -.9]]) P.push([R * a, -h * q]); for (let i = 5; i >= 0; i--) P.push([r + (R * .955 - r) * i / 5, h + Math.sin(i / 5 * Math.PI) * .012]);
    const tyre = new T.LatheGeometry(P.map(p => new T.Vector2(...p)), 72);
    const barrel = new T.LatheGeometry([[r + .006, h + .006], [r + .002, h + .014], [r - .012, h + .012], [r - .02, h - .004], [r - .028, h - .05], [r - .05, -h * .3], [r - .045, -h], [r, -h]].map(p => new T.Vector2(...p)), 72); rim.push([barrel, b.rim]);
    const spoke = (w, t, l, off = 0, tw = 0, dish = .045) => { const g = rbox(w, t, l, t * .42, off, sy, l / 2 + .02, 0, tw), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = clamp(p.getZ(i) / l, 0, 1); p.setY(i, p.getY(i) - dish * (1 - k) * (1 - k)); p.setX(i, off + (p.getX(i) - off) * (1.28 - .42 * Math.sin(k * Math.PI * .8))); } g.computeVertexNormals(); return g; };
    const sk = (n, f, c = b.rim) => { for (let i = 0; i < n; i++) for (const g of f(i)) { g.rotateY(i / n * Math.PI * 2); rim.push([g, c]); } }, L = r - .036;
    if (b.wheel === 'five') sk(5, () => [spoke(.034, .036, L, .026, .07), spoke(.034, .036, L, -.026, -.07)]);
    if (b.wheel === 'ten') sk(10, () => [spoke(.024, .036, L)]);
    if (b.wheel === 'mesh') sk(10, () => [spoke(.016, .03, L, .02, .24, .02), spoke(.016, .03, L, -.02, -.24, .02)]);
    if (b.wheel === 'tri') { sk(3, () => [spoke(.12, .034, L)]); sk(3, () => [spoke(.03, .05, L)], '#1a1c1e'); }
    if (b.wheel === 'six') sk(6, () => [spoke(.022, .036, L, .03, .03), spoke(.022, .036, L, -.03, -.03)]); if (b.wheel === 'snow') sk(7, () => [spoke(.03, .036, L * .6), spoke(.015, .03, L, .016, .17, .02), spoke(.015, .03, L, -.016, -.17, .02)]);
    if (b.wheel === 'dish') { sk(4, () => [spoke(.07, .036, L - .03, 0, 0, .1)]); rim.push([new T.TorusGeometry(r - .03, .012, 8, 60).rotateX(Math.PI / 2).translate(0, sy - .01, 0), '#e6e8ea']); }
    if (b.wheel === 'fan') { rim.push([new T.LatheGeometry([[r - .02, sy + .012], [r * .6, sy + .03], [r * .3, sy + .01], [0, sy + .01]].map(p => new T.Vector2(...p)), 60), b.rim]); sk(20, () => [rbox(.01, .014, r * .42, .004, 0, sy + .03, r * .72, 0, .35)], '#0d0e0f'); }
    if (b.wheel === 'aero') { rim.push([new T.LatheGeometry([[r - .02, sy + .01], [r * .5, sy + .022], [0, sy + .024]].map(p => new T.Vector2(...p)), 60), b.rim]); sk(5, () => [rbox(.075, .012, r * .3, .005, 0, sy + .018, r * .78, 0, .3)], '#0d0e0f'); }
    if (b.wheel === 'disc') sk(18, () => [spoke(.03, .02, L, 0, .32, .01)]);
    if (b.wheel === 'steel') { rim.push([new T.LatheGeometry([[r - .03, sy - .02], [r * .82, sy - .045], [r * .62, sy - .05], [r * .5, sy], [r * .3, sy + .012], [0, sy + .015]].map(p => new T.Vector2(...p)), 48), b.rim]); sk(10, () => { const g = new T.CylinderGeometry(.021, .021, .012, 14); g.translate(0, sy - .043, r * .73); return [g]; }, '#08090a'); }
    const hy = sy - (/steel/.test(b.wheel) ? -.012 : /mesh/.test(b.wheel) ? .02 : .042), hub = new T.CylinderGeometry(.062, .07, .04, 28); hub.translate(0, hy, 0); rim.push([hub, b.rim]); const cap = new T.SphereGeometry(.033, 20, 8, 0, 7, 0, 1.5); cap.scale(1, .5, 1); cap.translate(0, hy + .02, 0); bolts.push([cap, b.cal || '#ff4b2e']);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + .3, g = new T.CylinderGeometry(.0085, .0085, .02, 6); g.translate(Math.cos(a) * .048, hy + .024, Math.sin(a) * .048); bolts.push([g, '#c9cdd0']); } for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, g = new T.CylinderGeometry(.0045, .0045, .008, 6); g.translate(Math.cos(a) * (r - .017), h + .006, Math.sin(a) * (r - .017)); bolts.push([g, '#e6e8ea']); }
    const disc = new T.CylinderGeometry(r * .8, r * .8, .026, 48); disc.translate(0, -.012, 0); const cal = [[rbox(.075, .085, r * .82, .022), b.cal || '#ff4b2e'], [rbox(.08, .02, r * .5, .008, .002, .046, 0), '#c9ccce'], [rbox(.02, .05, r * .7, .008, -.042, -.004), '#2a2d30']]; // sits at the back edge of the disc
    const rot = g => (g.rotateZ(-Math.PI / 2), g), cg = C.merge(cal); cg.rotateX(Math.PI / 2); cg.rotateY(Math.PI / 2); cg.rotateX(Math.PI / 2); cg.translate(-.012, 0, -r * .62);
    return { tyre: rot(tyre), rim: rot(C.merge(rim)), bolts: rot(C.merge(bolts)), disc: rot(disc), cal: cg, w: W };
  }

  // ---- everything bolted to the body. Returns geometry for the glowing parts and the steering wheel ----
  function fit(o) {
    const { sp, b, S, L, F, wf, wb, hf, hb, bot, botF, add, flat } = o, M = mats(), trim = [], gloss = [], chrome = [], cloth = [], head = [], tail = [], lens = [], red = [], painted = [], mesh = [];
    const kit = +b.kit, BK = '#0d0e10', cab = sp.cabin, z0 = (cab[0][0] - .5) * L, z1 = (cab[cab.length - 1][0] - .5) * L, zp = (sp.pillar - .5) * L, roof = Math.max(...cab.map(c => c[1]));
    const box2 = (w, h, d, x, y, z, rx, ry, rz) => rbox(w, h, d, Math.min(w, h, d) * .32, x, y, z, rx, ry, rz);
    // interior
    const dashZ = z1 - .3, dashY = S.deck(dashZ) - .0, seatZ = Math.min(zp + .16, z1 - 1.05), eye = roof - .19, lf = Math.max(0, roof - 1.5), sx = Math.min(.36, sp.cw * .47);
    for (const s of [1, -1]) { cloth.push([box2(.46, .16, .52, s * sx, .6 + lf, seatZ + .16), '#1c1e21'], [box2(.46, eye - .72 - lf, .14, s * sx, (eye + .66 + lf) / 2, seatZ - .12, -.2), '#1c1e21'], [box2(.26, .13, .09, s * sx, eye - .02, seatZ - .23, -.12), '#1c1e21']); for (const q of [-.09, .09]) cloth.push([box2(.045, eye - .8 - lf, .02, s * sx + q, (eye + .66 + lf) / 2 + .01, seatZ - .035, -.2), b.paint]); }
    trim.push([box2(sp.cw * 1.72, .16, .4, 0, dashY - .02, dashZ), '#17191b'], [box2(.2, .2, .7, 0, .66, seatZ + .4), '#17191b'], [box2(.34, .09, .16, sx, dashY + .075, dashZ - .1), '#0c0d0e']); head.push([box(.2, .045, .004, sx, dashY + .07, dashZ - .184), 2], [box(.2, .1, .004, 0, dashY - .01, dashZ - .205), 2]);
    gloss.push([box2(.022, .1, .022, 0, .8, seatZ + .42), '#c9ccce'], [ball(.022, 0, .86, seatZ + .42), BK]);
    const wheelG = new T.Group(); { const w = [[ring(.165, .017, 0, 0, 0, 40), '#141618'], [box2(.3, .035, .018, 0, 0, 0), '#2c3033'], [box2(.035, .16, .018, 0, -.08, 0), '#2c3033'], [cyl(.045, .045, .03, 0, 0, -.004), '#ff4b2e']]; const m = new T.Mesh(C.merge(w), M.trim); wheelG.add(m); const hold = new T.Group(); hold.position.set(sx, dashY - .01, dashZ - .33); hold.rotation.x = .32; hold.add(wheelG); o.body.add(hold); }
    // driver
    cloth.push([ball(.2, sx, eye - .34, seatZ + .02, .95, 1.15, .62), '#e9ece8'], [box2(.44, .12, .2, sx, eye - .2, seatZ + .0), '#e9ece8']); for (const s of [1, -1]) cloth.push([tube([[sx + s * .2, eye - .22, seatZ + .03], [sx + s * .25, eye - .42, seatZ + .24], [sx + s * .15, dashY - .0, dashZ - .36]], .045, 14), '#e9ece8'], [ball(.045, sx + s * .15, dashY, dashZ - .35), '#ff4b2e']);
    gloss.push([ball(.125, sx, eye - .035, seatZ + .03, 1, 1.04, 1.12), b.paint2 === b.paint ? '#f4f3ee' : b.paint2], [ball(.118, sx, eye - .03, seatZ + .062, .95, .46, 1), '#0a0b0d']);
    if (kit) { const y = roof - .07, w = sp.tw - .05, c = '#c9ccce'; for (const s of [1, -1]) trim.push([tube([[s * w, .6, zp - .08], [s * w, y - .03, zp - .06], [s * w * .96, y - .06, Math.min(zp + .55, z1 - .5)], [s * sp.cw * .9, S.deck(z1 - .2) + .02, z1 - .22]], .017, 30), c]); trim.push([tube([[-w, y - .03, zp - .06], [w, y - .03, zp - .06]], .017, 6), c], [tube([[-w, .62, zp - .08], [w, y - .06, zp - .07]], .015, 6), c]); }
    gloss.push([box2(.19, .05, .02, 0, roof - .1, Math.min(zp + .55, z1 - .55)), '#1a1c1e']);

    // carpeted load floor and, in four-door cars, a rear bench
    if (!sp.bed) { const e = seatZ - .3, n = 9; for (let i = 0; i < n; i++) { const a = z0 + .07 + (e - z0 - .07) * i / n, c = z0 + .07 + (e - z0 - .07) * (i + 1) / n, za = (a + c) / 2; trim.push([box(Math.min(sp.cw, S.wid(za) * .9) * 1.93, .02, c - a + .004, 0, S.deck(za) + .036, za, -Math.atan2(S.deck(c) - S.deck(a), c - a)), '#17191b']); } if (sp.doors) { const q = seatZ - .78; for (const s of [1, -1]) cloth.push([box2(.56, .16, .46, s * .3, S.deck(q) + .06, q + .1), '#1c1e21'], [box2(.56, Math.max(.2, eye - S.deck(q) - .06), .14, s * .3, (eye + S.deck(q)) / 2 + .02, q - .16, -.18), '#1c1e21'], [box2(.24, .12, .08, s * .3, eye + .02, q - .22, -.1), '#1c1e21']); } }
    // window seals, wipers, antenna, handles, side repeaters
    for (const s of [1, -1]) { const p = []; for (let i = 0; i <= 16; i++) { const z = z0 + .05 + (z1 - z0 - .09) * i / 16; p.push([s * (Math.min(sp.cw, S.wid(z) * .9) + .001), S.deck(z) + .016, z]); } trim.push([tube(p, .01, 40), BK]); }
    for (const x of [.34, -.16]) { trim.push([box2(.5, .014, .016, x, S.deck(z1 - .06) + .05, z1 - .075, 0, .05, .04), BK], [cyl(.014, .014, .03, x + .24, S.deck(z1 - .03) + .02, z1 - .05, 10), BK]); }
    { const g = new T.ConeGeometry(.04, .055, 14); g.scale(.45, 1, 1.5); const zr = (cab[2][0] - .5) * L - .1; g.translate(0, roof + .045, zr); trim.push([g, BK]); }
    const hz = zp - .06 + .16; for (const s of [1, -1]) { const x = s * (S.wid(hz) * .985 + .008), y = S.deck(hz) - .17; painted.push([box2(.022, .026, .17, x, y, hz), '#fff']); const m = z1 + .16; head.push([box(.006, .022, .07, s * (S.wid(m) * .99 + .002), S.deck(m) - .2, m), 2]); if (Math.abs(m - S.zf) < S.R + .1) head.pop(); }
    // rolled wheel-arch lips
    for (const s of [1, -1]) for (const c of [S.zf, S.zr]) { const p = []; for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI, y = sp.wr + Math.sin(a) * (S.R + .003), z = c + Math.cos(a) * (S.R + .003); if (y > S.bot + .03) p.push([s * (S.wid(z) * .985 - .002), y, z]); } (kit > 1 ? trim : painted).push([tube(p, .013, 48), kit > 1 ? BK : '#fff']); }
    // side skirts and vents behind the front wheels
    for (const s of [1, -1]) { const len = sp.wb - S.R * 2 + .02; trim.push([box2(.07, .07, len, s * (S.wid(0) - .015), S.bot + .015, (S.zf + S.zr) / 2), BK]); const vz = S.zf - S.R - .13; if (kit) for (let i = 0; i < 3; i++) trim.push([box2(.014, .016, .15, s * (S.wid(vz) + .001), .5 + i * .045, vz, .5), BK]); }

    const seg = (w, h, d, x, y, z) => { const g = new T.BoxGeometry(w, h, d, 24, 1, 1); g.translate(x, y, z); return g; };
    // nose: grille, intakes, badge, splitter, tow hook
    const gh = Math.max(.1, (hf - botF) * .42), gy = botF + (hf - botF) * .27, gw = wf * 1.12, mw = (w, h, x, y, z) => { const g = new T.PlaneGeometry(w, h, 24, 2), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / .16, u.getY(i) * h / .14); g.translate(x, y, z); mesh.push(g); };
    const nose = sp.nose || 'wide', hole = (w, h, x, y) => { const g = new T.PlaneGeometry(w + .02, h + .02, 24, 2); g.translate(x, y, F + .003); trim.push([g, '#030304']); mw(w, h, x, y, F + .0145); }, rim = (w, h, x, y, m = gloss, c = BK, t = .02) => { for (const q of [1, -1]) { m.push([sweep(w + t * 2, t, .036, .008, x, y + q * (h / 2 + t / 2), F + .008), c]); m.push([rbox(t, h + t, .036, .008, x + q * (w / 2 + t / 2), y, F + .008), c]); } }, side = (h, y) => { for (const s of [1, -1]) { gloss.push([box2(.17, h, .04, s * wf * .79, y, F - .01), '#050506']); for (let i = 0; i < 3; i++) gloss.push([rbox(.165, .009, .03, .004, s * wf * .79, y + (i - 1) * h * .3, F + .01, .4), BK]); head.push([cyl(.021, .021, .012, s * wf * .79, y + h * .1, F + .014, 18), 1]); chrome.push([ring(.024, .003, s * wf * .79, y + h * .1, F + .018), '#cfd4d7']); } };
    if (nose === 'wide') { hole(gw, gh, 0, gy); rim(gw, gh, 0, gy); for (let i = 1; i < 3; i++) gloss.push([sweep(gw, .008, .02, .004, 0, gy - gh / 2 + gh * i / 3, F + .02), BK]); side(gh * .8, gy - .01); }
    if (nose === 'bars') { const h2 = .11, y2 = hf - .135, w2 = wf * .86; hole(w2, h2, 0, y2); rim(w2, h2, 0, y2, chrome, '#c4c9cc', .012); for (let i = 1; i < 5; i++) gloss.push([sweep(w2, .007, .022, .003, 0, y2 - h2 / 2 + h2 * i / 5, F + .016), '#1b1e20']); const h3 = gh * .8; hole(gw * .82, h3, 0, gy - .03); rim(gw * .82, h3, 0, gy - .03); side(h3 * .8, gy - .03); }
    if (nose === 'smooth') { painted.push([sweep(wf * 1.5, .1, .05, .024, 0, gy + .02, F + .002, .3), '#fff']); const h3 = gh * .42; hole(gw * 1.1, h3, 0, botF + h3 * .75); rim(gw * 1.1, h3, 0, botF + h3 * .75); gloss.push([sweep(wf * 1.7, .014, .02, .006, 0, hf - .07, F + .004), '#050607']); }
    if (nose === 'slot') { const h2 = .165, y2 = hf - .13, w2 = wf * 1.72; hole(w2, h2, 0, y2); rim(w2, h2, 0, y2, chrome, '#c4c9cc', .014); for (let i = 1; i < 4; i++) gloss.push([sweep(w2, .007, .024, .003, 0, y2 - h2 / 2 + h2 * i / 4, F + .012), '#15181a']); chrome.push([sweep(wf * 1.96, .085, .1, .036, 0, botF + (hf - botF) * .42, F + .012, .25), '#d8dde0']); hole(gw * .9, gh * .5, 0, botF + gh * .42); side(gh * .5, botF + gh * .42); }
    if (nose === 'twin') { const h2 = gh * 1.25, w2 = wf * .5, y2 = botF + (hf - botF) * .46; for (const s of [1, -1]) { hole(w2, h2, s * wf * .285, y2); rim(w2, h2, s * wf * .285, y2, gloss, BK, .018); for (let i = 1; i < 8; i++) gloss.push([rbox(.006, h2, .022, .003, s * wf * .285 + (i / 8 - .5) * w2, y2, F + .02), '#1d2022']); } side(gh * 1.1, gy + .02); }
    if (nose === 'duct') { const w2 = wf * .56, h2 = gh * 1.05; for (const s of [1, -1]) { hole(w2, h2, s * wf * .6, gy); rim(w2, h2, s * wf * .6, gy); for (let i = 0; i < 2; i++) gloss.push([rbox(w2, .01, .05, .005, s * wf * .6, gy + (i - .5) * h2 * .36, F + .008, .3), BK]); head.push([cyl(.018, .018, .012, s * wf * .86, gy, F + .022, 16), 1]); } painted.push([sweep(wf * .5, .02, .06, .009, 0, gy + h2 * .5, F + .012), '#fff']); }
    if (nose === 'block') { const h2 = (hf - botF) * .34, y2 = hf - .07 - h2 / 2, w2 = wf * 1.06; hole(w2, h2, 0, y2); rim(w2, h2, 0, y2, trim, BK, .03); for (let i = 1; i < 3; i++) trim.push([sweep(w2, .034, .035, .01, 0, y2 - h2 / 2 + h2 * i / 3, F + .016), '#17191b']); trim.push([sweep(wf * 1.98, .16, .15, .04, 0, botF + .13, F + .03, .2), '#17191b']); for (const s of [1, -1]) { head.push([cyl(.04, .04, .012, s * wf * .62, botF + .14, F + .11, 20), 1]); chrome.push([ring(.044, .006, s * wf * .62, botF + .14, F + .112), '#aeb4b8']); gloss.push([box2(.05, .06, .06, s * wf * .36, botF + .1, F + .12), '#c0271a']); } }
    trim.push([sweep(wf * 1.86, .022, .17, .009, 0, botF - .012, F - .045), BK]); chrome.push([cyl(.03, .03, .012, 0, hf - .055, F + .004), '#dfe3e6'], [ring(.03, .004, 0, hf - .055, F + .01), '#fff']); gloss.push([cyl(.027, .027, .004, 0, hf - .055, F + .011), '#14181b']); gloss.push([ring(.017, .005, wf * .36, gy - gh / 2 - .03, F + .012), '#7d1c12']);

    // lamps
{ const q = window.CarStyle.lights({ sp, S, F, wf, wb, hf, hb, hq: true }); for (const g of q.head) head.push([g, 1]); for (const g of q.amber) head.push([g, 2]); for (const g of q.tail) tail.push([g, 1]); for (const g of q.dark) gloss.push([g, '#07080a']); for (const g of q.chrome) chrome.push([g, '#dfe3e6']); for (const g of q.painted) painted.push([g, '#fff']); lens.push(...q.lens); red.push(...q.red);
      const to = { gloss, trim, chrome, painted }; CarStyle.sides({ sp, S, F, hq: true }, (k, g, c) => to[k].push([g, c])); CarStyle.nose(nose, { wf, hf, botF, gh, gy, F, hole, rim, sweep, rbox, gloss, chrome, trim, painted, cyl, ringAt: ring }); }
    for (const s of [1, -1]) {
      const x = s * wb;
      // exhaust, mirror glass
{ const ex = b.exhaust || 'stock', tip = ex === 'titan' ? '#8d86e8' : '#b7bcc0', pipeAt = (px, py, r, l = .16) => { chrome.push([ring(r * 1.02, .009, px, py, -F - .105), ex === 'titan' ? '#c58be0' : '#e2e6e8']); const q = new T.CylinderGeometry(r + .001, r - .005, l, 26, 1, true); q.rotateX(Math.PI / 2); q.translate(px, py, -F - .03); chrome.push([q, tip]); trim.push([cyl(r - .005, r - .005, .01, px, py, -F - .06), '#040404']); }; if (sp.ev) { } else if (ex === 'center') pipeAt(s * .075, bot + .09, .058); else if (ex === 'side') { const z = S.zr + S.R + .22, px = s * (S.wid(z) + .02); for (const q of [0, .13]) { const g = new T.CylinderGeometry(.042, .042, .2, 20, 1, true); g.rotateZ(Math.PI / 2); g.translate(px, S.bot + .1, z + q); chrome.push([g, '#b7bcc0']); trim.push([new T.CylinderGeometry(.038, .038, .01, 18).rotateZ(Math.PI / 2).translate(px + s * .05, S.bot + .1, z + q), '#040404']); } } else { pipeAt(x * .58, bot + .02, ex === 'quad' ? .046 : ex === 'titan' ? .062 : .052); if (ex === 'quad') pipeAt(x * .58 - s * .115, bot + .02, .046); } }
      const mz = z1 - .42, mx = s * (sp.cw + .16); chrome.push([ball(.088, mx, S.deck(mz) + .1, mz - .034, 1, .62, .32), '#eef2f4']); head.push([box(.09, .008, .006, mx + s * .015, S.deck(mz) + .095, mz + .062), 2]);
    }
    // rear bumper, boot lip and shut line, set-back plate, reflectors
    if (!sp.bed && sp.nose !== 'block') { painted.push([sweep(wb * 1.93, (hb - bot) * .3, .075, .03, 0, bot + (hb - bot) * .2, -F + .006, .3), '#fff']); trim.push([sweep(wb * 1.7, .006, .012, .002, 0, bot + (hb - bot) * .365, -F - .003), '#050506']); } else trim.push([sweep(wb * 1.96, .15, .14, .035, 0, bot + .07, -F - .01, .2), '#17191b'], [sweep(wb * 1.2, .012, .1, .004, 0, bot + .15, -F - .02), '#2b2e31']);
    const X = sp.extra || []; if (X.includes('lip') && (b.spoiler || 'none') === 'none') painted.push([sweep(wb * 1.66, .028, .1, .012, 0, hb + .012, -F + .05, .5), '#fff']);
    for (const s of [1, -1]) tail.push([rbox(.12, .022, .012, .004, s * wb * .76, bot + (hb - bot) * .2, -F - .036), 1]);
    // underbody: exhaust run, silencer, axles, gearbox, floor braces. Seen on jumps
    { const u = S.bot + .018, zc = (S.zf + S.zr) / 2; for (const s of [1, -1]) { chrome.push([tube([[s * .1, u, S.zf - .2], [s * .13, u - .004, zc], [s * .2, u, S.zr + .4], [s * wb * .52, u + .03, S.zr - .35], [s * wb * .58, bot + .01, -F + .12]], .028, 40), '#8c9195']); trim.push([tube([[s * .12, u + .05, S.zf], [s * (sp.W - .22), sp.wr, S.zf]], .026, 6), '#3a3e41'], [tube([[s * .12, u + .05, S.zr], [s * (sp.W - .22), sp.wr, S.zr]], .03, 6), '#3a3e41'], [tube([[s * .3, u, S.zf - .28], [s * (sp.W - .24), sp.wr - .09, S.zf]], .018, 6), '#53585c'], [tube([[s * .3, u, S.zr + .3], [s * (sp.W - .24), sp.wr - .09, S.zr]], .018, 6), '#53585c'], [box2(.03, .03, sp.wb * .62, s * .5, u, zc), '#202326']); const co = []; for (let i = 0; i <= 56; i++) { const a = i / 56 * 6.283 * 6; co.push([s * (sp.W - .34) + Math.cos(a) * .045, sp.wr - .04 + i / 56 * .3, S.zr + Math.sin(a) * .045]); } trim.push([tube(co, .008, 120), '#c0271a']); } chrome.push([rbox(wb * .9, .09, .26, .04, 0, u + .02, -F + .42), '#7d8286']); trim.push([ball(.13, 0, u + .05, S.zr, 1, .6, 1), '#33373a'], [rbox(.26, .08, .7, .035, 0, u + .02, S.zf - .5), '#42474a'], [rbox(sp.W * 1.1, .02, .06, .008, 0, u, zc + .35), '#2a2d30'], [rbox(sp.W * 1.1, .02, .06, .008, 0, u, zc - .4), '#2a2d30']); }
    // cowl vents, washer jets, fuel cap ring, roof seams, door edges
    for (let i = -6; i <= 6; i++) trim.push([rbox(.045, .006, .05, .002, i * .075, S.deck(z1 + .05) + .028, z1 + .045), BK]); for (const s of [1, -1]) { trim.push([rbox(.03, .012, .024, .005, s * .26, S.deck(z1 + .2) + .03, z1 + .2), BK]); const p = [], a = (cab[1][0] - .5) * L + .04, e = (cab[3][0] - .5) * L - .04, ry = t => { t = t / L + .5; for (let i = 1; i < cab.length; i++) if (t <= cab[i][0]) return cab[i - 1][1] + (cab[i][1] - cab[i - 1][1]) * (t - cab[i - 1][0]) / (cab[i][0] - cab[i - 1][0]); return cab[cab.length - 1][1]; }; for (let i = 0; i <= 10; i++) { const z = a + (e - a) * i / 10; p.push([s * sp.tw * .88, ry(z) + .008, z]); } trim.push([tube(p, .006, 30), BK]);
      if (X.includes('rails') || X.includes('rack')) { const h = X.includes('rack') ? .09 : .05, r = p.map(q => [q[0], q[1] + h, q[2]]); chrome.push([tube(r, .014, 30), '#2a2d30']); for (const k of [0, 5, 10]) trim.push([rbox(.03, h, .06, .01, p[k][0], p[k][1] + h / 2, p[k][2]), BK]); if (X.includes('rack') && s > 0) { for (let i = 0; i <= 10; i++) trim.push([tube([[p[i][0], p[i][1] + h, p[i][2]], [-p[i][0], p[i][1] + h, p[i][2]]], .011, 4), '#1d2022']); const f = p[10]; trim.push([rbox(sp.tw * 1.6, .075, .06, .02, 0, f[1] + h + .05, f[2] + .02), BK]); for (let i = -4; i <= 4; i++) head.push([cyl(.026, .026, .01, i * sp.tw * .17, f[1] + h + .05, f[2] + .054, 14), 1]); trim.push([rbox(.5, .2, .34, .03, -.2, p[4][1] + h + .11, p[4][2]), '#4a4f3a'], [rbox(.3, .26, .16, .03, .34, p[3][1] + h + .14, p[3][2]), '#a3271b']); } } }
    if (sp.doors) { const hz2 = S.zr + sp.wr + .34; for (const s of [1, -1]) painted.push([box2(.022, .026, .17, s * (S.wid(hz2) * .985 + .008), S.deck(hz2) - .17, hz2), '#fff']); }
    if (X.includes('spare')) { const y = bot + (hb - bot) * .72 + .06, R = sp.wr * .92, t = new T.LatheGeometry([[R * .6, -.1], [R * .95, -.1], [R, -.06], [R, .06], [R * .95, .1], [R * .6, .1]].map(p => new T.Vector2(...p)), 40); t.rotateX(Math.PI / 2); t.translate(0, y, -F - .15); trim.push([t, '#141516'], [cyl(R * .62, R * .62, .15, 0, y, -F - .14, 30), '#2f3336']); gloss.push([ring(R * .5, .02, 0, y, -F - .22), '#c9ccce'], [cyl(.05, .06, .05, 0, y, -F - .24, 20), '#c9ccce']); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; gloss.push([rbox(.05, R * .42, .03, .01, Math.sin(a) * R * .28, y + Math.cos(a) * R * .28, -F - .225, 0, 0, -a), '#c9ccce']); } }
    if (X.includes('baja')) { const y = roof + .1, zr = S.zr, w = sp.W * .72; for (const s of [1, -1]) trim.push([tube([[s * w, S.deck(zp) - .1, zp - .12], [s * w * .9, roof + .02, zp - .1], [s * w * .8, S.deck(zr) + .34, zr - .1], [s * w * .8, S.deck(-F + .3), -F + .35]], .032, 40), '#c9ccce']); trim.push([tube([[-w * .9, roof + .02, zp - .1], [w * .9, roof + .02, zp - .1]], .032, 6), '#c9ccce'], [rbox(w * 1.7, .1, .08, .025, 0, y + .04, zp + .02), BK]); for (let i = -2; i <= 2; i++) { head.push([cyl(.045, .045, .012, i * w * .34, y + .04, zp + .066, 18), 1]); chrome.push([ring(.048, .006, i * w * .34, y + .04, zp + .068), '#aeb4b8']); } for (const s of [1, -1]) { const t = new T.LatheGeometry([[.24, -.1], [.38, -.1], [.4, -.05], [.4, .05], [.38, .1], [.24, .1]].map(p => new T.Vector2(...p)), 32); t.rotateX(-.35); t.translate(s * .3, S.deck(zr) + .22, zr - .25); if (s > 0) trim.push([t, '#141516']); } }
    if (X.includes('bull')) { const y = botF + .12, z = F + .2, w = wf * .62; trim.push([tube([[-w, y, F + .08], [-w, y + .02, z], [-w, y + .42, z + .01], [-w * .7, y + .5, z], [w * .7, y + .5, z], [w, y + .42, z + .01], [w, y + .02, z], [w, y, F + .08]], .027, 70), '#1d2022'], [tube([[-w, y + .24, z + .01], [w, y + .24, z + .01]], .022, 6), '#1d2022'], [rbox(.34, .1, .12, .03, 0, y + .02, z - .03), '#33373a']); chrome.push([cyl(.04, .04, .2, 0, y + .02, z + .0, 18), '#8c9195']); }
    if (X.includes('snorkel')) { const zx = z1 - .02, x = -(sp.cw + .03); trim.push([tube([[-S.wid(z1 + .25) * .98, S.deck(z1 + .25) - .08, z1 + .25], [x - .02, S.deck(z1) + .06, zx], [-(sp.tw + .1), roof - .12, z1 - .5], [-(sp.tw + .08), roof + .06, z1 - .56]], .035, 40), BK], [rbox(.09, .1, .12, .025, -(sp.tw + .08), roof + .1, z1 - .54), BK]); }
    if (X.includes('louvre')) { const a = (cab[0][0] - .5) * L; for (let i = 0; i < 6; i++) { const z = a + .1 - i * .085; if (z < -F + .28) break; trim.push([rbox(sp.W * (1.0 - i * .04), .014, .07, .005, 0, Math.max(S.deck(z), z > a ? S.deck(a) + (z - a) * .55 : 0) + .022, z, -.2), BK]); } }
    if (X.includes('fin')) { const z = -.45, h = roof + .02, f = new T.Shape([[0, 0], [1.15, -.02], [1.15, .22], [.95, .24], [0, .03]].map(p => new T.Vector2(...p))), g = new T.ExtrudeGeometry(f, { depth: .016, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 1 }); g.rotateY(Math.PI / 2); g.translate(-.008, S.deck(z - .5) + .03, z - .02); painted.push([g, '#fff']); gloss.push([rbox(.34, .14, .42, .05, 0, roof - .02, -.12), BK]); painted.push([rbox(.38, .035, .46, .016, 0, roof + .058, -.13), '#fff']); }
    if (X.includes('canards')) for (const s of [1, -1]) for (const q of [0, .11]) trim.push([rbox(.12, .012, .24, .005, s * (S.wid(F - .3) - .01), botF + .16 + q, F - .34, .25, 0, s * .12), BK]);
    // tail: diffuser fins, third brake light, plate frame and lights, model badge
    for (let i = -3; i <= 3; i++) trim.push([rbox(.014, .12, .3, .005, i * wb * .16, S.bot + .1, -F + .1, .3), BK]); const tz = z0 + .16; tail.push([box(.26, .012, .012, 0, roof - .045 - (roof - S.deck(tz)) * .0, (cab[1][0] - .5) * L - .02), 1]);
    trim.push([rbox(.5, .15, .02, .008, 0, bot + (hb - bot) * .42, -F + .004), BK]); chrome.push([rbox(.16, .02, .008, .003, -wb * .5, hb - .27, -F - .006), '#dfe3e6']);
    const fc = zp - .55; if (fc > -F + .35) { const g = new T.CylinderGeometry(.062, .062, .012, 28); g.rotateZ(Math.PI / 2); g.translate(-S.wid(fc) * .985, S.deck(fc) - .2, fc); if (Math.abs(fc - S.zr) > S.R + .08 || S.deck(fc) - .27 > sp.wr + S.R) chrome.push([g, '#aab0b4']); }

    const put = (l, m, sh = true) => l.length && add(C.merge(l), m, sh); put(trim, M.trim); put(gloss, M.gloss, false); put(chrome, M.chrome, false); put(cloth, M.cloth, false); const pm = flat.clone(); shine(pm); put(painted, pm, false);
    for (const g of mesh) add(g, M.mesh, false); for (const g of lens) { const m = add(g, M.lens, false); m.renderOrder = 3; } for (const g of red) { const m = add(g, M.red, false); m.renderOrder = 3; }
    return { head: head.filter(h => h[1] === 1).map(h => [h[0]]), amber: head.filter(h => h[1] === 2).map(h => [h[0]]), tail: tail.map(h => [h[0]]), wheel: wheelG, z0, z1, zp, ex: [wb * .58, bot + .02, -F - .1], tl: [wb * .78, hb - .15, -F - .03] };
  }
  const box = C.box;

  // Panel gaps, vents and rivets as height, so they catch light as well as being drawn
  function relief(sp, b, w, h, VS) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), L = sp.L; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.setTransform(w / L, 0, 0, h / VS, 0, h / 2);
    const cz = t => t * L, e = sp.cabin[sp.cabin.length - 1][0], d1 = cz(e) - .32, d0 = cz(sp.pillar) - .06, nose = L * .965, scut = cz(e) + .06, tail = cz(sp.cabin[0][0]) - .03;
    for (const s of [1, -1]) for (const [lw, col] of [[.05, '#ececec'], [.04, '#c4c4c4'], [.03, '#8a8a8a'], [.02, '#4a4a4a'], [.011, '#101010']]) { x.save(); x.scale(1, s); x.strokeStyle = col; x.lineWidth = lw; x.lineJoin = 'round'; x.beginPath(); x.moveTo(d1, .9); x.lineTo(d1 + .03, 1.45); x.lineTo(d0 + .12, 1.48); x.lineTo(d0, 1.2); x.lineTo(d0, .9); x.moveTo(scut, .72); x.lineTo(nose - .1, .6); x.lineTo(nose, .45); x.lineTo(nose, 0); x.moveTo(.1, 0); x.lineTo(.1, .66); x.lineTo(Math.max(tail, .16), .68); if (sp.doors) { const q = d0 - .02, r = (sp.zf - sp.wb) + L / 2 + sp.wr * 1.2; x.moveTo(q, .9); x.lineTo(r - .18, .9); x.lineTo(r - .12, 1.12); x.lineTo(r + .12, 1.42); x.lineTo(q + .1, 1.48); } x.moveTo(.02, 1.42); x.lineTo(.3, 1.42); x.moveTo(L - .02, 1.3); x.lineTo(L - .3, 1.36); x.stroke(); x.restore(); }
    for (const s of [1, -1]) { x.fillStyle = '#555'; x.beginPath(); x.ellipse(d0 + .165, s * 1.018, .1, .03, 0, 0, 7); x.fill(); const g = x.createLinearGradient(0, s * .28, 0, s * .4); g.addColorStop(0, '#fff'); g.addColorStop(1, '#d9d9d9'); x.fillStyle = g; x.beginPath(); x.moveTo(scut, s * .28); x.lineTo(nose - .2, s * .2); x.lineTo(nose - .2, s * .3); x.lineTo(scut, s * .4); x.fill(); }
    if (+b.kit > 1) { x.fillStyle = '#fff'; } const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
  }
  window.CarDetail = { rbox, tube, shine, mats, tyreMat, wheel, fit, relief };
}
