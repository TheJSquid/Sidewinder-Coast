// Race courses. Road courses are stitched together from the island's roads; air courses are chains of gates.
{
  const W = World, T = THREE, clamp = Physics.clamp;
  const C = W.course = {}, A = W.air = {};
  // Every course looks the same to the race code: evenly spaced points with heading, height, curvature and a target speed
  function speeds(c, g = 10.5, top = 118) { const v = c.v = c.k.map(k => Math.min(top, Math.sqrt(g / Math.max(Math.abs(k), .0006)))); for (let p = 0; p < 2; p++) for (let i = c.n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[c.at(i + 1)] ** 2 + 2 * 8 * c.step)); return c; }
  const cut = (r, a, b) => { const o = [], n = r.n, len = r.closed ? ((b - a) % n + n) % n || n : Math.abs(b - a), d = r.closed || b > a ? 1 : -1; for (let i = 0; i <= len; i++) { const q = r.at(a + i * d); o.push([r.x[q], r.z[q]]); } return o; };
  function stitch(parts, closed) { // round the joins off so cars can flow from one road onto the next
    const P = []; parts.forEach((p, i) => { const l = p.pts || p, a = i || closed ? 5 : 0, b = i < parts.length - 1 || closed ? 5 : 0; for (let q = p.pts ? 0 : a; q < l.length - (p.pts ? 0 : b); q += p.pts ? 1 : 3) P.push(l[q]); });
    const c = W.sampleRoad(P, closed, 4); c.y = c.x.map((x, i) => W.ground(x, c.z[i]).y); for (let p = 0; p < 2; p++) { const o = c.y.slice(); for (let i = 0; i < c.n; i++) c.y[i] = (o[c.at ? c.at(i - 1) : (i + c.n - 1) % c.n] + o[i] + o[(i + 1) % c.n]) / 3; } W.finish(c); return speeds(c);
  }
  const nearest = (r, x, z) => { let b = 0, d = 1e9; for (let i = 0; i < r.n; i++) { const q = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (q < d) { d = q; b = i; } } return b; };
  W.makeCourses = function () {
    const m = W.main, [, ra, rb] = W.roads, iA = nearest(m, ra.x[0], ra.z[0]), iB = nearest(m, rb.x[0], rb.z[0]), P = W.PLAZA;
    const add = (id, name, laps, line, c, e = {}) => { C[id] = Object.assign(c, { id, name, laps, line, total: c.len * laps, start: 0, ...e }); };
    add('island', 'Island lap', 1, 'The full coast road, town and ridge.', speeds(Object.assign(Object.create(m), {})));
    const rev = { closed: true, len: m.len, step: m.step, n: m.n, x: m.x.slice().reverse(), z: m.z.slice().reverse(), y: m.y.slice().reverse(), tx: [], tz: [], k: [] }; W.finish(rev); add('reverse', 'Island reverse', 1, 'The same road backwards. Every corner is new again.', speeds(rev));
    const over = [[P.x + 20, P.z - 40], [P.x + 38, P.z], [P.x + 20, P.z + 40]];
    add('skidpad', 'Skidpad Grand Prix', 2, 'West coast and town, then across the skidpad.', stitch([cut(m, iB, iA), cut(ra, 0, ra.n - 1), { pts: over }, cut(rb, rb.n - 1, 0)], true));
    add('east', 'East Shore', 1, 'Long sweepers, the sea straight and a dash through the middle.', stitch([cut(m, iA, iB), cut(rb, 0, rb.n - 1), { pts: over.slice().reverse() }, cut(ra, ra.n - 1, 0)], true));
    const [s0, s1] = W.pass.ends; add('summit', 'Summit Pass', 2, 'A climb over the ridge, hairpins, and a fast drop to the sea.', stitch([cut(m, s1, s0), cut(W.pass, 0, W.pass.n - 1)], true));
    add('atoll', 'Atoll Circuit', 2, 'A flat, flowing ring of sand and palms out at sea.', speeds(Object.assign(Object.create(W.atoll), {})));
    // Causeway sprint: straight line, one enormous jump, first past the flag
    { const S = W.strip, q = []; for (let f = 40; f <= S.b0 + 620; f += 40) q.push([S.x - f, S.z]); const c = W.sampleRoad(q, false, 4), lip = S.L + S.ramp, g0 = S.Y + S.h; c.y = c.x.map(x => { const f = S.x - x; if (f > S.L && f <= lip) return S.Y + S.h * Math.pow((f - S.L) / S.ramp, 1.6); const J = S.gap + 260; if (f > lip && f < lip + J) { const t = (f - lip) / J; return S.Y + S.h * (1 - t) + 4 * 26 * t * (1 - t); } return S.y(f); }); W.finish(c); c.k = c.k.map(() => 0); add('sprint', 'Leviathan Sprint', 1, 'Two miles flat out, then the big jump. First to land and cross the line wins.', speeds(c), { start: 14, ramps: 1, total: c.len - 14 * 4 - 130 }); }
    if (W.makeAir) W.makeAir(A, { nearest });
  };
}
