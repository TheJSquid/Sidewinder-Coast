// Procedural noise. One tiling noise field is generated at load, then every surface shader samples it
// at several unrelated scales, in world space, so nothing visibly repeats.
{
  const T = THREE, S = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches ? 256 : 512, Q = S / 256, U = { uN: { value: null }, uT: { value: 0 }, uWet: { value: 0 }, uD: { value: 1 }, uAsph: { value: null }, uGrass: { value: null }, uRefl: { value: null }, uReflM: { value: new T.Matrix4() }, uReflOn: { value: 0 }, uPlane: { value: new T.Vector4(0, 1, 0, 0) }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunC: { value: new T.Color() }, uAmbS: { value: new T.Color() }, uAmbG: { value: new T.Color() }, uCube: { value: null }, uCubeOn: { value: 0 }, uCarM: { value: new T.Matrix4() }, uRock: { value: null }, uHgt: { value: null }, uGcol: { value: null }, uMask: { value: null }, uGrid: { value: new T.Vector4() }, uCarP: { value: new T.Vector4() }, uEye: { value: new T.Vector3() }, uFar: { value: null }, uFarM: { value: new T.Matrix4() }, uFarOn: { value: 0 } };

  // Fractal value noise that wraps at the texture edge
  function field(seed, cells, octaves) {
    const out = new Float32Array(S * S); let amp = 1;
    for (let o = 0; o < octaves; o++, cells *= 2, amp *= .52) {
      const g = new Float32Array(cells * cells); let q = seed + o * 7919; for (let i = 0; i < g.length; i++) g[i] = (q = q * 16807 % 2147483647) / 2147483647;
      for (let y = 0; y < S; y++) { const v = y / S * cells, j = v | 0, b = v - j, sb = b * b * (3 - 2 * b), j1 = (j + 1) % cells; for (let x = 0; x < S; x++) { const u = x / S * cells, i = u | 0, a = u - i, sa = a * a * (3 - 2 * a), i1 = (i + 1) % cells, t = g[j * cells + i], r = g[j * cells + i1], l = g[j1 * cells + i], d = g[j1 * cells + i1]; out[y * S + x] += amp * (t + (r - t) * sa + (l - t) * sb + (t - r - l + d) * sa * sb); } }
    }
    let lo = 1e9, hi = -1e9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return out.map(v => (v - lo) / (hi - lo));
  }
  function bake() { // red, green: two fields. blue, alpha: slope of the red one, for lighting bumps
    const a = field(1234, 4, 6), b = field(98765, 5, 5), d = new Uint8Array(S * S * 4), at = (x, y) => a[((y + S) % S) * S + (x + S) % S];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, c = v => Math.max(0, Math.min(255, v * 255)); d[k * 4] = c(a[k]); d[k * 4 + 1] = c(b[k]); d[k * 4 + 2] = c(.5 + (at(x + 1, y) - at(x - 1, y)) * 4 * Q); d[k * 4 + 3] = c(.5 + (at(x, y + 1) - at(x, y - 1)) * 4 * Q); }
    const t = new T.DataTexture(d, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; U.uN.value = t;
  }

  // ---- material maps: height fields turned into normal (RG), roughness (B) and occlusion (A) ----
  const wrap = v => (v + S * 4) % S;
  function pack(h, bump, rough) {
    bump *= Q; const blur = new Float32Array(S * S), R = 4 * Q; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let q = 0; for (let j = -R; j <= R; j += 2 * Q) for (let i = -R; i <= R; i += 2 * Q) q += h[wrap(y + j) * S + wrap(x + i)]; blur[y * S + x] = q / 25; }
    const d = new Uint8Array(S * S * 4), c = v => Math.max(0, Math.min(255, v * 255));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, gx = h[y * S + wrap(x + 1)] - h[y * S + wrap(x - 1)], gy = h[wrap(y + 1) * S + x] - h[wrap(y - 1) * S + x]; d[k * 4] = c(.5 + gx * bump); d[k * 4 + 1] = c(.5 + gy * bump); d[k * 4 + 2] = c(rough(h[k])); d[k * 4 + 3] = c(1 - Math.max(0, blur[k] - h[k]) * 2.2); }
    const t = new T.DataTexture(d, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  function stones(cells, seed) { // packed gravel: rounded cells with dark gaps
    let q = seed; const r = () => (q = q * 16807 % 2147483647) / 2147483647, P = []; for (let i = 0; i < cells * cells; i++) P.push([r(), r(), .55 + r() * .45]);
    const h = new Float32Array(S * S), w = S / cells; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / w, v = y / w, ci = u | 0, cj = v | 0; let a = 9, b = 9, ht = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = P[((cj + j + cells) % cells) * cells + (ci + i + cells) % cells], dx = ci + i + p[0] - u, dy = cj + j + p[1] - v, e = Math.sqrt(dx * dx + dy * dy); if (e < a) { b = a; a = e; ht = p[2]; } else if (e < b) b = e; } h[y * S + x] = Math.min(1, (b - a) * 2.4) * ht; } return h;
  }
  function blades(seed) { // grass: thousands of short leaning strokes, tallest on top
    let q = seed; const r = () => (q = q * 16807 % 2147483647) / 2147483647, h = field(seed, 6, 3).map(v => v * .25);
    for (let i = 0; i < 6800; i++) { let x = r() * S, y = r() * S; const a = r() * 6.283, dx = Math.cos(a), dy = Math.sin(a), top = .35 + r() * .65, n = (9 + r() * 12) * Q; for (let k = 0; k < n; k++) { const e = wrap(y | 0) * S + wrap(x | 0), v = top * (k / n); if (v > h[e]) h[e] = v; x += dx; y += dy; } } return h;
  }
  function strata() { const a = field(5150, 5, 6), b = field(31337, 9, 5), c = field(808, 3, 3), h = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, w = (c[k] * 34 + a[k] * 9) * Q, l = ((y + w) % (32 * Q)) / (32 * Q), crack = Math.min(1, Math.abs(b[k] - .5) * 9); h[k] = (.35 + .4 * a[k] + .25 * Math.min(1, l * 1.6) * (1 - Math.max(0, l - .85) * 6)) * (.45 + .55 * crack); } return h; }
  function bakeMaps() { U.uRock.value = pack(strata(), 2.4, v => 1 - v * .3); U.uAsph.value = pack(stones(38, 4321), .55, v => .95 - v * .3); U.uGrass.value = pack(blades(777), .5, v => 1 - v * .28); }
  // For ordinary UV-mapped surfaces: a drawing used as height becomes normal, roughness and occlusion maps
  function fromDrawing(w, h, draw, bump) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); draw(x, w, h); const im = x.getImageData(0, 0, w, h).data, H = (i, j) => im[(((j + h) % h) * w + (i + w) % w) * 4] / 255, mk = f => { const d = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = f(i, j), k = ((h - 1 - j) * w + i) * 4; for (let e = 0; e < 3; e++) d[k + e] = Math.max(0, Math.min(255, c[e] * 255)); d[k + 3] = 255; } const t = new T.DataTexture(d, w, h, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
    return { normalMap: mk((i, j) => [.5 - (H(i + 1, j) - H(i - 1, j)) * bump, .5 + (H(i, j + 1) - H(i, j - 1)) * bump, 1]), roughnessMap: mk((i, j) => { const v = H(i, j); return [0, v < .3 ? .12 : .8 + .2 * v, 0]; }), aoMap: mk((i, j) => { let q = 0; for (let b = -6; b <= 6; b += 3) for (let a = -6; a <= 6; a += 3) q += H(i + a, j + b); const o = 1 - Math.max(0, q / 25 - H(i, j)) * 1.1; return [o, o, o]; }) };
  }

  const HEAD = `uniform sampler2D uN,uAsph,uGrass,uRefl,uRock,uFar;uniform mat4 uFarM;uniform float uFarOn;uniform vec4 uCarP;uniform mat4 uReflM;uniform vec4 uPlane;uniform float uT,uWet,uD,uReflOn;uniform vec3 uSun,uSunC,uAmbS,uAmbG;varying vec3 vWp;varying vec3 vWn;
#define nz(p) texture2D(uN,(p))
vec2 bump=vec2(0.);vec3 bump3=vec3(0.);
float farSh(){if(uFarOn<.5)return 1.;float k=smoothstep(32.,45.,distance(vWp.xz,uCarP.xy));if(k<=0.)return 1.;vec3 q=(uFarM*vec4(vWp,1.)).xyz;if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z>1.)return 1.;
#ifdef MATTE
#define FN 4
#else
#define FN 7
#endif
float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,s=0.,tx=1.3/float(textureSize(uFar,0).x);for(int i=0;i<FN;i++){float r=sqrt((float(i)+.5)/float(FN))*tx,b=float(i)*2.4+a;s+=step(q.z-.0011,dot(texture2D(uFar,q.xy+vec2(cos(b),sin(b))*r),vec4(255./256./16777216.,255./256./65536.,255./256./256.,255./256.)));}return mix(1.,s/float(FN),k);}
float nr=0.,aoV=1.,mir=0.,thin=0.,mlod=0.;
vec2 rip2(vec2 p){vec2 o=vec2(0.);for(int k=0;k<3;k++){vec2 q=p*(1.5+float(k)*.6)+float(k)*3.7,i=floor(q),f=fract(q);float r=fract(sin(dot(i,vec2(127.1,311.7))+float(k)*9.)*43758.5453),t=fract(uT*(.8+.5*r)+r*7.);vec2 d=f-.5-.3*(vec2(fract(r*13.),fract(r*29.))-.5);float l=length(d),w=(l-t*.42)*46.;o+=d/max(l,.01)*sin(w)*exp(-w*w*.09)*(1.-t)*step(.25,r);}return o;}
`;
  // Sunlight reaching each pixel also checks the island-wide shadow map beyond the sharp one near the car
  const LIGHTS = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#ifdef HQ\ndirectLight.color*=farSh();\n#endif');
  // Planar mirror lookup and light passing through thin things (leaves, grass, wave crests)
  const TAIL = `#ifdef HQ
{vec3 Vd=normalize(vViewPosition),Ls=normalize((viewMatrix*vec4(uSun,0.)).xyz);
if(thin>0.){float tr=pow(clamp(dot(Vd,-normalize(Ls+normal*.35)),0.,1.),3.);outgoingLight+=diffuseColor.rgb*uSunC*thin*(tr*1.1+.1*clamp(dot(-normal,Ls),0.,1.));}
#ifdef MIRROR
if(uReflOn>.5&&mir>0.){vec4 q=uReflM*vec4(vWp,1.);float off=dot(uPlane.xyz,vWp)+uPlane.w,F=.03+.97*pow(1.-clamp(dot(normal,Vd),0.,1.),4.);vec2 ruv=q.xy/q.w+bump*vec2(.09,.16),sp=vec2(.0035,.012)*mlod;vec3 rc=vec3(0.);if(mlod>.05){for(int i=0;i<6;i++){float a=float(i)*2.4+vWp.x*7.;rc+=min(textureLod(uRefl,ruv+vec2(cos(a),sin(a))*sp*sqrt((float(i)+.5)/6.),mlod).rgb,vec3(6.));}rc/=6.;}else rc=texture2D(uRefl,ruv).rgb;
float kf=clamp(F*mir,0.,.92)*exp(-abs(off)*MIRROR);outgoingLight=mix(outgoingLight,rc,kf);}
#endif
}
#endif
`;
  // Each entry: color work, then (optional) roughness work. "bump" tilts the lighting normal.
  const KIND = {
    ground: [`float ds=distance(vWp,cameraPosition),nearK=1.-smoothstep(12.,75.,ds);vec2 w=vWp.xz;vec4 a=nz(w/287.),b=nz(w/43.+a.r*.2);float steep=smoothstep(.12,.34,1.-vWn.y);
      float tone=.66+.4*a.r+.36*b.r;vec3 dry=vec3(.36,.26,.085);float sand=smoothstep(4.6,2.6,vWp.y);
      diffuseColor.rgb*=tone;diffuseColor.rgb=mix(diffuseColor.rgb,dry*tone,smoothstep(.5,.72,b.g)*.42*(1.-sand)*(1.-steep));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.13,.03)*tone,smoothstep(.56,.8,a.g)*.45*(1.-sand)*(1.-steep));
      diffuseColor.rgb*=1.+steep*(.42*sin(vWp.y*1.15+b.r*9.)*b.g);bump=(b.ba-.5)*.5*(.4+steep);
      if(uD>.5&&nearK>.01){vec4 c=nz(w/5.3),e=nz(w/1.37+c.r*.1);diffuseColor.rgb*=1.+nearK*((c.r-.5)*.5+(e.g-.5)*.4);bump+=nearK*((c.ba-.5)*.55+(e.ba-.5)*.3);
        float rip=sin((w.x*.8+w.y*.6)*3.2+c.r*8.);diffuseColor.rgb*=1.+sand*nearK*rip*.06;}
      #ifdef HQ
      if(steep>.01){vec3 an=abs(vWn);an/=an.x+an.z+.001;vec4 rx=texture2D(uRock,vWp.zy/9.),rz=texture2D(uRock,vWp.xy/9.),r2=mix(texture2D(uRock,vWp.xy/2.3),texture2D(uRock,vWp.zy/2.3),step(an.z,an.x));vec4 r=rx*an.x+rz*an.z;vec3 rc=mix(vec3(.2,.15,.115),vec3(.4,.33,.26),r.a*.6+a.r*.5)*(.55+.6*r.a)*(.8+.3*r2.a);rc=mix(rc,vec3(.1,.13,.045),smoothstep(.55,.8,b.g)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,rc,steep*.92);bump3=steep*(vec3(rz.r-.5,rx.g-.5,rx.r-.5)*1.1+vec3(r2.r-.5,r2.g-.5,r2.r-.5)*.55*nearK);aoV=mix(1.,r.a,steep*.8);}
      float g=(1.-sand)*(1.-steep);vec4 m=mix(texture2D(uAsph,w/1.7),texture2D(uGrass,w/1.9),max(g,.45));vec4 m2=texture2D(uGrass,w/7.3+.37);
      bump+=((m.rg-.5)*1.1+(m2.rg-.5)*.5*g)*(.25+.75*nearK);nr=(m.b-.85)*.6-uWet*.18;aoV*=mix(1.,m.a*mix(1.,m2.a,g),.35+.65*nearK);diffuseColor.rgb*=.62+.46*m.a;thin=.3*g;
      #endif
      diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.76)*vec3(1.,.97,.98);
      float wv=.62+.32*sin(uT*.55+a.r*14.)+.5*(b.r-.5),foam=smoothstep(wv+.16,wv,vWp.y)*smoothstep(.2,.55,b.g+.25*nz(w/3.1+uT*.01).r);
      diffuseColor.rgb*=mix(1.,.62,smoothstep(1.7,.8,vWp.y));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.93,.92),foam*.85);`, 'roughnessFactor=clamp(roughnessFactor+nr,.4,1.);'],
    dirt: [`float ds=distance(vWp,cameraPosition),nearK=1.-smoothstep(12.,80.,ds);vec2 w=vWp.xz;vec4 a=nz(w/31.);diffuseColor.rgb*=.62+.7*a.r;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.19,.06),smoothstep(.5,.75,a.g)*.55);bump=(a.ba-.5)*.3;
      if(uD>.5&&nearK>.01){vec4 c=nz(w/2.1);diffuseColor.rgb*=1.+nearK*(c.g-.5)*.8;bump+=nearK*(c.ba-.5)*.5;}
      #ifdef HQ
      vec4 m=mix(texture2D(uAsph,w/1.15),texture2D(uGrass,w/2.3),.62);bump+=(m.rg-.5)*.9*(.2+.8*nearK);nr=(m.b-.85)*.5;aoV=mix(1.,m.a,.25+.45*nearK);diffuseColor.rgb*=.76+.28*m.a;
      #endif`, 'roughnessFactor=clamp(roughnessFactor+nr,.4,1.);'],
    asphalt: [`float ds=distance(vWp,cameraPosition),nearK=1.-smoothstep(10.,70.,ds);vec2 w=vWp.xz;vec4 a=nz(w/67.),b=nz(w/11.3+a.g*.15);
      diffuseColor.rgb*=.74+.3*a.r+.26*b.r;diffuseColor.rgb*=1.-.2*smoothstep(.6,.63,a.g);
      float pud=uWet*smoothstep(.5,.64,a.r*.55+b.g*.45);nr=(b.r-.5)*.22;
      if(uD>.5&&nearK>.01){vec4 c=nz(w/1.21);float crack=smoothstep(.02,.004,abs(nz(w/8.7).r-.5))*smoothstep(.48,.66,a.r);diffuseColor.rgb*=1.+nearK*((c.g-.5)*.4-crack*.5);bump=nearK*(c.ba-.5)*.2*(1.-pud);aoV=1.-crack*nearK*.5;}
      #ifdef HQ
      vec4 m=texture2D(uAsph,w/.36);float mk=(1.-smoothstep(4.,34.,ds))*(1.-pud);bump+=(m.rg-.5)*.5*mk;nr+=(m.b-.8)*.45*mk;aoV*=mix(1.,m.a,mk*.6);diffuseColor.rgb*=mix(1.,.8+.27*m.a,mk);
      bump+=pud*(nz(w/1.7+vec2(uT*.11,uT*.07)).ba-.5)*.05;if(pud>.05&&ds<38.)bump+=rip2(w)*.09*pud*(1.-ds/38.);mir=max(pud*1.25,uWet*.62*(.55+.45*b.r));mlod=(1.-pud)*3.;
      #endif
      diffuseColor.rgb*=1.-.45*pud;nr=mix(nr+uWet*.2,-.26,pud);`, 'roughnessFactor=clamp(roughnessFactor+nr,.03,1.);'],
    concrete: [`float ds=distance(vWp,cameraPosition),nearK=1.-smoothstep(6.,60.,ds);vec2 w=vec2(vWp.x+vWp.z,vWp.y*1.5);vec4 a=nz(w/23.);diffuseColor.rgb*=.8+.32*a.r;diffuseColor.rgb*=1.-.25*smoothstep(.45,.8,nz(vec2(w.x/3.1,w.y/29.)).g);
      #ifdef HQ
      vec4 m=texture2D(uAsph,w/1.9);bump=(m.rg-.5)*.35*nearK;nr=(m.b-.8)*.4;aoV=mix(1.,m.a,.6*nearK);
      #endif`, 'roughnessFactor=clamp(roughnessFactor+nr,.3,1.);'],
    plain: ['', ''],
    plaster: [`vec2 w=vec2(vWp.x+vWp.z,vWp.y);vec4 a=nz(w/17.),b=nz(vec2(w.x/2.3,w.y/19.));diffuseColor.rgb*=.8+.3*a.r;diffuseColor.rgb*=1.-.2*smoothstep(.5,.85,b.g);
      #ifdef HQ
      vec4 m=texture2D(uAsph,w/.9),c=nz(w/1.3);bump3=vec3(m.r-.5,0.,m.g-.5)*.16+vec3(c.b-.5,0.,c.a-.5)*.2;aoV=mix(1.,m.a,.3)*smoothstep(-.4,1.4,vWp.y-uCarP.z+40.);nr=(m.b-.8)*.2;
      #endif`, 'roughnessFactor=clamp(roughnessFactor+nr,.4,1.);'],
    sea: [`float ds=distance(vWp,cameraPosition),k=1./(1.+ds*.0045);vec2 w=vWp.xz;vec4 a=nz(w/173.+vec2(uT*.0045,uT*.003)),b=nz(w/61.+vec2(-uT*.011,uT*.0085)),c=nz(w/19.+vec2(uT*.021,-uT*.026));vec4 big=nz(w/911.);
      diffuseColor.rgb*=.68+.42*big.r+.3*a.r*b.r;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.7,1.25,1.2),smoothstep(.45,.8,big.g)*.5);
      bump=((a.ba-.5)*.34+(b.ba-.5)*.3+(c.ba-.5)*.26)*k;if(uD>.5)bump+=(nz(w/5.1+vec2(uT*.05,uT*.04)).ba-.5)*.22*k*k;
      float cap=smoothstep(1.,1.4,b.r*.8+nz(w/7.7+vec2(uT*.03,-uT*.02)).r*.8)*smoothstep(500.,60.,ds);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.9,.9),cap*.38);nr=cap*.5+.12*(1.-k);
      mir=(1.-cap)*.95;thin=.55*smoothstep(.5,.95,b.r*.6+c.r*.5);`, 'roughnessFactor=clamp(roughnessFactor+nr,.05,1.);'],
    rock: [`vec3 an=abs(vWn);an=pow(an,vec3(3.));an/=an.x+an.y+an.z;vec4 r=texture2D(uRock,vWp.zy/2.1)*an.x+texture2D(uRock,vWp.xz/2.1)*an.y+texture2D(uRock,vWp.xy/2.1)*an.z;vec4 a=nz(vWp.xz/3.7+vWp.y*.2);diffuseColor.rgb*=(.6+.55*r.a)*(.75+.5*a.r);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.13,.035),smoothstep(.35,.8,vWn.y)*smoothstep(.45,.68,a.g)*.8);
      #ifdef HQ
      bump3=vec3(r.r-.5,(r.g-.5)*.5,r.g-.5)*1.3;aoV=r.a*smoothstep(-.5,.5,vWn.y+.2);nr=(r.b-.85)*.6-uWet*.35;
      #endif`, 'roughnessFactor=clamp(roughnessFactor+nr,.2,1.);'],
    leaf: ['thin=smoothstep(.0,.12,diffuseColor.g-diffuseColor.r)*.75;diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.74)*.9;vec4 a=nz(vWp.xz/3.1+vWp.y*.23);diffuseColor.rgb*=.8+.4*a.r;bump=(a.ba-.5)*.5;aoV=.55+.45*a.g;', '']
  };
  const MIR = { asphalt: '2.2', sea: '.0' };
  function hook(mat, kind, gust, low, matte) {
    const [c, r] = KIND[kind]; mat.defines = { ...mat.defines }; if (!low) { mat.defines.HQ = ''; if (MIR[kind]) mat.defines.MIRROR = MIR[kind]; if (matte) mat.defines.MATTE = ''; }
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uA: { value: gust } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN;uniform float uT,uA;varying vec3 vWp;varying vec3 vWn;').replace('#include <project_vertex>', `#include <project_vertex>
vec4 wp0=vec4(transformed,1.);
#ifdef USE_INSTANCING
wp0=instanceMatrix*wp0;
#endif
vWp=(modelMatrix*wp0).xyz;vWn=normalize(mat3(modelMatrix)*objectNormal);`);
      // Wind: gusts roll across the island as moving noise, bending plants more toward the top
      if (gust) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vec2 ip=instanceMatrix[3].xz;vec2 gu=texture2D(uN,ip/420.+vec2(uT*.018,uT*.007)).rg;float hh=max(transformed.y-.8,0.);
float sw=(gu.r*1.5-.45)+.3*sin(uT*2.3+ip.x*.7+ip.y*.4+hh*.5)*gu.g;transformed.x+=sw*uA*hh*hh;transformed.z+=(gu.g-.5)*uA*.8*hh*hh+.02*sin(uT*5.+transformed.x*3.+ip.x)*min(hh,2.);
#endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n{' + c + '\n}').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + r).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(vec3(-bump.x,0.,-bump.y)+bump3,0.)).xyz);').replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n\n#ifdef MATTE\nreflectedLight.indirectDiffuse+=diffuseColor.rgb*mix(uAmbG,uAmbS,inverseTransformDirection(normal,viewMatrix).y*.5+.5);\n#endif\nreflectedLight.indirectDiffuse*=aoV;reflectedLight.indirectSpecular*=aoV;reflectedLight.directDiffuse*=mix(1.,aoV,.35);').replace('#include <opaque_fragment>', TAIL + '#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'n-' + kind + gust + (low ? 'L' : matte ? 'M' : 'H'); mat.userData.fx = [kind, gust]; return mat;
  }
  const surface = (mat, kind) => hook(mat, kind, 0), wind = (mat, amount) => hook(mat, 'leaf', amount);

  // High graphics: matte surfaces use simple diffuse lighting plus a flat stand-in for sky light. Same look, far less math
  const MATTE = new Set(['ground', 'dirt', 'rock', 'leaf', 'plaster', 'concrete', 'plain']);
  const order = (m, l) => { l.polygonOffset = m.polygonOffset; l.polygonOffsetFactor = m.polygonOffsetFactor; l.polygonOffsetUnits = m.polygonOffsetUnits; };
  function mid(m) {
    const fx = m.userData.fx; if (!fx || !MATTE.has(fx[0]) || !m.isMeshStandardMaterial || m.metalness > .3) return m; if (m.userData.mid) return m.userData.mid;
    const l = new T.MeshLambertMaterial({ map: m.map, vertexColors: m.vertexColors, flatShading: m.flatShading, side: m.side, alphaTest: m.alphaTest }); order(m, l); l.color = m.color; hook(l, fx[0], fx[1], false, true); l.userData.high = m; m.userData.mid = l; return l;
  }

  // Cheap stand-in for a world material, used by Low graphics. Shares color so weather changes reach both
  function twin(m) {
    if (m.userData.low) return m.userData.low; const fx = m.userData.fx, sea = fx && fx[0] === 'sea', l = sea ? new T.MeshStandardMaterial({ roughness: .2, metalness: .3 }) : new T.MeshLambertMaterial({ map: m.map, vertexColors: m.vertexColors, flatShading: m.flatShading, side: m.side, emissiveMap: m.emissiveMap }); order(m, l);
    l.color = m.color; l.emissive.copy(m.emissive); l.emissiveIntensity = m.emissiveIntensity; if (fx) hook(l, fx[0], fx[1], true); l.userData.high = m; m.userData.low = l; return l;
  }

  // Smooth 1D noise, -1 to 1, for camera shake and bumpy ground
  const h1 = i => { const s = Math.sin(i * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const wobble = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; };
  window.Noise = { HEAD, TAIL, LIGHTS, bake() { bake(); bakeMaps(); }, surface, wind, twin, mid, fromDrawing, wobble, U };
}
