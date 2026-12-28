// High graphics pipeline: soft shadows, planar mirror, ambient occlusion, light shafts, motion blur, color grade.
{
  const T = THREE;
  // Contact-hardening soft shadows: search for blockers, then widen the filter with their distance
  const CH = T.ShaderChunk, mark = '#if defined( SHADOWMAP_TYPE_PCF )', at = CH.shadowmap_pars_fragment.indexOf(mark, CH.shadowmap_pars_fragment.indexOf('float getShadow'));
  CH.shadowmap_pars_fragment = CH.shadowmap_pars_fragment.slice(0, at) + `#if defined( SHADOWMAP_TYPE_PCF )
      float ign = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853; float zR=shadowCoord.z, zb=0., nb=0.;
      int nB=shadowRadius>1.5?10:6,nP=shadowRadius>1.5?16:8;for(int i=0;i<10;i++){if(i>=nB)break;float fi=float(i),r=sqrt((fi+.5)/float(nB))*.0085,a=fi*2.3999632+ign;float z=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r));if(z<zR-.0002){zb+=z;nb+=1.;}}
      if(nb<.5) shadow=1.; else {float pen=clamp((zR-zb/nb)*.2,.0005,.0085);shadow=0.;for(int i=0;i<16;i++){if(i>=nP)break;float fi=float(i),r=sqrt((fi+.5)/float(nP))*pen,a=fi*2.3999632+ign;shadow+=texture2DCompare(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r,zR-pen*.012);}shadow/=float(nP);}
    #elif 0
` + CH.shadowmap_pars_fragment.slice(at + mark.length);

  const VS = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
  const AGX = T.ShaderChunk.tonemapping_pars_fragment; const agx = AGX.slice(AGX.indexOf('const mat3 LINEAR_REC2020_TO_LINEAR_SRGB'), AGX.indexOf('vec3 CustomToneMapping')).replace('color *= toneMappingExposure;', 'color *= expo;');
  const GRADE = { // lift, gamma, gain, saturation, vignette
    natural: [[-.02, -.02, -.02], [1.0, 1.0, 1.0], [1.08, 1.08, 1.08], 1.24, .12], cinematic: [[-.034, -.026, -.016], [.97, .98, 1.0], [1.13, 1.09, 1.04], 1.2, .26], street: [[-.01, -.02, .012], [.97, .98, 1.05], [1.16, 1.09, 1.17], 1.4, .34], vivid: [[-.012, -.012, -.008], [1.04, 1.04, 1.04], [1.08, 1.06, 1.05], 1.38, .2]
  };
  let R, scene, cam, on = false, far, fc, fm, main, ao, rays, refl, quad, qs, qc, mAO, mRay, mOut, W0 = 1, H0 = 1, CVW = 1, CVH = 1, prevVP = null; const G = {}, vcam = new T.PerspectiveCamera();
  const mat = (fs, un) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: un, vertexShader: VS, fragmentShader: fs });
  const U = v => ({ value: v });

  G.init = function (renderer, s, c) {
    R = renderer; scene = s; cam = c; cam.layers.enable(1); cam.layers.enable(2); qs = new T.Scene(); qc = new T.Camera(); quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
    G.ok = R.capabilities.isWebGL2 && (R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'));
    mAO = mat(`varying vec2 u;uniform sampler2D dep;uniform mat4 iP,P;uniform vec2 px;
vec3 vp(vec2 q){vec4 e=iP*vec4(vec3(q,texture2D(dep,q).r)*2.-1.,1.);return e.xyz/e.w;}
void main(){float z=texture2D(dep,u).r;vec3 p=vp(u);if(z>=1.||-p.z>95.){gl_FragColor=vec4(1.);return;}
vec3 r=vp(u+vec2(px.x,0.))-p,l=p-vp(u-vec2(px.x,0.)),t=vp(u+vec2(0.,px.y))-p,b=p-vp(u-vec2(0.,px.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
float rad=1.1,ph=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,o=0.;vec2 sc=vec2(P[0][0],P[1][1])*rad*.5/-p.z;sc=min(sc,vec2(.16));

#ifdef FAST
#define AN 7
#else
#define AN 12
#endif
for(int i=0;i<AN;i++){float f=(float(i)+.5)/float(AN),a=float(i)*2.3999632+ph;vec3 v=vp(u+vec2(cos(a),sin(a))*sc*sqrt(f))-p;float d2=dot(v,v);o+=max(0.,dot(v,n)-.02-.0015*-p.z)/(d2+.06)*max(0.,1.-d2/(rad*rad*1.6));}
gl_FragColor=vec4(mix(clamp(1.-o*2.04/float(AN),0.,1.),1.,smoothstep(45.,95.,-p.z)));}`, { dep: U(null), iP: U(new T.Matrix4()), P: U(new T.Matrix4()), px: U(new T.Vector2()) });
    mRay = mat(`varying vec2 u;uniform sampler2D dep,col;uniform vec2 sun;uniform float asp;
void main(){vec2 d=(sun-u)/26.*.94;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 q=u+d*j;float w=1.;vec3 s=vec3(0.);
for(int i=0;i<26;i++){vec2 e=clamp(q,0.,1.);if(texture2D(dep,e).r>=1.){vec2 r=(q-sun)*vec2(asp,1.);s+=w*min(texture2D(col,e).rgb,vec3(3.))*exp(-dot(r,r)*5.);}w*=.955;q+=d;}
gl_FragColor=vec4(s/26.,1.);}`, { dep: U(null), col: U(null), sun: U(new T.Vector2()), asp: U(1) });
    mOut = mat(`varying vec2 u;uniform sampler2D col,dep,ao,ray,b0,b1,b2,b3;uniform mat4 rep,iP,car;uniform vec3 box,lift,gam,gain,rayC;uniform vec2 apx;uniform mat4 cw;uniform vec3 sunD,hazeC,sunC;uniform float haze,film,sharp;uniform vec2 fpx;uniform float blur,expo,sat,vig,seed,aoK,glow,rush;

` + agx + `
vec3 aces(vec3 c){c*=expo/.6;c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
bool isCar(vec2 q,float z){vec4 e=iP*vec4(vec3(q,z)*2.-1.,1.);vec3 l=(car*vec4(e.xyz/e.w,1.)).xyz;return abs(l.x)<box.x&&abs(l.z)<box.z&&l.y>.045&&l.y<box.y;}
void main(){float z=texture2D(dep,u).r;vec3 c=texture2D(col,u).rgb;
if(sharp>0.){vec3 n=texture2D(col,u+vec2(fpx.x,0.)).rgb,s=texture2D(col,u-vec2(fpx.x,0.)).rgb,e=texture2D(col,u+vec2(0.,fpx.y)).rgb,w=texture2D(col,u-vec2(0.,fpx.y)).rgb,lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w)));c=clamp(c+(c-(n+s+e+w)*.25)*sharp,lo*.92,hi*1.06);}
if(blur>0.&&!isCar(u,z)){vec4 e=rep*vec4(vec3(u,z)*2.-1.,1.);vec2 v=(u-(e.xy/e.w*.5+.5))*blur;float l=length(v);v*=min(1.,.045/max(l,1e-5));if(l>.0008){float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5,n=1.;
#ifdef FAST
#define MN 5
#else
#define MN 9
#endif
for(int i=0;i<MN;i++){vec2 q=u+v*((float(i)+j)/float(MN-1)-.5);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;float zz=texture2D(dep,q).r;if(isCar(q,zz))continue;c+=texture2D(col,q).rgb;n+=1.;}c/=n;}}
if(rush>.01){vec2 d=u-vec2(.5,.52);float e=smoothstep(.22,.75,length(d))*rush;if(e>.004&&!isCar(u,z)){vec3 s=c;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));for(int i=1;i<8;i++){float k=(float(i)+j-.5)/8.*e*.16;s+=vec3(texture2D(col,u-d*k*1.12).r,texture2D(col,u-d*k).g,texture2D(col,u-d*k*.88).b);}c=s/8.;}}
if(aoK>0.){float a=0.,w=0.,z0=1./(1.0001-z);
#ifdef FAST
for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 q=u+(vec2(float(x),float(y))-.5)*apx*2.;
#else
for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 q=u+(vec2(float(x),float(y))-.5)*apx;
#endif
float k=1./(.02+abs(1./(1.0001-texture2D(dep,q).r)-z0)/z0*6.);a+=texture2D(ao,q).r*k;w+=k;}c*=mix(1.,a/w,aoK);}
if(z<1.&&haze>0.){vec4 e=iP*vec4(vec3(u,z)*2.-1.,1.);vec3 vp=e.xyz/e.w;float d=length(vp);vec3 dir=normalize(mat3(cw)*vp);float y=cw[3].y+dir.y*d,h=exp(-max(y,0.)*.011),f=(1.-exp(-max(d-25.,0.)*haze*h));float g=max(dot(dir,sunD),0.);c=mix(c,hazeC+sunC*(pow(g,5.)*.16+pow(g,40.)*.3),f*.85);}
c+=texture2D(ray,u).rgb*rayC;c+=(texture2D(b0,u).rgb*.3+texture2D(b1,u).rgb*.3+texture2D(b2,u).rgb*.26+texture2D(b3,u).rgb*.24)*glow;if(film>.5)c=clamp(AgXToneMapping(max(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.13),0.)*1.2),0.,1.);else c=aces(c);
c=pow(c,vec3(1./2.2));if(film>.5)c=mix(c,c*c*(3.-2.*c),.32);c=pow(max(c*gain+lift*(1.-c),0.),1./gam);float y=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(y),c,sat);vec2 q=u-.5;c*=1.-vig*smoothstep(.12,.72,dot(q,q)*1.5);
c+=(fract(sin(dot(gl_FragCoord.xy+seed,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;gl_FragColor=vec4(c,1.);}`, { col: U(null), dep: U(null), ao: U(null), ray: U(null), rep: U(new T.Matrix4()), iP: U(new T.Matrix4()), car: U(new T.Matrix4()), box: U(new T.Vector3(1.4, 2.1, 2.9)), lift: U(new T.Vector3()), gam: U(new T.Vector3()), gain: U(new T.Vector3()), rayC: U(new T.Color()), apx: U(new T.Vector2()), blur: U(0), expo: U(1), sat: U(1), vig: U(0), seed: U(0), aoK: U(1), glow: U(.5), rush: U(0), cw: U(new T.Matrix4()), sunD: U(new T.Vector3()), hazeC: U(new T.Color()), sunC: U(new T.Color()), haze: U(0), film: U(1), sharp: U(.35), fpx: U(new T.Vector2()), b0: U(null), b1: U(null), b2: U(null), b3: U(null) });
    const box = 'vec3 s=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 e=min(texture2D(t,u+vec2(float(x),float(y))*px*1.3).rgb,vec3(14.));s+=e*(x==0?2.:1.)*(y==0?2.:1.);}s/=16.;';
    mBright = mat('varying vec2 u;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){' + box + 'float l=max(s.r,max(s.g,s.b));s*=smoothstep(th,th*2.4,l);gl_FragColor=vec4(s,1.);}', { t: U(null), px: U(new T.Vector2()), th: U(1) }); mDown = mat('varying vec2 u;uniform sampler2D t;uniform vec2 px;void main(){' + box + 'gl_FragColor=vec4(s,1.);}', { t: U(null), px: U(new T.Vector2()) });
  };
  let tick = 0, mBright, mDown, bloom = [], cube, cc, face = 0, fresh = true;
  // Six-way camera at the car: two faces are refreshed per frame, so paint and glass mirror what is really around them
  function around(o) {
    if (!cube) { cube = new T.WebGLCubeRenderTarget(G.ultra ? 256 : 128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); cc = new T.CubeCamera(.35, G.ultra ? 700 : 300, cube); cc.children.forEach(c => { c.layers.set(0); c.layers.enable(1); }); cc.coordinateSystem = R.coordinateSystem; cc.updateCoordinateSystem(); Noise.U.uCube.value = cube.texture; }
    const vis = o.hide.map(h => h.visible); o.hide.forEach(h => h.visible = false); o.car.visible = false; cc.position.setFromMatrixPosition(o.car.matrixWorld); cc.position.y += .75; cc.updateMatrixWorld(); Noise.U.uCubeOn.value = 0; const r = Noise.U.uReflOn.value; Noise.U.uReflOn.value = 0;
    for (let i = fresh ? 6 : G.ultra ? 2 : 1; i--;) { cube.texture.generateMipmaps = face === 5; R.setRenderTarget(cube, face); R.clear(); R.render(scene, cc.children[face]); face = (face + 1) % 6; }
    fresh = false; o.hide.forEach((h, i) => h.visible = vis[i]); o.car.visible = true; Noise.U.uCubeOn.value = 1; Noise.U.uReflOn.value = r;
  }
  G.lean = false; // drops the mirror and occlusion passes on slower machines
  function free() { for (const t of [main, ao, rays, refl, ...bloom]) if (t) { t.depthTexture?.dispose(); t.dispose(); } main = ao = rays = refl = null; bloom = []; fresh = true; }
  // The world is drawn at `scale` of the screen's resolution and sharpened up to it; the frame-rate governor moves the scale
  G.scale = 1; G.setScale = s => { G.scale = s; G.resize(CVW, CVH); };
  G.resize = function (w, h) {
    free(); prevVP = null; CVW = w; CVH = h; W0 = w = Math.max(2, w * G.scale | 0); H0 = h = Math.max(2, h * G.scale | 0); if (!on) return; const o = { type: T.HalfFloatType, generateMipmaps: false }, half = v => Math.max(2, v >> 1);
    main = new T.WebGLRenderTarget(w, h, { ...o, samples: G.ultra ? 4 : 2 }); main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    ao = new T.WebGLRenderTarget(half(w), half(h), { depthBuffer: false }); rays = new T.WebGLRenderTarget(half(half(w)), half(half(h)), { ...o, depthBuffer: false }); refl = new T.WebGLRenderTarget(w * (G.ultra ? .75 : .5) | 0, h * (G.ultra ? .75 : .5) | 0, { ...o, samples: G.ultra ? 4 : 0, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); for (let i = 2; i < 6; i++) bloom.push(new T.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), { ...o, depthBuffer: false }));
    Noise.U.uRefl.value = refl.texture;
  };
  G.height = () => on ? H0 : CVH;
  G.set = function (v, ultra) { on = v && G.ok; G.ultra = !!ultra; G.scale = 1; if (cube) { cube.dispose(); cube = null; } if (far) { far.dispose(); far = null; } for (const m of [mAO, mOut]) if (m) { if (ultra) delete m.defines.FAST; else m.defines.FAST = ''; m.needsUpdate = true; } Noise.U.uFarOn.value = 0; Noise.U.uReflOn.value = 0; G.resize(W0, H0); return on; };
  G.cut = () => { prevVP = null; fresh = true; };
  // One big shadow map of the whole island, redrawn only when the time of day changes
  G.bakeSun = function (dir, hide) {
    if (!on || !dir) { Noise.U.uFarOn.value = 0; return; } const n = Math.min(R.capabilities.maxTextureSize, matchMedia('(pointer:coarse)').matches ? 2048 : G.ultra ? 8192 : 4096), S = 1010;
    if (!far) { far = new T.WebGLRenderTarget(n, n, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false }); fc = new T.OrthographicCamera(-S, S, S, -S, 1, 3600); fm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide, blending: T.NoBlending }); Noise.U.uFar.value = far.texture; }
    fc.position.copy(dir).multiplyScalar(1800); fc.up.set(0, 1, 0); fc.lookAt(0, 0, 0); fc.updateMatrixWorld(); fc.layers.set(0); Noise.U.uFarM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(fc.projectionMatrix).multiply(fc.matrixWorldInverse);
    const was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const cc = new T.Color(); R.getClearColor(cc); const ca = R.getClearAlpha(), au = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setClearColor(0xffffff, 1); scene.overrideMaterial = fm; R.setRenderTarget(far); R.clear(); R.render(scene, fc); scene.overrideMaterial = null; R.setRenderTarget(null); R.setClearColor(cc, ca); R.shadowMap.autoUpdate = au; hide.forEach((o, i) => o.visible = was[i]); Noise.U.uFarOn.value = 1;
  };
  const pass = (m, t) => { quad.material = m; R.setRenderTarget(t); R.render(qs, qc); };

  // Mirror the camera through a plane and draw the world from there, clipped at the plane
  const N = new T.Vector3(), P0 = new T.Vector3(), V = new T.Vector3(), Q = new T.Vector3(), rot = new T.Matrix4(), pl = new T.Plane(), cp = new T.Vector4(), qv = new T.Vector4();
  function mirror(n, p, hide) {
    N.copy(n); P0.copy(p); V.copy(cam.position).sub(P0); const dist = V.dot(N); if (dist < .05) { Noise.U.uReflOn.value = 0; return; }
    vcam.position.copy(cam.position).addScaledVector(N, -2 * dist); rot.extractRotation(cam.matrixWorld); Q.set(0, 0, -1).applyMatrix4(rot).add(cam.position); const tq = Q.clone().sub(P0); Q.addScaledVector(N, -2 * tq.dot(N)); vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N); vcam.lookAt(Q); vcam.near = cam.near; vcam.far = cam.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(cam.projectionMatrix);
    Noise.U.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    Noise.U.uPlane.value.set(N.x, N.y, N.z, -N.dot(P0));
    pl.setFromNormalAndCoplanarPoint(N, P0).applyMatrix4(vcam.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = vcam.projectionMatrix.elements; qv.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(qv)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert(); const was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); R.setRenderTarget(refl); R.clear(); R.render(scene, vcam); hide.forEach((o, i) => o.visible = was[i]); Noise.U.uReflOn.value = 1;
  }
  const cur = new T.Matrix4(), M = new T.Matrix4(), S3 = new T.Vector3(), F = new T.Vector3();
  // o: {dt, car: Object3D, plane: {n, p} or null, hide: [], blur, grade, sun, sunColor, rain}
  G.render = function (o) {
    if (!on) { R.setRenderTarget(null); R.render(scene, cam); return; }
    cam.updateMatrixWorld(); o.car.updateMatrixWorld(true); R.shadowMap.autoUpdate = true; Noise.U.uReflOn.value = 0;
    Noise.U.uCarM.value.copy(o.car.matrixWorld); Noise.U.uEye.value.copy(cam.position).addScaledVector(cam.getWorldDirection(F), 9);
    tick++; if (G.lean) Noise.U.uCubeOn.value = 0; else if (fresh || !cube) around(o); // this draw hides the car, so the shadows are always made again after it
    if (o.plane && (!G.lean || o.rain)) { mirror(o.plane.n, o.plane.p, o.hide); R.shadowMap.autoUpdate = false; }
    R.setRenderTarget(main); R.clear(); R.render(scene, cam);
    if (!G.lean && (G.ultra || tick & 1)) { R.shadowMap.autoUpdate = false; around(o); } R.shadowMap.autoUpdate = true; // reflections for the next frame reuse this frame's shadows
    const dep = main.depthTexture, col = main.texture, u = mOut.uniforms;
    if (!G.lean) { const a = mAO.uniforms; a.dep.value = dep; a.iP.value.copy(cam.projectionMatrixInverse); a.P.value.copy(cam.projectionMatrix); a.px.value.set(2 / W0, 2 / H0); pass(mAO, ao); }
    { const th = o.night ? .55 : 1.7; let src = col, w = W0, h = H0; bloom.forEach((t, i) => { const m = i ? mDown : mBright; m.uniforms.t.value = src; m.uniforms.px.value.set(1 / w, 1 / h); if (!i) m.uniforms.th.value = th; pass(m, t); src = t.texture; w = t.width; h = t.height; u['b' + i].value = t.texture; }); u.glow.value = o.night ? .55 : .34; }
    cam.getWorldDirection(F); const f = F.dot(o.sun); S3.copy(cam.position).addScaledVector(o.sun, 1000).project(cam); const k = o.rain ? 0 : Math.max(0, Math.min(1, (f - .1) * 1.8)); mRay.uniforms.dep.value = dep; mRay.uniforms.col.value = col; mRay.uniforms.sun.value.set(S3.x * .5 + .5, S3.y * .5 + .5); mRay.uniforms.asp.value = W0 / H0;
    if (k > 0) pass(mRay, rays); else { R.setRenderTarget(rays); R.clear(); }
    cur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (prevVP) u.rep.value.copy(prevVP).multiply(M.copy(cur).invert()); u.blur.value = prevVP && o.blur ? o.blur * Math.min(1.4, (1 / 60) / Math.max(o.dt, .004)) : 0; prevVP = (prevVP || new T.Matrix4()).copy(cur);
    u.car.value.copy(o.car.matrixWorld).invert().multiply(cam.matrixWorld); u.iP.value.copy(cam.projectionMatrixInverse); u.col.value = col; u.dep.value = dep; u.ao.value = ao.texture; u.ray.value = rays.texture; u.aoK.value = G.lean ? 0 : .85; u.apx.value.set(2 / W0, 2 / H0); u.expo.value = R.toneMappingExposure; u.rayC.value.copy(o.sunColor).multiplyScalar(k * .17); u.seed.value = Math.random() * 60; u.rush.value = o.rush || 0; u.cw.value.copy(cam.matrixWorld); u.sunD.value.copy(o.sun); u.hazeC.value.copy(scene.fog.color).multiplyScalar(o.night ? .5 : .8); u.sunC.value.copy(o.sunColor).multiplyScalar(o.rain ? 0 : .8); u.haze.value = o.night ? .0004 : o.rain ? .0011 : .00062; u.film.value = o.grade === 'vivid' ? 0 : 1; u.fpx.value.set(1 / W0, 1 / H0);
    const g = GRADE[o.grade] || GRADE.cinematic; u.lift.value.set(...g[0]); u.gam.value.set(...g[1]); u.gain.value.set(...g[2]); u.sat.value = g[3]; u.vig.value = g[4];
    pass(mOut, null);
  };
  window.Gfx = G;
}
