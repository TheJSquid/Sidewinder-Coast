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
    const R = sp.wr, W = .25 + .035 * +b.kit, r = R * .74, h = W / 2, sy = h - .05, rim = [], bolts = [], P = [];
    for (let i = 0; i <= 5; i++) P.push([r + (R * .955 - r) * i / 5, -h - Math.sin(i / 5 * Math.PI) * .012]); for (const [a, q] of [[.985, .9], [.998, .76], [1, .5], [1, 0], [1, -.5], [.998, -.76], [.985, -.9]]) P.push([R * a, -h * q]); for (let i = 5; i >= 0; i--) P.push([r + (R * .955 - r) * i / 5, h + Math.sin(i / 5 * Math.PI) * .012]);
    const tyre = new T.LatheGeometry(P.map(p => new T.Vector2(...p)), 72);
    const barrel = new T.LatheGeometry([[r + .006, h + .006], [r + .002, h + .014], [r - .012, h + .012], [r - .02, h - .004], [r - .028, h - .05], [r - .05, -h * .3], [r - .045, -h], [r, -h]].map(p => new T.Vector2(...p)), 72); rim.push([barrel, b.rim]);
    const spoke = (w, t, l, off = 0, tw = 0, dish = .045) => { const g = rbox(w, t, l, t * .42, off, sy, l / 2 + .02, 0, tw), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = clamp(p.getZ(i) / l, 0, 1); p.setY(i, p.getY(i) - dish * (1 - k) * (1 - k)); p.setX(i, off + (p.getX(i) - off) * (1.28 - .42 * Math.sin(k * Math.PI * .8))); } g.computeVertexNormals(); return g; };
    const sk = (n, f, c = b.rim) => { for (let i = 0; i < n; i++) for (const g of f(i)) { g.rotateY(i / n * Math.PI * 2); rim.push([g, c]); } }, L = r - .036;
    if (b.wheel === 'five') sk(5, () => [spoke(.034, .036, L, .026, .07), spoke(.034, .036, L, -.026, -.07)]);
    if (b.wheel === 'ten') sk(10, () => [spoke(.024, .036, L)]);
    if (b.wheel === 'mesh') sk(10, () => [spoke(.016, .03, L, .02, .24, .02), spoke(.016, .03, L, -.02, -.24, .02)]);
    if (b.wheel === 'tri') { sk(3, () => [spoke(.12, .034, L)]); sk(3, () => [spoke(.03, .05, L)], '#1a1c1e'); }
    if (b.wheel === 'disc') sk(18, () => [spoke(.03, .02, L, 0, .32, .01)]);
    if (b.wheel === 'steel') { rim.push([new T.LatheGeometry([[r - .03, sy - .02], [r * .82, sy - .045], [r * .62, sy - .05], [r * .5, sy], [r * .3, sy + .012], [0, sy + .015]].map(p => new T.Vector2(...p)), 48), b.rim]); sk(10, () => { const g = new T.CylinderGeometry(.021, .021, .012, 14); g.translate(0, sy - .043, r * .73); return [g]; }, '#08090a'); }
    const hy = sy - (/steel/.test(b.wheel) ? -.012 : /mesh/.test(b.wheel) ? .02 : .042), hub = new T.CylinderGeometry(.062, .07, .04, 28); hub.translate(0, hy, 0); rim.push([hub, b.rim]); const cap = new T.SphereGeometry(.033, 20, 8, 0, 7, 0, 1.5); cap.scale(1, .5, 1); cap.translate(0, hy + .02, 0); bolts.push([cap, '#ff4b2e']);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + .3, g = new T.CylinderGeometry(.0085, .0085, .02, 6); g.translate(Math.cos(a) * .048, hy + .024, Math.sin(a) * .048); bolts.push([g, '#c9cdd0']); } for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, g = new T.CylinderGeometry(.0045, .0045, .008, 6); g.translate(Math.cos(a) * (r - .017), h + .006, Math.sin(a) * (r - .017)); bolts.push([g, '#e6e8ea']); }
    const disc = new T.CylinderGeometry(r * .8, r * .8, .026, 48); disc.translate(0, -.012, 0); const cal = [[rbox(.075, .085, r * .82, .022), '#ff4b2e'], [rbox(.08, .02, r * .5, .008, .002, .046, 0), '#c9ccce'], [rbox(.02, .05, r * .7, .008, -.042, -.004), '#2a2d30']]; // sits at the back edge of the disc
    const rot = g => (g.rotateZ(-Math.PI / 2), g), cg = C.merge(cal); cg.rotateX(Math.PI / 2); cg.rotateY(Math.PI / 2); cg.rotateX(Math.PI / 2); cg.translate(-.012, 0, -r * .62);
    return { tyre: rot(tyre), rim: rot(C.merge(rim)), bolts: rot(C.merge(bolts)), disc: rot(disc), cal: cg, w: W };
  }

  // ---- everything bolted to the body. Returns geometry for the glowing parts and the steering wheel ----
  function fit(o) {
    const { sp, b, S, L, F, wf, wb, hf, hb, bot, botF, add, flat } = o, M = mats(), trim = [], gloss = [], chrome = [], cloth = [], head = [], tail = [], lens = [], red = [], painted = [], mesh = [];
    const kit = +b.kit, BK = '#0d0e10', cab = sp.cabin, z0 = (cab[0][0] - .5) * L, z1 = (cab[cab.length - 1][0] - .5) * L, zp = (sp.pillar - .5) * L, roof = Math.max(...cab.map(c => c[1]));
    const box2 = (w, h, d, x, y, z, rx, ry, rz) => rbox(w, h, d, Math.min(w, h, d) * .32, x, y, z, rx, ry, rz);
    // interior
    const dashZ = z1 - .3, dashY = S.deck(dashZ) - .0, seatZ = Math.min(zp + .16, z1 - 1.05), eye = roof - .19, sx = Math.min(.36, sp.cw * .47);
    for (const s of [1, -1]) { cloth.push([box2(.46, .16, .52, s * sx, .6, seatZ + .16), '#1c1e21'], [box2(.46, eye - .72, .14, s * sx, (eye + .66) / 2, seatZ - .12, -.2), '#1c1e21'], [box2(.26, .13, .09, s * sx, eye - .02, seatZ - .23, -.12), '#1c1e21']); for (const q of [-.09, .09]) cloth.push([box2(.045, eye - .8, .02, s * sx + q, (eye + .66) / 2 + .01, seatZ - .035, -.2), b.paint]); }
    trim.push([box2(sp.cw * 1.72, .16, .4, 0, dashY - .02, dashZ), '#17191b'], [box2(.2, .2, .7, 0, .66, seatZ + .4), '#17191b'], [box2(.34, .09, .16, sx, dashY + .075, dashZ - .1), '#0c0d0e']); head.push([box(.2, .045, .004, sx, dashY + .07, dashZ - .184), 2], [box(.2, .1, .004, 0, dashY - .01, dashZ - .205), 2]);
    gloss.push([box2(.022, .1, .022, 0, .8, seatZ + .42), '#c9ccce'], [ball(.022, 0, .86, seatZ + .42), BK]);
    const wheelG = new T.Group(); { const w = [[ring(.165, .017, 0, 0, 0, 40), '#141618'], [box2(.3, .035, .018, 0, 0, 0), '#2c3033'], [box2(.035, .16, .018, 0, -.08, 0), '#2c3033'], [cyl(.045, .045, .03, 0, 0, -.004), '#ff4b2e']]; const m = new T.Mesh(C.merge(w), M.trim); wheelG.add(m); const hold = new T.Group(); hold.position.set(sx, dashY - .01, dashZ - .33); hold.rotation.x = .32; hold.add(wheelG); o.body.add(hold); }
    // driver
    cloth.push([ball(.2, sx, eye - .34, seatZ + .02, .95, 1.15, .62), '#e9ece8'], [box2(.44, .12, .2, sx, eye - .2, seatZ + .0), '#e9ece8']); for (const s of [1, -1]) cloth.push([tube([[sx + s * .2, eye - .22, seatZ + .03], [sx + s * .25, eye - .42, seatZ + .24], [sx + s * .15, dashY - .0, dashZ - .36]], .045, 14), '#e9ece8'], [ball(.045, sx + s * .15, dashY, dashZ - .35), '#ff4b2e']);
    gloss.push([ball(.125, sx, eye - .035, seatZ + .03, 1, 1.04, 1.12), b.paint2 === b.paint ? '#f4f3ee' : b.paint2], [ball(.118, sx, eye - .03, seatZ + .062, .95, .46, 1), '#0a0b0d']);
    if (kit) { const y = roof - .07, w = sp.tw - .05, c = '#c9ccce'; for (const s of [1, -1]) trim.push([tube([[s * w, .6, zp - .08], [s * w, y - .03, zp - .06], [s * w * .96, y - .06, Math.min(zp + .55, z1 - .5)], [s * sp.cw * .9, S.deck(z1 - .2) + .02, z1 - .22]], .017, 30), c]); trim.push([tube([[-w, y - .03, zp - .06], [w, y - .03, zp - .06]], .017, 6), c], [tube([[-w, .62, zp - .08], [w, y - .06, zp - .07]], .015, 6), c]); }
    gloss.push([box2(.19, .05, .02, 0, roof - .1, Math.min(zp + .55, z1 - .55)), '#1a1c1e']);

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
    { const g = new T.PlaneGeometry(gw + .02, gh + .02, 24, 2); g.translate(0, gy, F + .003); trim.push([g, '#030304']); } mw(gw - .02, gh - .02, 0, gy, F + .0145); for (const [w, h, x, y] of [[gw + .05, .022, 0, gy + gh / 2 + .012], [gw + .05, .022, 0, gy - gh / 2 - .012]]) gloss.push([seg(w, h, .03, x, y, F + .008), BK]);
    for (const s of [1, -1]) { gloss.push([rbox(.022, gh + .04, .05, .01, s * (gw / 2 + .014), gy, F + .008), BK], [box2(.15, gh * .8, .04, s * wf * .79, gy - .01, F - .01), '#050506']); for (let i = 0; i < 3; i++) gloss.push([rbox(.15, .009, .03, .004, s * wf * .79, gy - gh * .24 + i * gh * .24, F + .01, .4), BK]); head.push([cyl(.021, .021, .012, s * wf * .79, gy + gh * .06, F + .014, 18), 1]); }
    trim.push([seg(wf * 1.84, .02, .15, 0, botF - .012, F - .05), BK]); chrome.push([cyl(.03, .03, .012, 0, hf - .055, F + .004), '#dfe3e6'], [ring(.03, .004, 0, hf - .055, F + .01), '#fff']); gloss.push([cyl(.027, .027, .004, 0, hf - .055, F + .011), '#14181b']); gloss.push([ring(.017, .005, wf * .36, gy - gh / 2 - .03, F + .012), '#7d1c12']);

    // lamps
    const eye2 = (x, y, z, r) => { chrome.push([ring(r, r * .16, x, y, z), '#e6eaec']); const bowl = new T.SphereGeometry(r, 24, 10, 0, 7, 0, 1.35); bowl.rotateX(-Math.PI / 2); bowl.scale(1, 1, .7); bowl.translate(x, y, z - .012); chrome.push([bowl, '#aeb4b8']); head.push([ball(r * .5, x, y, z + .004, 1, 1, .7), 1]); const l = ball(r * 1.02, x, y, z + .004, 1, 1, .38); lens.push(l); };
    for (const s of [1, -1]) {
      if (sp.lamp === 'slim') { const x = s * wf * .7, y = hf - .105, rz = s * .16; gloss.push([rbox(.39, .09, .08, .024, x, y, F - .03, 0, 0, rz), '#08090a']); for (const q of [-.09, .05]) { const ex = x + s * q, ey = y + q * .16; chrome.push([ring(.027, .004, ex, ey, F + .009), '#cfd5d8']); head.push([ball(.022, ex, ey, F + .006, 1, 1, .6), 1]); } head.push([rbox(.36, .012, .014, .005, x, y - .033, F + .01, 0, 0, rz), 1], [rbox(.012, .062, .014, .005, x + s * .175, y - .004, F + .008, 0, 0, rz), 1]); lens.push(rbox(.38, .08, .045, .02, x, y, F + .002, 0, 0, rz)); }
      if (sp.lamp === 'round') { eye2(s * wf * .7, hf - .125, F + .006, .088); head.push([ring(.096, .006, s * wf * .7, hf - .125, F + .012), 1]); }
      if (sp.lamp === 'quad') { eye2(s * wf * .77, hf - .13, F + .008, .06); eye2(s * wf * .57, hf - .13, F + .008, .06); }
      const x = s * wb, led = (w, h, a, y) => tail.push([rbox(w, h, .012, .004, a, y, -F - .012), 1]);
      if (sp.tail === 'round') for (const [q, r] of [[.74, .07], [.5, .058]]) { gloss.push([cyl(r + .012, r + .012, .03, x * q, hb - .15, -F + .004), '#08090a']); chrome.push([ring(r + .008, .005, x * q, hb - .15, -F - .012), '#d5dadd']); tail.push([ring(r * .74, .01, x * q, hb - .15, -F - .014), 1], [cyl(r * .3, r * .3, .012, x * q, hb - .15, -F - .012), 1]); red.push(ball(r, x * q, hb - .15, -F - .01, 1, 1, .3)); }
      if (sp.tail === 'tall') { gloss.push([rbox(.135, .27, .05, .02, x * .85, hb - .19, -F + .006), '#08090a']); for (let i = 0; i < 4; i++) led(.1, .018, x * .85, hb - .1 - i * .056); red.push(rbox(.128, .262, .04, .018, x * .85, hb - .19, -F - .012)); }
      if (sp.tail === 'bar') { gloss.push([rbox(wb * .86, .09, .05, .02, x * .45, hb - .14, -F + .006), '#08090a']); for (let i = 0; i < 9; i++) led(wb * .078, .04, x * (.08 + i * .092), hb - .14); red.push(rbox(wb * .85, .082, .04, .016, x * .45, hb - .14, -F - .01)); }
      // exhaust, mirror glass
      chrome.push([ring(.052, .009, x * .58, bot + .02, -F - .105), '#e2e6e8']); const pipe = new T.CylinderGeometry(.053, .047, .16, 26, 1, true); pipe.rotateX(Math.PI / 2); pipe.translate(x * .58, bot + .02, -F - .03); chrome.push([pipe, '#b7bcc0']); trim.push([cyl(.047, .047, .01, x * .58, bot + .02, -F - .06), '#040404']);
      const mz = z1 - .42, mx = s * (sp.cw + .16); chrome.push([ball(.088, mx, S.deck(mz) + .1, mz - .034, 1, .62, .32), '#eef2f4']); head.push([box(.09, .008, .006, mx + s * .015, S.deck(mz) + .095, mz + .062), 2]);
    }
    // tail: diffuser fins, third brake light, plate frame and lights, model badge
    for (let i = -3; i <= 3; i++) trim.push([rbox(.014, .12, .3, .005, i * wb * .16, S.bot + .1, -F + .1, .3), BK]); const tz = z0 + .16; tail.push([box(.26, .012, .012, 0, roof - .045 - (roof - S.deck(tz)) * .0, (cab[1][0] - .5) * L - .02), 1]);
    trim.push([rbox(.5, .15, .02, .008, 0, bot + (hb - bot) * .42, -F + .004), BK]); chrome.push([rbox(.16, .02, .008, .003, -wb * .5, hb - .27, -F - .006), '#dfe3e6']);
    const fc = zp - .55; if (fc > -F + .35) { const g = new T.CylinderGeometry(.062, .062, .012, 28); g.rotateZ(Math.PI / 2); g.translate(-S.wid(fc) * .985, S.deck(fc) - .2, fc); if (Math.abs(fc - S.zr) > S.R + .08 || S.deck(fc) - .27 > sp.wr + S.R) chrome.push([g, '#aab0b4']); }

    const put = (l, m, sh = true) => l.length && add(C.merge(l), m, sh); put(trim, M.trim); put(gloss, M.gloss, false); put(chrome, M.chrome, false); put(cloth, M.cloth, false); const pm = flat.clone(); shine(pm); put(painted, pm, false);
    for (const g of mesh) add(g, M.mesh, false); for (const g of lens) { const m = add(g, M.lens, false); m.renderOrder = 3; } for (const g of red) { const m = add(g, M.red, false); m.renderOrder = 3; }
    return { head: head.filter(h => h[1] === 1).map(h => [h[0]]), amber: head.filter(h => h[1] === 2).map(h => [h[0]]), tail: tail.map(h => [h[0]]), wheel: wheelG, z0, z1, zp, ex: [wb * .58, bot + .02, -F - .1], tl: [wb * (sp.tail === 'bar' ? .8 : sp.tail === 'tall' ? .85 : .74), hb - .15, -F - .03] };
  }
  const box = C.box;

  // Panel gaps, vents and rivets as height, so they catch light as well as being drawn
  function relief(sp, b, w, h, VS) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), L = sp.L; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.setTransform(w / L, 0, 0, h / VS, 0, h / 2);
    const cz = t => t * L, e = sp.cabin[sp.cabin.length - 1][0], d1 = cz(e) - .32, d0 = cz(sp.pillar) - .06, nose = L * .965, scut = cz(e) + .06, tail = cz(sp.cabin[0][0]) - .03;
    for (const s of [1, -1]) for (const [lw, col] of [[.05, '#ececec'], [.04, '#c4c4c4'], [.03, '#8a8a8a'], [.02, '#4a4a4a'], [.011, '#101010']]) { x.save(); x.scale(1, s); x.strokeStyle = col; x.lineWidth = lw; x.lineJoin = 'round'; x.beginPath(); x.moveTo(d1, .9); x.lineTo(d1 + .03, 1.45); x.lineTo(d0 + .12, 1.48); x.lineTo(d0, 1.2); x.lineTo(d0, .9); x.moveTo(scut, .72); x.lineTo(nose - .1, .6); x.lineTo(nose, .45); x.lineTo(nose, 0); x.moveTo(.1, 0); x.lineTo(.1, .66); x.lineTo(Math.max(tail, .16), .68); x.moveTo(.02, 1.42); x.lineTo(.3, 1.42); x.moveTo(L - .02, 1.3); x.lineTo(L - .3, 1.36); x.stroke(); x.restore(); }
    for (const s of [1, -1]) { x.fillStyle = '#555'; x.beginPath(); x.ellipse(d0 + .165, s * 1.018, .1, .03, 0, 0, 7); x.fill(); const g = x.createLinearGradient(0, s * .28, 0, s * .4); g.addColorStop(0, '#fff'); g.addColorStop(1, '#d9d9d9'); x.fillStyle = g; x.beginPath(); x.moveTo(scut, s * .28); x.lineTo(nose - .2, s * .2); x.lineTo(nose - .2, s * .3); x.lineTo(scut, s * .4); x.fill(); }
    if (+b.kit > 1) { x.fillStyle = '#fff'; } const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
  }
  window.CarDetail = { rbox, tube, shine, mats, tyreMat, wheel, fit, relief };
}
