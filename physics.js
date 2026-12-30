// Car handling: a two-axle tyre model tuned for arcade drifting. No rendering in here.
// Axes: heading yaw=0 points to +z. Forward=(sin,cos), left=(cos,-sin). Left is positive.
(function (root) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.81;
  const GEARS = [.17, .3, .45, .62, .81, 1.02];

  // ---- setup: what the parts and the tuning sliders do ----
  // Tire compounds: grip on dry road, wet road, off road, rolling drag, how hard they let the tail slide
  const COMPOUND = { street: [1, 1, 1, 0, 0], sport: [1.035, .98, .95, .003, 0], slick: [1.09, .8, .78, .006, -.03], drift: [.955, .97, .97, 0, .09], rally: [.965, 1.06, 1.24, .012, .03], rain: [.975, 1.17, 1.04, .006, 0] };
  // Bolt-on parts: [front downforce, rear downforce, drag, mass kg, power, grip]
  const FIT = {
    spoiler: { none: [0, 0, 0, 0, 0, 0], lip: [0, .12, -.002, 1, 0, 0], duck: [0, .28, .005, 3, 0, 0], wing: [0, .75, .02, 7, 0, 0], big: [0, .95, .03, 9, 0, 0], swan: [0, 1.15, .032, 7, 0, 0], twin: [0, 1.4, .046, 11, 0, 0], tail: [0, .1, -.014, 5, 0, 0] },
    front: { none: [0, 0, 0, 0, 0, 0], lip: [.25, 0, .003, 2, 0, 0], splitter: [.7, 0, .013, 5, 0, 0], canard: [1.05, 0, .024, 7, 0, 0] },
    diffuser: { stock: [0, 0, 0, 0, 0, 0], sport: [0, .22, .001, 3, 0, 0], race: [.05, .5, .006, 5, 0, 0] },
    hood: { stock: [0, 0, 0, 0, 0, 0], scoop: [0, 0, .004, 2, .015, 0], vent: [.12, 0, .001, -3, .01, 0], carbon: [0, 0, 0, -11, 0, 0], blower: [0, 0, .012, 14, .035, 0] },
    kit: { 0: [0, 0, 0, 0, 0, 0], 1: [.12, .08, .002, 6, 0, .008], 2: [.2, .16, .016, 18, 0, .035], 3: [.45, .4, .026, 4, 0, .045] },
    roof: { stock: [0, 0, 0, 0, 0, 0], carbon: [0, 0, 0, -9, 0, 0], scoop: [0, 0, .005, 2, .012, 0], fin: [0, .12, .002, 3, 0, 0] },
    exhaust: { stock: [0, 0, 0, 0, 0, 0], quad: [0, 0, 0, 2, .012, 0], center: [0, 0, 0, -5, .015, 0], side: [0, 0, .001, -9, .018, 0], titan: [0, 0, 0, -13, .022, 0] },
    width: { 0: [0, 0, 0, 0, 0, 0], 1: [0, 0, .005, 4, 0, .018], 2: [0, 0, .012, 9, 0, .036] },
    rimsize: { 0: [0, 0, 0, -6, 0, -.006], 1: [0, 0, 0, 0, 0, 0], 2: [0, 0, 0, 5, 0, .006] }
  };
  const TUNE = { tpF: 30, tpR: 30, fd: 0, cam: 0, toe: 0, arbF: 0, arbR: 0, spr: 0, damp: 0, aeF: 50, aeR: 50, bb: 0, bp: 0, dif: 0, split: 0, bias: 0, ride: 0, camber: 0 };
  const val = (b, k) => { const v = b[k]; return typeof v === 'number' && isFinite(v) ? v : TUNE[k] ?? 0; };

  function handling(spec, b) {
    const V = k => val(b, k), kg = [...(spec.aero || [0, 0]), 0, 0, 0, 0]; for (const k in FIT) { const f = FIT[k][b[k]] || Object.values(FIT[k])[k === 'rimsize' ? 1 : 0]; for (let i = 0; i < 6; i++) kg[i] += f[i]; }
    const C = COMPOUND[b.cmp] || COMPOUND.street, asp = spec.ev ? 'na' : b.asp || 'na', drive = b.drv || spec.drive, eng = V('eng'), sus = V('sus');
    const m = (spec.mass + kg[3] + (asp === 'tc' ? 24 : asp === 'sc' ? 38 : 0) + (drive === 'AWD' && spec.drive !== 'AWD' ? 65 : drive !== 'AWD' && spec.drive === 'AWD' ? -55 : 0)) * (1 - .055 * V('wt'));
    const pw = (1 + .2 * eng) * (1 + kg[4]) * (asp === 'tc' ? 1.16 : asp === 'sc' ? 1.11 : 1) * (1 + .01 * V('trn'));
    // tire pressure: about 30 psi is best on road. Softer digs in off road but drags, harder rolls freely but slides
    const pf = p => 1 - .05 * Math.pow((p - 30) / 9, 2), pF = pf(V('tpF')), pR = pf(V('tpR')), pav = (V('tpF') + V('tpR')) / 2, soft = clamp((30 - pav) / 10, -1, 1);
    const lean = 1 + .022 * (1 - Math.pow((V('camber') - 2.2) / 2.4, 2) - (1 - Math.pow(2.2 / 2.4, 2))) * (V('camber') > 6 ? .8 : 1); // a couple of degrees helps in corners, a lot costs grip
    const stiff = V('spr') / 10, low = V('ride') / 9, arb = (V('arbR') - V('arbF')) / 10, aF = kg[0] * V('aeF') / 50, aR = kg[1] * V('aeR') / 50;
    const mu = spec.grip * (1 + .07 * V('tyre')) * C[0] * (1 + kg[5]) * (1 + .012 * sus) * (pF + pR) / 2 * lean * (1 + .012 * stiff + .012 * Math.max(0, low));
    const drag = kg[2] * (.6 + .4 * (V('aeF') + V('aeR')) / 100) + C[3] + Math.max(0, soft) * .02 - Math.max(0, -soft) * .008 - .008 * low + .001 * Math.abs(V('toe'));
    const fd = V('fd') / 10, vtop = spec.top * Math.pow(pw, .3) * (1 - drag) * (fd > 0 ? 1 - .14 * fd : 1 - .035 * fd);
    return {
      m, P: spec.kw * 1000 * pw, mu, vtop, drive, lock: .6 + .09 * V('ang') + (b.cmp === 'drift' ? .03 : 0),
      a: spec.wb * (1 - spec.front), b: spec.wb * spec.front, wb: spec.wb, Iz: m * spec.wb * spec.wb * (spec.glue ? 1.6 : .3), glue: !!spec.glue,
      bias: clamp(V('bias') / 100 + arb * .35 + (pF - pR) * 2.2 + C[4] + V('toe') * .02 + V('bb') * -.012, -1.4, 1.4),
      gF: pF / ((pF + pR) / 2), gR: pR / ((pF + pR) / 2), df: (aF + aR) * .000021, dfb: (aF - aR) * .06, wet: C[1] * (spec.wet || 1), off: (spec.offroad || 1) * C[2] * (1 + .1 * soft - .07 * stiff - .1 * low + .02 * sus),
      accel: 1 + (fd > 0 ? .16 : .2) * fd, shift: .16 * (1 - .24 * V('trn')) , ev: !!spec.ev, asp, brk: (1 + .09 * V('brk')) * (1 + V('bp') * .02), bbF: 1 + V('bb') * .025, bbR: 1 - V('bb') * .035,
      dif: V('dif') / 10, split: clamp(.64 + V('split') * .03, .34, .94), quick: 1 + .035 * stiff * 5 + .03 * (V('arbF') + V('arbR')) / 10 * 3 + .05 * sus + V('toe') * .015, settle: 1 + V('damp') * .05 + .08 * sus, land: clamp(1 - .05 * V('damp') - .12 * sus, .3, 1.6), stiff, roll: clamp(1 - stiff * .45 - (V('arbF') + V('arbR')) * .02 - sus * .1, .25, 1.7)
    };
  }

  // Performance rating. D under 400, C, B, A, S from 850, X from 925 up to 999
  function rating(spec, b) {
    const h = handling(spec, b), muA = h.mu * (1 + h.df * 2025), r = h.P / h.m * 1.15 + (muA - .9) * 700 + h.vtop * 2.1 + val(b, 'ang') * 6 + (h.accel - 1) * 60 + (h.brk - 1) * 40 + (.16 - h.shift) * 90 + (h.ev ? 18 : 0) + (h.drive === 'AWD' ? 6 : 0);
    return Math.round(clamp(r < 850 ? r : 850 + 149 * (1 - Math.exp(-(r - 850) / 300)), 100, 999));
  }
  const cls = r => r >= 925 ? 'X' : r >= 850 ? 'S' : r >= 700 ? 'A' : r >= 550 ? 'B' : r >= 400 ? 'C' : 'D';

  // Measured figures: the car is really driven down a straight in the same simulation the game uses
  const memo = new Map();
  function perf(spec, b) {
    const h = handling(spec, b), key = JSON.stringify(Object.values(h)); if (memo.has(key)) return memo.get(key); if (memo.size > 60) memo.clear();
    const env = { grip: 1, drag: 0, assist: .95 }, dt = 1 / 120, c = newCar(), go = { steer: 0, gas: 1, brake: 0, hand: 0 }, marks = { t60: 26.822, t100: 44.704, t100k: 27.778, t200k: 55.556 }, o = { t60: null, t100: null, t100k: null, t200k: null, qt: null, qv: 0, mile: null };
    let t = 0, last = 0; for (let i = 0; i < 120 * 75; i++) { const v0 = c.vf, z0 = c.z; step(c, go, h, dt, env); t += dt; for (const k in marks) if (o[k] === null && c.speed >= marks[k]) o[k] = t - dt * (c.speed - marks[k]) / Math.max(1e-6, c.speed - v0); if (o.qt === null && c.z >= 402.336) { o.qt = t - dt * (c.z - 402.336) / Math.max(1e-6, c.z - z0); o.qv = c.speed; } if (i % 240 === 239) { if (c.speed - last < .04 && o.qt !== null) break; last = c.speed; } }
    o.top = Math.max(c.speed, last);
    const stop = v => { const q = newCar(); q.vz = v; q.gear = 4; for (let i = 0; i < 120 * 14 && (i < 2 || q.vf > .6); i++) step(q, { steer: 0, gas: 0, brake: 1, hand: 0 }, h, dt, env); return q.z; };
    o.b60 = stop(26.822); o.b100k = stop(27.778); o.g60 = h.mu * 1.04 * (1 + h.df * 26.8 * 26.8); o.g120 = h.mu * 1.04 * (1 + h.df * 53.6 * 53.6); o.hp = h.P / 745.7; o.kw = h.P / 1000; o.kg = h.m; o.df = h.mu * h.df * 53.6 * 53.6 * h.m; o.off = h.off * h.mu; o.wet = h.wet * h.mu; o.r = rating(spec, b); memo.set(key, o); return o;
  }

  const newCar = () => ({ boost: 0, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, r: 0, steer: 0, gear: 1, rpm: .2, shift: 0, ax: 0, ay: 0, beta: 0, slipR: 0, speed: 0, vf: 0, air: false, latch: 0, dir: 0, hold: 0, spin: 0, auto: 0, bite: 0, handT: 0, turned: 0, stunt: false, fr: 0, fp: 0, wr: 0, wp: 0, air0: 0, tr: 0, gy: null, vyG: 0 });

  // inp: {steer -1..1 (left +), gas 0..1, brake 0..1, hand 0/1}; env: {grip, drag, assist}
  function step(c, inp, h, dt, env) {
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
    let vf = c.vx * s + c.vz * k, vl = c.vx * k - c.vz * s;
    const sp = Math.hypot(vf, vl);
    const beta = vf > 2 ? Math.atan2(vl, vf) : 0;
    c.beta = beta; c.speed = sp; c.vf = vf;

    // Steering: less lock at speed, front wheels help follow the slide
    const lockNow = h.lock * (.17 + .83 / (1 + Math.pow(sp / 19, 1.9)));
    const slide = clamp((Math.abs(beta) - .06) / .2, 0, 1);
    const want = clamp(inp.steer * (lockNow + slide * .12) + beta * env.assist * slide, -h.lock, h.lock);
    const qk = 5.5 * h.quick * dt; c.steer += clamp(want - c.steer, -qk, qk); const gA = env.grip * (1 + h.df * sp * sp);
    if (c.air && c.stunt) { // air control: steer = flat spin, handbrake + steer = barrel roll, brake = backflip
      const st = Math.abs(inp.steer) > .45 ? inp.steer : 0, TA = Math.PI * 2, ease = (a, w) => clamp((Math.round(a / TA) * TA - a) * 5, -6.5, 6.5);
      const roll = inp.hand && st ? -Math.sign(st) * 7 : ease(c.fr), flip = inp.brake > .4 ? -6.6 : ease(c.fp), yaw = inp.hand ? 0 : st * 5.4;
      c.wr += (roll - c.wr) * Math.min(1, dt * 7); c.wp += (flip - c.wp) * Math.min(1, dt * 7); c.r += (yaw - c.r) * Math.min(1, dt * 5);
      c.fr += c.wr * dt; c.fp += c.wp * dt; c.tr += c.r * dt;
    }
    if (c.air) { if (!c.stunt) c.r *= 1 - .3 * dt; c.yaw += c.r * dt; c.x += c.vx * dt; c.z += c.vz * dt; return; }

    // Free spin. Drift held: steering turns the car around its own line of travel, and centered steering
    // freezes the angle. Drift released: the tires bite and the car goes where the nose points.
    c.handT = inp.hand && Math.abs(inp.steer) > .6 && c.dir && inp.steer * c.dir > 0 ? c.handT + dt : 0;
    if (!c.spin && !c.bite && c.handT > .38 && sp > 7 && env.assist > .3) { c.spin = c.dir; c.turned = Math.abs(beta); c.auto = 0; }
    if (c.spin && !c.auto && !inp.hand) {
      const full = Math.atan2(vl, vf), m = Math.abs(full), d = -Math.sign(full) || 1;
      c.spin = 0; c.handT = 0; c.hold = 0; c.dir = 0; c.latch = 0;
      if (h.glue && m > .6) { c.r = 0; c.steer = 0; vf = sp * .96; vl = 0; } // instant grip: leaves in whatever direction it points
      else if (m > 1.2) c.bite = 1;
      else if (inp.gas > .3 && m > .22 && inp.steer * d > -.3) { c.dir = d; c.latch = 1; }
      else c.r *= .3;
    }
    if (c.spin) {
      const d = c.spin, full = Math.atan2(vl, vf), st = c.auto ? d : Math.abs(inp.steer) < .12 ? 0 : inp.steer, muG = h.mu * gA * G;
      const keep = h.glue && inp.gas > .3 ? -4 * clamp(h.vtop * .95 - sp, 0, 2) : inp.gas > .5 && sp < 8 ? 0 : muG * (.08 + .2 * Math.abs(Math.sin(full))) - inp.gas * 1.5;
      const v2 = Math.max(0, sp - keep * dt), turn = st * muG * .3 / Math.max(sp, 6);
      let rate = st * (3.1 + h.lock);
      if (!st) { const q = Math.PI / 2, off = full - Math.round(full / q) * q; rate = Math.abs(off) < .24 ? off * 5 : 0; } // settle onto a clean 90, 180 or 270
      c.r += (rate + turn - c.r) * Math.min(1, dt * (st ? 9 : 18)); c.turned += (c.r - turn) * d * dt;
      const phi = c.yaw + full + turn * dt; c.steer += (clamp(full, -h.lock, h.lock) * (vf > 0 ? 1 : 0) - c.steer) * Math.min(1, dt * 8);
      c.vx = Math.sin(phi) * v2; c.vz = Math.cos(phi) * v2; c.beta = full; c.vf = vf; c.yaw += c.r * dt; c.x += c.vx * dt; c.z += c.vz * dt;
      c.rpm = clamp(.55 + inp.gas * .4, 0, 1); c.ax += -c.ax * dt * 5; c.ay += (st * 5 - c.ay) * dt * 5;
      if (sp < 2.5) { c.spin = 0; c.dir = 0; c.auto = 0; }
      else if (c.auto && full * d >= 0 && full * d < .3) { c.spin = 0; c.auto = 0; c.dir = 0; c.r *= .15; }
      return;
    }
    if (!c.bite && vf < -3 && inp.gas > .3 && inp.brake < .1) c.bite = 1;
    if (c.bite) {
      const muG = h.mu * gA * G; c.dir = 0; c.latch = 0;
      vl -= clamp(vl, -muG * 1.25 * dt, muG * 1.25 * dt);
      vf += (inp.gas > .1 ? inp.gas * (vf < 0 ? muG * 1.35 : Math.min(h.P / h.m / Math.max(sp, 8), muG * .8)) : -clamp(vf, -1, 1) * 1.2) * dt - (inp.brake > .1 && vf > 0 ? muG * .8 * dt : 0);
      c.r += (inp.steer * 1.5 - c.r) * Math.min(1, dt * 7); c.steer += (inp.steer * .4 - c.steer) * Math.min(1, dt * 8);
      const g = c.gear = 1; c.rpm = clamp(.35 + inp.gas * .6, 0, 1) * g; c.beta = Math.atan2(vl, vf); c.vf = vf;
      c.vx = vf * s + vl * k; c.vz = vf * k - vl * s; c.yaw += c.r * dt; c.x += c.vx * dt; c.z += c.vz * dt;
      if ((Math.abs(vl) < 1.5 && (vf > 1 || inp.gas < .1)) || (vf > 0 && Math.abs(c.beta) < .3)) c.bite = 0;
      return;
    }

    // Gearbox
    if (c.shift > 0) c.shift -= dt;
    if (h.ev) c.gear = 1; const gTop = (h.ev ? 1.02 : GEARS[c.gear - 1]) * h.vtop, vg = c.dir ? sp : vf;
    c.rpm = clamp(Math.abs(vg) / gTop, .12, 1.04);
    if (vf >= 0 && c.shift <= 0 && !h.ev) {
      if (c.rpm > .985 && c.gear < 6) { c.gear++; c.shift = h.shift; }
      else if (c.gear > 1 && vg < GEARS[c.gear - 2] * h.vtop * .72) { c.gear--; c.shift = .05; }
    }

    // Engine and brakes
    const mu = h.mu * gA, W = h.m * G;
    const tr = clamp(c.ax / G * .22, -.18, .18);
    const Ff = W * (h.b / h.wb - tr), Fr = W * (h.a / h.wb + tr);
    let drive = 0, brake = inp.brake;
    const rev = vf < 1.5 && inp.brake > .1 && inp.gas < .1;
    if (rev) { drive = vf > -11 ? -inp.brake * h.m * 5 : 0; brake = 0; }
    else if (c.shift <= 0) {
      // electric motors pull hardest from a stop, turbos need a moment to build pressure
      c.boost += clamp(inp.gas - c.boost, -3 * dt, 1.5 * dt); const curve = (h.ev ? .8 : .62 + .5 * c.rpm - .3 * Math.pow(c.rpm, 4)) * (h.asp === 'tc' ? .84 + .16 * c.boost : 1), gear = 1 + (h.accel - 1) * clamp(1.6 - sp / (h.vtop * .5), 0, 1);
      drive = inp.gas * Math.min(h.P * curve * 1.32 * gear / Math.max(sp, 7), h.m * 13) * clamp((h.vtop * 1.02 - vf) / 3, 0, 1);
    }
    const share = h.drive === 'RWD' ? 1 : h.drive === 'AWD' ? h.split : 0;
    let FxR = drive * share, FxF = drive * (1 - share);
    const dir = clamp(vf * 2, -1, 1);
    FxF -= brake * mu * Ff * .92 * h.brk * h.bbF * dir; FxR -= brake * mu * Fr * .62 * h.brk * h.bbR * dir;
    let latR = 1;
    if (inp.hand) { FxR = -mu * Fr * .42 * dir; latR = .34; }
    const capR = mu * Fr * h.gR, capF = mu * Ff * h.gF;
    const useR = Math.min(1, Math.abs(FxR) / capR), useF = Math.min(1, Math.abs(FxF) / capF);
    FxR = clamp(FxR, -capR, capR * (1.35 + .08 * h.dif)); FxF = clamp(FxF, -capF, capF * 1.2);
    // Throttle eats rear side grip; more so once the car is already sliding
    if (!inp.hand) latR = Math.sqrt(Math.max(.3, 1 - Math.pow(useR * (.55 + .1 * h.dif + .45 * slide), 2)));
    const latF = Math.sqrt(Math.max(.35, 1 - Math.pow(useF * .8, 2)));

    const av = Math.max(Math.abs(vf), 3), sg = vf < -.5 ? -1 : 1;
    const aF = Math.atan2(vl + h.a * c.r, av) - c.steer * sg, aR = Math.atan2(vl - h.b * c.r, av);
    c.slipR = aR;
    const curve = a => Math.sin(1.45 * Math.atan(9 * a));
    const bal = h.bias + h.dfb * clamp(sp / 50, 0, 1.5), FyF = -capF * (1.04 + bal * .12) * latF * curve(aF);
    const FyR = -capR * (1.12 - bal * .16) * latR * curve(aR);

    const cs = Math.cos(c.steer), sn = Math.sin(c.steer);
    let ax = (FxR + FxF * cs - FyF * sn) / h.m, ay = (FyR + FyF * cs + FxF * sn) / h.m;
    const roll = .12 + env.drag * (inp.gas > .1 ? 1 : 1.6) + (inp.gas < .05 && !rev ? .7 : 0);
    if (h.glue && !rev && inp.gas > .1 && inp.brake < .1 && vf > -1) ax += inp.gas * 44 * clamp((h.vtop - vf) / 14, 0, 1); // rocket launch, no wheelspin
    ax -= clamp(vf, -1, 1) * roll + vf * Math.abs(vf) * .00035;
    ay -= vl * .02;
    let rd = (h.a * FyF * cs - h.b * FyR) / h.Iz;

    if (sp > 6) {
      // Keep momentum in a powered slide, and stop slides turning into spins
      if (slide && inp.gas > .3 && vf > 4) {
        const e = 5.2 * slide * inp.gas * env.grip * clamp((h.vtop * .72 - sp) / 14, 0, 1);
        ax += e * vf / sp; ay += e * vl / sp;
      }
      const lim = (inp.hand ? .95 : .62) + .1 * h.bias, over = Math.abs(beta) - lim;
      if (over > 0 && env.assist > .3) rd += Math.sign(beta) * over * 26;
      rd -= c.r * h.settle * (.5 + slide * 1.1 * env.assist);
    }
    // Arcade drift: once latched, steering sets the slide angle and the line
    if (env.assist > .3) {
      const st = inp.steer, turn = Math.sign(st), F = inp.hand && sp > 9 && Math.abs(st) > .25;
      if (!c.dir) {
        const donut = h.drive !== 'FWD' && inp.gas > .9 && Math.abs(st) > .85 && sp > 4.5 && sp < 15;
        c.hold = donut ? c.hold + dt : 0;
        if (F || c.hold > .55 || (Math.abs(beta) > .24 && inp.gas > .4 && turn === -Math.sign(beta) && sp > 8)) { c.dir = turn; c.hold = 0; }
      }
      if (c.dir) {
        const q = st * c.dir, mag = -beta * c.dir;
        const idle = inp.gas < .25 && !inp.hand;
        c.hold = idle || q < .12 ? c.hold + dt * (q < -.3 ? 1.6 : 1) : Math.max(0, c.hold - dt * 3);
        const fade = clamp(1 - c.hold / 1.1, 0, 1);
        if ((q < -.5 && mag < .16) || c.hold > 1.15 || sp < 4 || vf < 0) {
          c.dir = q < -.5 && !idle && sp > 9 ? turn : 0; c.hold = 0;
        } else {
          c.latch = Math.min(1, c.latch + dt * 5);
          const aim = (.46 + .24 * clamp(q, -1, 1) + h.lock * .16 + h.bias * .1 + (inp.hand ? .2 : 0)) * fade * (h.glue ? 1.4 : 1);
          const side = c.dir * mu * G * (.5 + .42 * clamp(q, -1, 1)) * (.35 + .65 * Math.min(1, mag / .3)) * (h.glue ? .72 : 1);
          const pull = h.glue && inp.gas > .3 && inp.brake < .1 ? clamp((h.vtop * .98 - sp) * 1.5, -4, 34) * inp.gas : inp.gas * Math.min(h.P / (h.m * Math.max(sp, 9)), 9) * .72 - mu * G * (.36 * Math.min(mag, .9) + (inp.hand ? .22 : 0) + inp.brake * .5) - (idle ? 1.5 : 0) - env.drag;
          const cb = Math.cos(beta), sb = Math.sin(beta), w = c.latch;
          ax += (pull * cb - side * sb - ax) * w; ay += (pull * sb + side * cb - ay) * w;
          const rWant = side / Math.max(sp, 6) + 3.4 * (beta + c.dir * aim);
          rd += ((rWant - c.r) * 9 - rd) * w;
        }
      }
      if (!c.dir) c.latch = Math.max(0, c.latch - dt * 5);
    } else { c.dir = 0; c.latch = 0; }
    if (vf < -3 && sp > 3 && env.assist > .3) {
      const back = Math.atan2(-vl, -vf), w = clamp(vf * Math.tan(c.steer) / h.wb, -mu * G / sp, mu * G / sp) * .7;
      rd = (w + back * 3 - c.r) * 8;
    }
    c.ax += (ax - c.ax) * Math.min(1, dt * 8); c.ay += (ay - c.ay) * Math.min(1, dt * 8);

    c.r = clamp(c.r + rd * dt, -3.4, 3.4);
    vf += ax * dt; vl += ay * dt;
    if (sp < 5) { // parking speeds: roll where the wheels point
      const q = (1 - sp / 5) * Math.min(1, dt * 14);
      if (!(inp.gas > .6 && Math.abs(c.steer) > .3 && h.drive !== 'FWD' && sp > 2.5)) {
        c.r += (vf * Math.tan(c.steer) / h.wb - c.r) * q; vl += -vl * q;
      }
      if (inp.gas < .05 && inp.brake < .05 && Math.abs(vf) < .25) vf = 0;
    }
    const s2 = s, k2 = k; // forces are applied in the frame they were computed in
    c.vx = vf * s2 + vl * k2; c.vz = vf * k2 - vl * s2;
    c.yaw += c.r * dt; c.x += c.vx * dt; c.z += c.vz * dt;
  }
  root.Physics = { handling, rating, cls, perf, newCar, step, clamp, COMPOUND, FIT, TUNE };
})(typeof window === 'undefined' ? globalThis : window);
