// Car handling: a two-axle tyre model tuned for arcade drifting. No rendering in here.
// Axes: heading yaw=0 points to +z. Forward=(sin,cos), left=(cos,-sin). Left is positive.
(function (root) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, G = 9.81;
  const GEARS = [.17, .3, .45, .62, .81, 1.02];

  function handling(spec, b) {
    const m = spec.mass * (1 - .055 * b.wt);
    return {
      m, P: spec.kw * 1000 * (1 + .2 * b.eng), mu: spec.grip * (1 + .07 * b.tyre),
      vtop: spec.top * (1 + .055 * b.eng), drive: spec.drive, lock: .6 + .09 * b.ang,
      a: spec.wb * (1 - spec.front), b: spec.wb * spec.front, wb: spec.wb,
      Iz: m * spec.wb * spec.wb * .3, bias: b.bias / 100
    };
  }

  // Performance rating, 100-999
  function rating(spec, b) {
    const h = handling(spec, b);
    return Math.round(clamp(h.P / h.m * 1.15 + (h.mu - .9) * 700 + h.vtop * 2.1 + b.ang * 6, 100, 999));
  }

  const newCar = () => ({ x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, r: 0, steer: 0, gear: 1, rpm: .2, shift: 0, ax: 0, ay: 0, beta: 0, slipR: 0, speed: 0, vf: 0, air: false, latch: 0, dir: 0, hold: 0, spin: 0, auto: 0, bite: 0, handT: 0, turned: 0, stunt: false, fr: 0, fp: 0, wr: 0, wp: 0, air0: 0, tr: 0, gy: null, vyG: 0 });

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
    c.steer += clamp(want - c.steer, -5.5 * dt, 5.5 * dt);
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
      if (m > 1.2) c.bite = 1;
      else if (inp.gas > .3 && m > .22 && inp.steer * d > -.3) { c.dir = d; c.latch = 1; }
      else c.r *= .3;
    }
    if (c.spin) {
      const d = c.spin, full = Math.atan2(vl, vf), st = c.auto ? d : Math.abs(inp.steer) < .12 ? 0 : inp.steer, muG = h.mu * env.grip * G;
      const keep = inp.gas > .5 && sp < 8 ? 0 : muG * (.08 + .2 * Math.abs(Math.sin(full))) - inp.gas * 1.5;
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
      const muG = h.mu * env.grip * G; c.dir = 0; c.latch = 0;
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
    const gTop = GEARS[c.gear - 1] * h.vtop, vg = c.dir ? sp : vf;
    c.rpm = clamp(Math.abs(vg) / gTop, .12, 1.04);
    if (vf >= 0 && c.shift <= 0) {
      if (c.rpm > .985 && c.gear < 6) { c.gear++; c.shift = .16; }
      else if (c.gear > 1 && vg < GEARS[c.gear - 2] * h.vtop * .72) { c.gear--; c.shift = .05; }
    }

    // Engine and brakes
    const mu = h.mu * env.grip, W = h.m * G;
    const tr = clamp(c.ax / G * .22, -.18, .18);
    const Ff = W * (h.b / h.wb - tr), Fr = W * (h.a / h.wb + tr);
    let drive = 0, brake = inp.brake;
    const rev = vf < 1.5 && inp.brake > .1 && inp.gas < .1;
    if (rev) { drive = vf > -11 ? -inp.brake * h.m * 5 : 0; brake = 0; }
    else if (c.shift <= 0) {
      const curve = .62 + .5 * c.rpm - .3 * Math.pow(c.rpm, 4);
      drive = inp.gas * Math.min(h.P * curve * 1.32 / Math.max(sp, 7), h.m * 13) * clamp((h.vtop * 1.02 - vf) / 3, 0, 1);
    }
    const share = h.drive === 'RWD' ? 1 : h.drive === 'AWD' ? .64 : 0;
    let FxR = drive * share, FxF = drive * (1 - share);
    const dir = clamp(vf * 2, -1, 1);
    FxF -= brake * mu * Ff * .92 * dir; FxR -= brake * mu * Fr * .62 * dir;
    let latR = 1;
    if (inp.hand) { FxR = -mu * Fr * .42 * dir; latR = .34; }
    const capR = mu * Fr, capF = mu * Ff;
    const useR = Math.min(1, Math.abs(FxR) / capR), useF = Math.min(1, Math.abs(FxF) / capF);
    FxR = clamp(FxR, -capR, capR * 1.35); FxF = clamp(FxF, -capF, capF * 1.2);
    // Throttle eats rear side grip; more so once the car is already sliding
    if (!inp.hand) latR = Math.sqrt(Math.max(.3, 1 - Math.pow(useR * (.55 + .45 * slide), 2)));
    const latF = Math.sqrt(Math.max(.35, 1 - Math.pow(useF * .8, 2)));

    const av = Math.max(Math.abs(vf), 3), sg = vf < -.5 ? -1 : 1;
    const aF = Math.atan2(vl + h.a * c.r, av) - c.steer * sg, aR = Math.atan2(vl - h.b * c.r, av);
    c.slipR = aR;
    const curve = a => Math.sin(1.45 * Math.atan(9 * a));
    const FyF = -capF * (1.04 + h.bias * .12) * latF * curve(aF);
    const FyR = -capR * (1.12 - h.bias * .16) * latR * curve(aR);

    const cs = Math.cos(c.steer), sn = Math.sin(c.steer);
    let ax = (FxR + FxF * cs - FyF * sn) / h.m, ay = (FyR + FyF * cs + FxF * sn) / h.m;
    const roll = .12 + env.drag * (inp.gas > .1 ? 1 : 1.6) + (inp.gas < .05 && !rev ? .7 : 0);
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
      rd -= c.r * (.5 + slide * 1.1 * env.assist);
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
          const aim = (.46 + .24 * clamp(q, -1, 1) + h.lock * .16 + h.bias * .1 + (inp.hand ? .2 : 0)) * fade;
          const side = c.dir * mu * G * (.5 + .42 * clamp(q, -1, 1)) * (.35 + .65 * Math.min(1, mag / .3));
          const pull = inp.gas * Math.min(h.P / (h.m * Math.max(sp, 9)), 9) * .72 - mu * G * (.36 * Math.min(mag, .9) + (inp.hand ? .22 : 0) + inp.brake * .5) - (idle ? 1.5 : 0) - env.drag;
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
  root.Physics = { handling, rating, newCar, step, clamp };
})(typeof window === 'undefined' ? globalThis : window);
