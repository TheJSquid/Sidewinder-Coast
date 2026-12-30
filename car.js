// Cars: specs, parts catalogue, and a mesh builder that lofts each body from a few curves.
{
  const T = THREE, clamp = Physics.clamp;

  // Curves run rear (0) to nose (1): deck height, half width. cabin: [position, roof height]
  const CARS = {
    kestrel: { name: 'Kestrel GT', kind: 'Lightweight coupe', price: 0, mass: 1240, kw: 190, grip: 1.02, top: 66, drive: 'RWD', wb: 2.58, front: .53,
      L: 4.42, W: .89, wr: .33, zf: 1.33, bot: .19, deck: [[0,.82],[.03,.9],[.2,.93],[.4,.87],[.62,.83],[.72,.8],[.82,.77],[.92,.67],[1,.5]],
      cabin: [[.08,.9],[.27,1.17],[.38,1.23],[.48,1.22],[.7,.8]], cw: .75, tw: .53, pillar: .33, paint: '#ff4b2e', nose: 'wide', crease: .9, extra: ['lip'] },
    pico: { name: 'Pico R', kind: 'Hot hatch', price: 8000, mass: 1120, kw: 170, grip: 1.05, top: 62, drive: 'AWD', wb: 2.48, front: .6,
      L: 3.9, W: .87, wr: .32, zf: 1.2, bot: .2, deck: [[0,.84],[.03,.93],[.4,.92],[.68,.89],[.82,.82],[.94,.71],[1,.56]],
      cabin: [[.015,.92],[.07,1.34],[.3,1.44],[.5,1.41],[.77,.87]], cw: .77, tw: .59, pillar: .3, paint: '#f2c21a', nose: 'wide', crease: .8, extra: ['lip'] },
    bulwark: { name: 'Bulwark 70', kind: 'V8 muscle', price: 16000, mass: 1560, kw: 300, grip: .99, top: 73, drive: 'RWD', wb: 2.78, front: .55,
      L: 4.8, W: .95, wr: .35, zf: 1.48, bot: .22, deck: [[0,.86],[.02,.95],[.25,.97],[.6,.92],[.8,.88],[.94,.83],[1,.72]],
      cabin: [[.18,.94],[.36,1.27],[.47,1.33],[.55,1.31],[.67,.93]], cw: .79, tw: .6, pillar: .37, paint: '#1f6f5c', nose: 'slot', crease: 1.4 },
    mule: { name: 'Mule Sport', kind: 'Drift pickup', price: 22000, mass: 1680, kw: 335, grip: 1.0, top: 70, drive: 'RWD', wb: 3.0, front: .57,
      L: 5.0, W: .96, wr: .37, zf: 1.55, bot: .27, deck: [[0,1.0],[.015,1.04],[.4,1.04],[.65,1.01],[.85,.96],[.95,.88],[1,.76]],
      cabin: [[.345,1.02],[.37,1.5],[.45,1.56],[.55,1.54],[.68,1.0]], cw: .83, tw: .66, pillar: .47, paint: '#e9e4d6', bed: true, nose: 'block', crease: 1.1 },
    vanta: { name: 'Vanta S', kind: 'Mid-engine supercar', price: 48000, mass: 1350, kw: 440, grip: 1.2, top: 93, drive: 'AWD', wb: 2.66, front: .43,
      L: 4.52, W: .98, wr: .35, zf: 1.36, bot: .14, deck: [[0,.82],[.03,.9],[.2,.95],[.38,.9],[.58,.84],[.7,.82],[.82,.8],[.91,.68],[1,.46]],
      cabin: [[.1,.9],[.34,1.08],[.48,1.14],[.56,1.12],[.8,.8]], cw: .72, tw: .5, pillar: .4, paint: '#2457d6', nose: 'duct', crease: .7, extra: ['louvre'] },
    hayate: { name: 'Hayate 26', kind: 'Drift coupe', price: 12000, mass: 1260, kw: 235, grip: 1.03, top: 68, drive: 'RWD', wb: 2.6, front: .54,
      L: 4.46, W: .87, wr: .325, zf: 1.36, bot: .18, deck: [[0,.88],[.02,.97],[.24,.985],[.5,.94],[.64,.9],[.82,.865],[.95,.79],[1,.64]],
      cabin: [[.19,.97],[.3,1.27],[.41,1.34],[.53,1.32],[.69,.9]], cw: .74, tw: .56, pillar: .37, paint: '#f4f3ee', nose: 'bars', crease: 1.25 },
    nordfell: { name: 'Nordfell Estate', kind: 'Rally wagon', price: 14000, mass: 1470, kw: 225, grip: 1.07, top: 67, drive: 'AWD', wb: 2.72, front: .57,
      L: 4.76, W: .91, wr: .34, zf: 1.42, bot: .21, deck: [[0,.9],[.015,1.0],[.4,.99],[.66,.94],[.82,.88],[.95,.79],[1,.64]],
      cabin: [[.012,.99],[.055,1.35],[.3,1.47],[.52,1.44],[.72,.94]], cw: .79, tw: .61, pillar: .44, pillar2: .24, doors: 4, paint: '#38b6d8', nose: 'bars', crease: 1, extra: ['rails', 'lip'] },
    ridgeback: { name: 'Ridgeback 4x4', kind: 'Off-road SUV', price: 26000, mass: 1920, kw: 300, grip: .97, top: 62, drive: 'AWD', wb: 2.72, front: .54,
      L: 4.5, W: .97, wr: .42, zf: 1.4, bot: .36, deck: [[0,1.12],[.012,1.2],[.4,1.2],[.66,1.18],[.86,1.14],[.965,1.07],[1,.93]],
      cabin: [[.012,1.19],[.035,1.72],[.3,1.82],[.53,1.8],[.645,1.19]], cw: .86, tw: .74, pillar: .43, pillar2: .23, doors: 4, paint: '#c98a2b', nose: 'block', crease: .8, extra: ['rack', 'spare', 'bull', 'snorkel'] },
    cinder: { name: 'Cinder RS', kind: 'Super sedan', price: 34000, mass: 1690, kw: 410, grip: 1.1, top: 84, drive: 'AWD', wb: 2.86, front: .54,
      L: 4.88, W: .95, wr: .36, zf: 1.48, bot: .18, deck: [[0,.92],[.02,1.01],[.18,1.03],[.45,.98],[.7,.93],[.84,.88],[.94,.77],[1,.6]],
      cabin: [[.09,1.01],[.25,1.34],[.4,1.43],[.53,1.4],[.725,.94]], cw: .81, tw: .6, pillar: .435, pillar2: .235, doors: 4, paint: '#7a1020', nose: 'twin', crease: 1.3, extra: ['lip'] },
    aether: { name: 'Aether LM', kind: 'Le Mans hypercar', price: 95000, mass: 1190, kw: 600, grip: 1.32, top: 100, drive: 'RWD', wb: 2.8, front: .44,
      L: 4.74, W: 1.0, wr: .355, zf: 1.44, bot: .1, deck: [[0,.76],[.03,.86],[.2,.93],[.36,.9],[.54,.83],[.66,.77],[.8,.76],[.91,.62],[1,.38]],
      cabin: [[.15,.9],[.34,1.03],[.5,1.09],[.6,1.06],[.82,.77]], cw: .66, tw: .44, pillar: .42, paint: '#ff8a1f', nose: 'duct', crease: 1.1, extra: ['fin', 'louvre', 'canards'] },
    sprig: { name: 'Sprig 600', kind: 'City car', price: 3000, mass: 780, kw: 62, grip: .96, top: 46, drive: 'FWD', wb: 2.06, front: .6,
      L: 3.24, W: .77, wr: .27, zf: 1.03, bot: .2, deck: [[0,.78],[.04,.9],[.4,.9],[.68,.87],[.84,.78],[.95,.66],[1,.52]],
      cabin: [[.03,.9],[.1,1.3],[.3,1.42],[.54,1.4],[.79,.85]], cw: .69, tw: .53, pillar: .32, paint: '#8fd6c4', nose: 'bars', crease: .5 },
    loaf: { name: 'Loaf Van', kind: 'Camper van', price: 9000, mass: 1580, kw: 130, grip: .95, top: 54, drive: 'RWD', wb: 2.7, front: .52,
      L: 4.5, W: .94, wr: .33, zf: 1.5, bot: .24, deck: [[0,.98],[.02,1.06],[.5,1.06],[.86,1.04],[.95,.98],[1,.82]],
      cabin: [[.008,1.06],[.03,1.8],[.3,1.94],[.7,1.92],[.93,1.03]], cw: .88, tw: .78, pillar: .66, pillar2: .36, doors: 4, paint: '#f0a35e', nose: 'bars', crease: .6, extra: ['rails'] },
    quarry: { name: 'Quarry Baja', kind: 'Desert truck', price: 38000, mass: 1720, kw: 480, grip: 1.02, top: 70, drive: 'AWD', wb: 2.95, front: .53, offroad: 1.16,
      L: 4.9, W: 1.02, wr: .47, zf: 1.52, bot: .44, deck: [[0,1.16],[.02,1.22],[.4,1.22],[.66,1.2],[.85,1.14],[.96,1.02],[1,.88]],
      cabin: [[.35,1.2],[.385,1.72],[.46,1.79],[.56,1.77],[.69,1.19]], cw: .85, tw: .7, pillar: .47, paint: '#e2452f', bed: true, nose: 'block', crease: 1.2, extra: ['bull', 'baja'] },
    marlin: { name: 'Marlin GTC', kind: 'Grand tourer', price: 42000, mass: 1610, kw: 440, grip: 1.12, top: 90, drive: 'RWD', wb: 2.8, front: .5,
      L: 4.74, W: .96, wr: .36, zf: 1.52, bot: .17, deck: [[0,.84],[.03,.94],[.2,.97],[.42,.92],[.62,.88],[.8,.84],[.92,.72],[1,.5]],
      cabin: [[.07,.95],[.24,1.2],[.36,1.28],[.45,1.26],[.63,.88]], cw: .78, tw: .55, pillar: .31, paint: '#123a5e', nose: 'wide', crease: 1.15, extra: ['lip'] },
    ohm: { name: 'Ohm E4', kind: 'Electric sedan', price: 45000, mass: 2050, kw: 560, grip: 1.12, top: 74, drive: 'AWD', ev: 1, wb: 2.95, front: .49,
      L: 4.92, W: .96, wr: .36, zf: 1.56, bot: .17, deck: [[0,.88],[.02,.97],[.2,.98],[.5,.92],[.75,.87],[.9,.78],[1,.56]],
      cabin: [[.06,.98],[.24,1.31],[.42,1.42],[.56,1.38],[.79,.88]], cw: .81, tw: .58, pillar: .45, pillar2: .24, doors: 4, paint: '#e8ecef', nose: 'smooth', crease: .7 },
    tempest: { name: 'Tempest V10', kind: 'Track supercar', price: 72000, mass: 1290, kw: 485, grip: 1.26, top: 95, drive: 'RWD', wb: 2.64, front: .42, aero: [.3, .45],
      L: 4.5, W: 1.0, wr: .355, zf: 1.34, bot: .12, deck: [[0,.84],[.03,.93],[.18,.98],[.36,.92],[.56,.83],[.7,.8],[.83,.76],[.92,.62],[1,.42]],
      cabin: [[.12,.93],[.34,1.08],[.47,1.14],[.56,1.12],[.83,.77]], cw: .71, tw: .48, pillar: .39, paint: '#9adf2c', nose: 'duct', crease: 1.4, extra: ['louvre', 'canards'] },
    vesper: { name: 'Vesper TX', kind: 'Track weapon', price: 150000, mass: 960, kw: 505, grip: 1.42, top: 88, drive: 'RWD', wb: 2.62, front: .44, aero: [1.5, 2],
      L: 4.5, W: 1.02, wr: .345, zf: 1.4, bot: .08, deck: [[0,.72],[.03,.84],[.16,.92],[.34,.86],[.5,.76],[.62,.7],[.74,.74],[.86,.68],[.94,.5],[1,.34]],
      cabin: [[.2,.88],[.36,1.0],[.48,1.05],[.57,1.02],[.74,.74]], cw: .56, tw: .4, pillar: .42, paint: '#0f2b2f', nose: 'duct', crease: 1.5, extra: ['fin', 'louvre', 'canards'] },
    zenith: { name: 'Zenith X1', kind: 'Hybrid hypercar', price: 180000, mass: 1390, kw: 890, grip: 1.35, top: 108, drive: 'AWD', wb: 2.7, front: .44, aero: [.6, .9],
      L: 4.66, W: 1.02, wr: .36, zf: 1.4, bot: .1, deck: [[0,.8],[.03,.9],[.18,.99],[.34,.94],[.52,.84],[.66,.78],[.78,.79],[.9,.65],[1,.4]],
      cabin: [[.14,.95],[.35,1.06],[.48,1.11],[.58,1.08],[.82,.78]], cw: .69, tw: .45, pillar: .41, paint: '#c4122f', nose: 'duct', crease: 1.3, extra: ['louvre', 'canards'] },
    // The joke car: glued to the road, and holds a drift flat out
    deel: { name: 'Deel D90', kind: 'Pocket rocket', price: 5000, mass: 290, kw: 900, grip: 1.55, top: 143, drive: 'AWD', wb: 1.18, front: .52, offroad: 1.5, wet: 1.25, glue: 1, tiny: 1,
      L: 1.9, W: .55, wr: .19, zf: .5, bot: .2, deck: [[0,.55],[.1,.7],[.3,.8],[.5,.82],[.7,.8],[.9,.7],[1,.5]],
      cabin: [[.1,.8],[.3,1.2],[.5,1.3],[.7,1.2],[.9,.75]], cw: .42, tw: .3, pillar: .4, paint: '#7ed957', nose: 'smile', crease: .4 },
    ampere: { name: 'Ampere X', kind: 'Electric hypercar', price: 200000, mass: 1880, kw: 1250, grip: 1.34, top: 112, drive: 'AWD', ev: 1, wb: 2.78, front: .48, aero: [.4, .6],
      L: 4.6, W: 1.01, wr: .37, zf: 1.42, bot: .11, deck: [[0,.78],[.04,.88],[.22,.94],[.42,.88],[.6,.82],[.74,.8],[.86,.74],[.94,.6],[1,.4]],
      cabin: [[.1,.9],[.32,1.07],[.47,1.14],[.58,1.11],[.85,.75]], cw: .74, tw: .47, pillar: .42, paint: '#5a7dff', nose: 'smooth', crease: .8 },
    monolith: { name: 'Monolith 16', kind: 'Top speed king', price: 240000, mass: 1960, kw: 1240, grip: 1.24, top: 124, drive: 'AWD', wb: 2.78, front: .46, aero: [.2, .4],
      L: 4.8, W: 1.03, wr: .38, zf: 1.44, bot: .13, deck: [[0,.84],[.04,.93],[.22,1.0],[.4,.95],[.58,.88],[.72,.85],[.84,.82],[.93,.7],[1,.48]],
      cabin: [[.08,.96],[.3,1.12],[.45,1.19],[.56,1.16],[.8,.84]], cw: .75, tw: .52, pillar: .4, paint: '#1b1e22', nose: 'slot', crease: .9, extra: ['louvre'] }
  };

  const PARTS = {
    paints: ['#ff4b2e','#c4122f','#7a1020','#f2c21a','#ff8a1f','#c98a2b','#1f6f5c','#7ed957','#9adf2c','#2457d6','#123a5e','#38b6d8','#8fd6c4','#6a2fb5','#ff5fa2','#f4f3ee','#cfc4ae','#9aa3a8','#4a5156','#101214'],
    finish: [['gloss','Gloss'],['metal','Metallic'],['satin','Satin'],['matte','Matte'],['pearl','Pearl'],['candy','Candy'],['flip','Color shift'],['weave','Carbon fiber'],['chrome','Chrome']],
    livery: [['none','None'],['stripes','Twin stripes'],['offset','Offset stripe'],['side','Side sash'],['split','Two-tone'],['roof','Roof and hood'],['shard','Shards'],['race','Race number'],['gt','Endurance'],['rally','Rally'],['fade','Fade'],['flames','Flames'],['waves','Waves'],['camo','Camo'],['checker','Checkers'],['hex','Hexagons'],['zebra','Dazzle'],['bolt','Lightning']],
    wheel: [['five','Five spoke'],['six','Split six'],['mesh','Mesh'],['ten','Ten spoke'],['snow','Snowflake'],['dish','Deep dish'],['disc','Turbine'],['fan','Turbofan'],['aero','Aero cover'],['steel','Steelie'],['tri','Tri blade']],
    rims: ['#d9dde0','#9aa0a4','#33383c','#0f1011','#c9a227','#9c5a2c','#f4f3ee','#ff4b2e','#f2c21a','#7ed957','#38b6d8','#6a2fb5','#ff5fa2'],
    rimsize: [['0','Small'],['1','Standard'],['2','Large']], width: [['0','Standard'],['1','Wide'],['2','Extra wide']],
    cmp: [['street','Street'],['sport','Sport'],['slick','Slick'],['drift','Drift'],['rally','Rally'],['rain','Rain']],
    kit: [['0','Stock'],['1','Street'],['2','Widebody'],['3','Race widebody']],
    front: [['none','None'],['lip','Lip'],['splitter','Splitter'],['canard','Splitter and canards']],
    diffuser: [['stock','Stock'],['sport','Sport'],['race','Race']],
    spoiler: [['none','None'],['lip','Lip'],['duck','Ducktail'],['wing','GT wing'],['big','Drift wing'],['swan','Swan neck'],['twin','Twin deck'],['tail','Speed tail']],
    hood: [['stock','Stock'],['scoop','Scoop'],['vent','Vented'],['carbon','Carbon'],['blower','Blower']],
    roof: [['stock','Stock'],['carbon','Carbon'],['scoop','Scoop'],['fin','Shark fin']],
    exhaust: [['stock','Stock'],['quad','Quad'],['center','Center exit'],['side','Side exit'],['titan','Titanium']],
    tint: [['#10181c','Smoke'],['#27454f','Light'],['#050607','Limo'],['#5a3a12','Amber'],['#12304a','Blue'],['#3a1030','Rose']],
    hl: [['#fff3d8','Warm'],['#eaf4ff','White'],['#9fd0ff','Ice blue'],['#ffd23a','Yellow'],['#c79bff','Violet']],
    skin: [['toy','Plastic toy'],['bubble','Googly bubble']],
    pl: [['white','White'],['black','Black'],['yellow','Yellow'],['blue','Blue']],
    glow: [['','Off'],['#ff3fa4','Pink'],['#ff2a1a','Red'],['#ff7a1a','Orange'],['#ffe14f','Gold'],['#8dff4f','Lime'],['#27d3ff','Ice'],['#3b6bff','Blue'],['#8f5bff','Violet'],['#ffffff','White']],
    smoke: ['#f2f2f2','#ff9ac8','#ff6a5a','#ffd08a','#c9f59b','#9adfff','#7aa0ff','#c7a8ff','#55585b']
  };
  const stockBuild = id => ({ paint: CARS[id].paint, paint2: CARS[id].tiny ? '#6a2fb5' : '#f4f3ee', paint3: CARS[id].tiny ? '#ff8a1f' : '#101214', finish: CARS[id].tiny ? 'satin' : 'gloss', skin: 'toy', livery: 'none', num: CARS[id].tiny ? '90' : '27', plate: 'SQUID', pl: 'white', ...CarStyle.stockWheel(id), cal: '#ff4b2e', rimsize: 1, width: 0, cmp: 'street', kit: 0, front: 'none', diffuser: 'stock', spoiler: 'none', hood: 'stock', roof: 'stock', exhaust: 'stock', tint: '#10181c', hl: '#fff3d8', glow: '', smoke: '#f2f2f2', ride: 0, camber: 0, eng: 0, asp: 'na', drv: '', tyre: 0, wt: 0, ang: 0, trn: 0, brk: 0, sus: 0, bias: 0, tpF: 30, tpR: 30, fd: 0, toe: 0, arbF: 0, arbR: 0, spr: 0, damp: 0, aeF: 50, aeR: 50, bb: 0, bp: 0, dif: 0, split: 0 });

  // Join many geometries into one with vertex colours
  function merge(list) {
    let n = 0; const gs = list.map(([g, col]) => { g = g.index ? g.toNonIndexed() : g; n += g.attributes.position.count; return [g, new T.Color(col || '#fff')]; });
    const p = new Float32Array(n * 3), no = new Float32Array(n * 3), c = new Float32Array(n * 3); let o = 0;
    for (const [g, col] of gs) {
      p.set(g.attributes.position.array, o * 3); no.set(g.attributes.normal.array, o * 3);
      for (let i = 0; i < g.attributes.position.count; i++) { c[(o + i) * 3] = col.r; c[(o + i) * 3 + 1] = col.g; c[(o + i) * 3 + 2] = col.b; }
      o += g.attributes.position.count;
    }
    const r = new T.BufferGeometry();
    r.setAttribute('position', new T.BufferAttribute(p, 3)); r.setAttribute('normal', new T.BufferAttribute(no, 3)); r.setAttribute('color', new T.BufferAttribute(c, 3));
    return r;
  }
  const box = (w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const g = new T.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };

  const raw = (c, t) => { if (t <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (t <= c[i][0]) { const a = c[i - 1], b = c[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return c[c.length - 1][1]; };
  const curve = (c, t, w) => { let s = 0; for (let i = -3; i <= 3; i++) s += raw(c, t + i * w); return s / 7; };
  const VS = 3.8; // metres covered by the livery texture across the body

  function shape(sp, b) {
    const L = sp.L, kit = +b.kit, zf = sp.zf, zr = sp.zf - sp.wb, R = sp.wr * 1.13;
    const edge = z => { const q = clamp((Math.abs(z) - L / 2 + .09) / .09, 0, 1); return 1 - Math.sqrt(1 - q * q * .9); };
    const flare = [.025, .055, .13, .15][kit];
    const ga = (z, c, s) => Math.exp(-(((z - c) / s) ** 2)), c1 = (sp.cabin[sp.cabin.length - 1][0] - .5) * L;
    return {
      fen: z => .042 * ga(z, zf, .5) + .036 * ga(z, zr, .55), mid: z => clamp(1.25 - Math.abs(z - (zf + zr) / 2) / (sp.wb * .5 - R * .55), 0, 1), run: z => clamp((L / 2 - .12 - Math.abs(z)) / .5, 0, 1), scoop: z => .034 * ga(z, (zf + zr) / 2 - .1, sp.wb * .3), bulge: z => z > c1 - .1 ? .02 * clamp((z - c1 + .1) / .3, 0, 1) * clamp((L / 2 - .1 - z) / .4, 0, 1) : 0,
      zf, zr, R, bot: sp.bot - [0, .035, .045, .05][kit],
      deck: z => curve(sp.deck, z / L + .5, .012) - edge(z) * .035,
      wid: z => {
        const t = z / L + .5, e = Math.pow(Math.abs(t * 2 - 1), 5);
        return sp.W * (1 - .13 * e) - .02 - edge(z) * .06 + flare * (Math.exp(-(((z - zf) / .46) ** 2)) + 1.15 * Math.exp(-(((z - zr) / .5) ** 2)));
      }
    };
  }

  function loft(rings, uvOf, groupOf) { // rings: [{z, pts:[[x,y]..]}]
    const n = rings[0].pts.length, pos = [], uv = [], groups = {};
    for (const r of rings) for (const [x, y] of r.pts) { pos.push(x, y, r.z); uv.push(...uvOf(x, y, r)); }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n - 1; j++) {
      const a = i * n + j, k = groupOf(i, j); if (k < 0) continue;
      (groups[k] = groups[k] || []).push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
    const g = new T.BufferGeometry(); let idx = [];
    for (const k of Object.keys(groups).sort()) { g.addGroup(idx.length, groups[k].length, +k); idx = idx.concat(groups[k]); }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  function bodyGeo(sp, b, hq) {
    const S = shape(sp, b), L = sp.L, zs = [];
    for (let i = 0; i <= 84; i++) zs.push((i / 84 - .5) * L);
    for (const w of [S.zf, S.zr]) for (const e of [-1, -.995, -.96, .96, .995, 1]) zs.push(w + e * S.R);
    for (const e of [.09, .07, .05, .034, .02, .01, .004]) zs.push(L / 2 - e, e - L / 2);
    if (hq) for (let i = 0; i < 84; i++) { zs.push(((i + .5) / 84 - .5) * L); if (i > 66 || i < 12) zs.push(((i + .25) / 84 - .5) * L, ((i + .75) / 84 - .5) * L); }
    zs.sort((a, c) => a - c);
    const rings = zs.map(z => {
      const w = S.wid(z), top = S.deck(z), t = z / L + .5;
      let bot = S.bot + (z > 0 ? (hq ? .05 : .14) : .14) * Math.pow(Math.abs(t * 2 - 1), 9);
      for (const c of [S.zf, S.zr]) { const d = Math.abs(z - c); if (d < S.R) bot = Math.max(bot, sp.wr + Math.sqrt(S.R * S.R - d * d)); }
      const sh = top - .1, half = [], cr = (sp.crease || 1) * S.mid(z), run = (sp.crease || 1) * S.run(z), rec = S.scoop(z) + .02 * cr;
      const f = q => bot + (sh - bot) * q;
      // sill, lower ridge, hollowed door, then a crisp shoulder line with a step above it
      half.push([w * .955, bot], [w * (.985 + .006 * cr), f(.07)], [w * (.992 + .012 * cr), f(.17)], [w * (.99 + .008 * cr), f(.2)], [w * (.988 - rec * .75), f(.27)], [w * (.988 - rec), f(.42)], [w * (.992 - rec * .55), f(.6)], [w * (1 + .006 * run), f(.735)], [w * (1.002 + .009 * run), f(.752)], [w * (1 - .004 * run), f(.768)], [w * (.985 - .008 * run), f(.86)], [w * (.968 - .003 * run), f(.95)], [w * .94, sh + .05 + S.fen(z) * .7], [w * .9, top - .012 + S.fen(z)], [w * .82, top + S.fen(z) * .8], [w * .6, top + .016], [w * .3, top + .02 + S.bulge(z)], [0, top + .024 + S.bulge(z) * .55]);
      const pts = half.concat(half.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
      return { z, pts, top, w };
    });
    const uvOf = (x, y, r) => [r.z / L + .5, .5 - Math.sign(x) * (Math.abs(x) + Math.max(0, r.top - y)) / VS];
    const zc = t => (t - .5) * L, ho = zc(Math.max(sp.cabin[0][0] + .03, sp.pillar - .13)), hc = zc(sp.cabin[sp.cabin.length - 1][0]) - .34, m1 = rings[0].pts.length - 2;
    const g = loft(rings, uvOf, (i, j) => hq && rings[i].z > ho && rings[i + 1].z < hc && Math.min(j, m1 - j) >= 15 ? -1 : 0); // opening for the interior
    // nose and tail caps
    const caps = [0, rings.length - 1].map(i => {
      const r = rings[i], sh = new T.Shape(r.pts.map(([x, y]) => new T.Vector2(x, y))), c = new T.ShapeGeometry(sh);
      if (!i) { c.index.array.reverse(); const nn = c.attributes.normal; for (let q = 0; q < nn.count; q++) nn.setZ(q, -1); }
      const u = c.attributes.uv, p = c.attributes.position;
      for (let q = 0; q < p.count; q++) u.setXY(q, i ? .94 + p.getY(q) * .08 : .06 - p.getY(q) * .05, .5 - p.getX(q) / VS);
      c.translate(0, 0, r.z); return c;
    });
    return { g, caps, S, rings, ho, hc };
  }

  function cabinGeo(sp, S) {
    const L = sp.L, c = sp.cabin, t0 = c[0][0], t1 = c[c.length - 1][0], rings = [], N = 44;
    for (let i = 0; i <= N; i++) {
      const t = t0 + (t1 - t0) * i / N, z = (t - .5) * L, d = S.deck(z), h = Math.max(d, i && i < N ? curve(c, t, .007) : d), q = clamp((h - d) / .3, 0, 1);
      const cw = Math.min(sp.cw, S.wid(z) * .9), tw = cw + (sp.tw - cw) * clamp((h - d) / (Math.max(...c.map(e => e[1])) - .9), 0, 1);
      const half = [[cw, d - .03], [cw * .995, d + .02], [cw + (tw - cw) * .1, d + (h - d) * .12 + .012], [cw + (tw - cw) * .86, d + (h - d) * .88], [tw * .985, h - .012 * q], [tw * .9, h + .008], [tw * .5, h + .026], [0, h + .032]];
      rings.push({ z, t, h, d, pts: half.concat(half.slice(0, -1).reverse().map(([x, y]) => [-x, y])) });
    }
    const slope = i => Math.abs((rings[i + 1].h - rings[i].h) / (rings[i + 1].z - rings[i].z)), m = rings[0].pts.length - 1;
    return loft(rings, (x, y, r) => [r.z / L + .5, .5 - x / VS], (i, j) => {
      const k = Math.min(j, m - 1 - j), r = rings[i];
      if (k < 2) return 0;
      if (k === 2) return r.h - r.d < .1 || Math.abs(r.t - sp.pillar) < .013 || sp.pillar2 && Math.abs(r.t - sp.pillar2) < .014 ? 0 : 1;
      if (k < 5) return 0;
      return slope(i) > .24 && Math.min(i, N - i) > 0 ? 1 : 0;
    });
  }

  // ---- livery: painted in metres on an unrolled body --------------------------------------
  function shade(hex, k) { const c = new T.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }
  function livery(sp, b, cv) {
    const w = cv.width, h = cv.height, x = cv.getContext('2d'), L = sp.L;
    const M = (a = 1, d = 1, e = 0, f = 0) => x.setTransform(w / L * a, 0, 0, h / VS * d, w / L * e, h / 2 + h / VS * f);
    M(); x.fillStyle = b.paint; x.fillRect(0, -2, L, 4); if (b.finish === 'weave') { const k = new T.Color(b.paint), n = 230, st = L / n; for (let i = 0; i < n; i++) for (let j = -90; j < 90; j++) { x.fillStyle = (i + j) % 4 < 2 ? 'rgba(6,7,8,.78)' : 'rgba(38,41,44,.62)'; x.fillRect(i * st, j * .021, st, .0212); } } CarStyle.trim(sp, x, shape(sp, b), L, shade); x.fillStyle = b.paint2; x.strokeStyle = b.paint2;
    const sides = f => { for (const s of [1, -1]) { x.save(); x.transform(1, 0, 0, s, 0, 0); f(s); x.restore(); } };
    const poly = p => { x.beginPath(); p.forEach(([a, c], i) => i ? x.lineTo(a, c) : x.moveTo(a, c)); x.closePath(); x.fill(); };
    if (b.livery === 'stripes') { x.fillRect(0, -.36, L, .26); x.fillRect(0, .1, L, .26); }
    if (b.livery === 'side') sides(() => { poly([[.2, 1.12], [L * .7, 1.2], [L, 1.02], [L, 1.12], [L * .7, 1.34], [.2, 1.3]]); x.fillRect(.2, 1.37, L * .62, .035); });
    if (b.livery === 'split') sides(() => poly([[0, 1.08], [L * .45, 1.18], [L, 1.02], [L, 2], [0, 2]]));
    if (b.livery === 'shard') { let q = 7; const r = () => (q = q * 16807 % 2147483647) / 2147483647; sides(() => { for (let i = 0; i < 16; i++) { const a = r() * L * .75, c = r() * 1.5, l = .5 + r() * 1.1; x.fillStyle = i % 3 ? b.paint2 : shade(b.paint, .45); poly([[a, c], [a + l, c + .12 + r() * .2], [a + l * .3, c + .2 + r() * .22]]); } }); }
    if (b.livery === 'fade') sides(() => { for (let i = 0; i < 26; i++) for (let j = 0; j < 14; j++) { const k = 1 - i / 26, s = .13 * k; x.fillRect(i * L / 34 + (j % 2) * .06, j * .14, s, s * .8); } });
    if (b.livery === 'race') { x.fillRect(0, -.16, L, .32); sides(() => poly([[0, 1.3], [L * .5, 1.36], [L, 1.2], [L, 2], [0, 2]])); }
    const c3 = b.paint3 || '#101214', rn = q => () => (q = q * 16807 % 2147483647) / 2147483647;
    if (b.livery === 'offset') { x.fillRect(0, .14, L, .34); x.fillStyle = c3; x.fillRect(0, .07, L, .045); x.fillRect(0, .505, L, .045); }
    if (b.livery === 'roof') { const a = sp.cabin[0][0] * L; sides(() => { x.beginPath(); x.moveTo(a, 0); x.lineTo(L, 0); x.lineTo(L, .5); x.lineTo(L * .8, .74); x.lineTo(a, .74); x.fill(); }); }
    if (b.livery === 'gt') { sides(() => { poly([[0, 1.34], [L * .36, 1.36], [L * .62, 1.0], [L, .82], [L, 1.02], [L * .66, 1.16], [L * .42, 1.52], [0, 1.52]]); x.fillStyle = c3; poly([[0, 1.24], [L * .33, 1.26], [L * .6, .9], [L, .72], [L, .8], [L * .62, .97], [L * .35, 1.33], [0, 1.32]]); x.fillStyle = b.paint2; }); x.fillRect(0, -.2, L * .3, .4); }
    if (b.livery === 'rally') { sides(() => { x.fillStyle = b.paint2; poly([[L * .02, .95], [L * .4, .95], [L * .3, 1.6], [L * .02, 1.6]]); x.fillStyle = c3; poly([[L * .42, .95], [L * .47, .95], [L * .37, 1.6], [L * .32, 1.6]]); poly([[L * .49, .95], [L * .51, .95], [L * .41, 1.6], [L * .39, 1.6]]); }); x.fillStyle = b.paint2; x.fillRect(L * .72, -.42, L * .22, .84); }
    if (b.livery === 'flames') { const r = rn(31); for (const [c, k] of [[c3, 1.16], [b.paint2, 1], [b.paint, .52]]) { x.fillStyle = c; sides(() => { for (let i = 0; i < 9; i++) { const y = i * .19 + .06, l = (.34 + (Math.sin(i * 2.4) * .5 + .5) * .34) * L * k, h = .15 * (.7 + k * .3); x.beginPath(); x.moveTo(L, y - h); x.bezierCurveTo(L - l * .4, y - h * 1.5, L - l * .55, y + h * .7, L - l, y - h * .1); x.bezierCurveTo(L - l * .6, y + h * 1.5, L - l * .4, y + h * .1, L, y + h); x.fill(); } }); } x.fillStyle = b.paint2; }
    if (b.livery === 'waves') { for (const [c, o, w] of [[b.paint2, 0, .13], [c3, .2, .05], [b.paint2, .34, .07]]) { x.strokeStyle = c; x.lineWidth = w; sides(() => { x.beginPath(); for (let i = 0; i <= 60; i++) { const z = L * i / 60; x.lineTo(z, .95 + o + Math.sin(z * 2.3 + .6) * .13 - z * .02); } x.stroke(); }); } x.strokeStyle = b.paint2; }
    if (b.livery === 'camo') { const r = rn(97); for (let i = 0; i < 130; i++) { x.fillStyle = [b.paint2, c3, shade(b.paint, .62)][i % 3]; const a = r() * L, c = (r() - .5) * 3.6, w = .12 + r() * .2; x.beginPath(); for (let k = 0; k <= 10; k++) { const t = k / 10 * 6.283, q = w * (.7 + r() * .6); x.lineTo(a + Math.cos(t) * q * 1.7, c + Math.sin(t) * q * .8); } x.fill(); } }
    if (b.livery === 'checker') { for (let i = 0; i < 40; i++) for (let j = -12; j < 12; j++) if ((i + j) % 2 === 0) { const k = clamp(1.25 - i / 17, 0, 1); if (k > .05) { const s = .15 * k; x.fillRect(i * .15 + (.15 - s) / 2, j * .15 + (.15 - s) / 2, s, s); } } }
    if (b.livery === 'hex') { const r = rn(53), s = .1; x.lineWidth = .012; for (let i = 0; i < 40; i++) for (let j = -14; j < 15; j++) { const a = i * s * 1.5, c = j * s * 1.732 + (i % 2) * s * .866, k = 1 - i / 34; if (r() > k * .85) continue; x.fillStyle = r() < .3 ? c3 : b.paint2; x.beginPath(); for (let q = 0; q < 6; q++) x.lineTo(a + Math.cos(q * Math.PI / 3) * s * .92, c + Math.sin(q * Math.PI / 3) * s * .92); x.fill(); } }
    if (b.livery === 'zebra') { const r = rn(71); sides(() => { for (let i = 0; i < 15; i++) { const a = i * L / 13 - .3, w = .1 + r() * .12, k = (i % 4 - 1.5) * .35; x.fillStyle = i % 5 === 2 ? c3 : b.paint2; poly([[a, 0], [a + w, 0], [a + w + k, .9], [a + w - k * .4, 2], [a - k * .4, 2], [a + k, .9]]); } }); }
    if (b.livery === 'bolt') sides(() => { for (const [c, g] of [[c3, .035], [b.paint2, 0]]) { x.fillStyle = c; poly([[L + g, .78 - g], [L * .62, 1.05 - g], [L * .66, 1.17 - g], [L * .3, 1.2 - g], [L * .36, 1.34 - g], [-g, 1.5], [L * .28, 1.46 + g], [L * .24 - g, 1.32 + g], [L * .6 + g, 1.3 + g], [L * .55, 1.18 + g], [L + g, .92 + g]]); } });
    x.fillStyle = b.paint2; x.strokeStyle = b.paint2;
    // number roundels, turned to read correctly on each side
    if (['race', 'side', 'gt', 'rally', 'checker'].includes(b.livery)) for (const s of [1, -1]) {
      x.save(); x.translate(L * .47, s * 1.2); x.scale(-s, s);
      x.fillStyle = b.livery !== 'side' ? '#fff' : b.paint2; x.beginPath(); x.arc(0, 0, .235, 0, 7); x.fill();
      x.fillStyle = '#111'; x.font = 'italic 800 .32px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(b.num, 0, .015); x.restore();
    }
    // panel gaps
    x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = .014;
    const cz = t => t * L, d1 = cz(sp.cabin[sp.cabin.length - 1][0]) - .32, d0 = cz(sp.pillar) - .06, nose = L * .965, scut = cz(sp.cabin[sp.cabin.length - 1][0]) + .06, tail = cz(sp.cabin[0][0]) - .03;
    sides(() => { x.beginPath(); x.moveTo(d1, .9); x.lineTo(d1 + .03, 1.45); x.lineTo(d0 + .12, 1.48); x.lineTo(d0, 1.2); x.lineTo(d0, .9); x.moveTo(scut, .72); x.lineTo(nose - .1, .6); x.lineTo(nose, .45); x.lineTo(nose, 0); x.moveTo(.1, 0); x.lineTo(.1, .66); x.lineTo(Math.max(tail, .16), .68); if (sp.doors) { const e = d0 - .02, r = (sp.zf - sp.wb) + L / 2 + sp.wr * 1.2; x.moveTo(e, .9); x.lineTo(r - .18, .9); x.lineTo(r - .12, 1.12); x.lineTo(r + .12, 1.42); x.lineTo(e + .1, 1.48); } x.stroke();
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(d0 + .07, 1.0, .19, .035); });
    if (b.roof === 'carbon') { x.fillStyle = '#17191b'; const a = (sp.cabin[1][0] - .01) * L, c = (sp.cabin[3][0] + .01) * L; x.fillRect(a, -.58, c - a, 1.16); }
    if (b.hood === 'carbon' || b.hood === 'vent') {
      if (b.hood === 'carbon') { x.fillStyle = '#17191b'; sides(() => poly([[scut, 0], [scut, .72], [nose - .1, .6], [nose, .45], [nose, 0]])); }
      x.fillStyle = '#08090a'; sides(() => { for (let i = 0; i < 4; i++) poly([[scut + .3 + i * .11, .2], [scut + .27 + i * .11, .46], [scut + .32 + i * .11, .46], [scut + .35 + i * .11, .2]]); });
    }
  }

  function paintMat(b, map, lite) {
    const o = { satin: [.3, .46, .25], candy: [.62, .22, 1], flip: [.6, .24, 1], weave: [.35, .34, 1], gloss: [.12, .3, 1], metal: [.72, .3, 1], matte: [.1, .72, 0], pearl: [.35, .28, 1], chrome: [1, .06, 0] }[b.finish];
    if (lite) return new T.MeshStandardMaterial({ map, metalness: o[0] * .7, roughness: o[1], envMapIntensity: 1 });
    const m = new T.MeshPhysicalMaterial({ map, metalness: o[0], roughness: o[1], clearcoat: o[2], clearcoatRoughness: .06, envMapIntensity: 1.1 });
    if (b.finish === 'candy') { m.sheen = .6; m.sheenColor = new T.Color(b.paint); m.sheenRoughness = .3; m.clearcoatRoughness = .02; }
    if (b.finish === 'flip') { m.iridescence = 1; m.iridescenceIOR = 2.3; m.iridescenceThicknessRange = [260, 620]; }
    if (b.finish === 'pearl') { m.iridescence = 1; m.iridescenceIOR = 1.9; m.iridescenceThicknessRange = [180, 420]; }
 if (b.finish !== 'matte' && b.finish !== 'chrome') { m.normalMap = flakes(); m.normalScale.set(b.finish === 'gloss' ? .05 : .16, b.finish === 'gloss' ? .05 : .16); }
    return m;
  }
  let fl; function flakes() { if (fl) return fl; fl = Noise.fromDrawing(256, 256, (x, w, h) => { for (let i = 0; i < 9000; i++) { const v = 90 + Math.random() * 165 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 2.5, 2.5); } }, .8).normalMap; fl.repeat.set(14, 12); return fl; }

  // ---- wheels -------------------------------------------------------------------------------
  function wheelGeo(sp, b) {
    const R = sp.wr, W = .25 + .03 * Math.min(2, +b.kit) + .03 * (+b.width || 0), r = R * [.68, .74, .8][b.rimsize ?? 1], rim = [], h = W / 2;
    const tyre = new T.LatheGeometry([[r, -h], [R * .93, -h], [R * .985, -h * .8], [R, -h * .5], [R, h * .5], [R * .985, h * .8], [R * .93, h], [r, h]].map(p => new T.Vector2(...p)), 32);
    const lip = new T.LatheGeometry([[r + .004, h + .004], [r - .018, h], [r - .035, h - .05], [r - .04, -h], [r, -h]].map(p => new T.Vector2(...p)), 32);
    rim.push([lip, b.rim]);
    const sy = h - .045, sk = (n, f) => { for (let i = 0; i < n; i++) for (const g of f(i)) { g.rotateY(i / n * Math.PI * 2); rim.push([g, b.rim]); } };
    const bar = (w, t, l, off = 0, tw = 0) => box(w, t, l, off, sy, l / 2 + .02, 0, tw);
    if (b.wheel === 'five') sk(5, () => [bar(.07, .035, r - .04)]);
    if (b.wheel === 'ten') sk(10, () => [bar(.024, .035, r - .04)]);
    if (b.wheel === 'mesh') sk(9, () => [bar(.02, .03, r - .035, .025, .22), bar(.02, .03, r - .035, -.025, -.22)]);
    if (b.wheel === 'tri') sk(3, () => [bar(.13, .035, r - .04), bar(.03, .05, r - .04)]);
    if (b.wheel === 'six') sk(6, () => [bar(.03, .035, r - .04, .03), bar(.03, .035, r - .04, -.03)]); if (b.wheel === 'snow') sk(7, () => [bar(.03, .035, r * .6), bar(.02, .03, r - .04, .02, .16), bar(.02, .03, r - .04, -.02, -.16)]); if (b.wheel === 'dish') sk(4, () => [bar(.085, .035, r - .06)]); if (b.wheel === 'fan' || b.wheel === 'aero') { rim.push([new T.CylinderGeometry(r - .02, r - .02, .02, 28).translate(0, sy, 0), b.rim]); sk(b.wheel === 'fan' ? 14 : 5, () => [box(b.wheel === 'fan' ? .012 : .06, .012, r * .4, 0, sy + .012, r * .72)]); for (let i = rim.length - (b.wheel === 'fan' ? 14 : 5); i < rim.length; i++) rim[i][1] = '#0d0e0f'; }
    if (b.wheel === 'disc') sk(16, () => [box(.045, .012, r - .06, 0, sy, r / 2 + .02, 0, 0, .5)]);
    if (b.wheel === 'steel') { const d = new T.LatheGeometry([[r - .03, sy - .02], [r * .7, sy - .05], [r * .5, sy + .01], [0, sy + .015]].map(p => new T.Vector2(...p)), 24); rim.push([d, b.rim]); sk(8, () => { const g = new T.CylinderGeometry(.022, .022, .02, 10); g.translate(0, sy - .035, r * .72); return [g]; }); for (let i = rim.length - 8; i < rim.length; i++) rim[i][1] = '#0b0b0c'; }
    const hub = new T.CylinderGeometry(.045, .055, .05, 14); hub.translate(0, sy + .005, 0); rim.push([hub, b.rim]);
    const disc = new T.CylinderGeometry(r * .74, r * .74, .025, 24); disc.translate(0, -.01, 0);
    const a = merge([[tyre, '#141516'], [disc, '#5c6064']]), c = merge(rim);
    a.rotateZ(-Math.PI / 2); c.rotateZ(-Math.PI / 2); // outer face to +x
    return [a, c, W];
  }

  const M = {}; // shared trim materials
  function mats() {
    if (M.dark) return;
    M.dark = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .1 });
    M.tyre = new T.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
  }

  function build(id, b, lite) {
    mats(); if (CARS[id].tiny) return (b.skin === 'bubble' ? TinyBubble : Tiny).build(CARS[id], b, lite, { merge, box, glowTex, M, paintMat });
    const sp = CARS[id], g = new T.Group(), body = new T.Group(), kit = +b.kit; g.add(body);
    const cv = document.createElement('canvas'); cv.width = lite ? 512 : 2048; cv.height = lite ? 512 : 2048; livery(sp, b, cv);
    const map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    const paint = paintMat(b, map, lite), glass = new T.MeshStandardMaterial({ color: b.tint, roughness: .06, metalness: .55, envMapIntensity: 1.3 });
    const flat = lite ? paint.clone() : paint.clone(); flat.map = null; flat.color.set(b.paint);
    const HQ = !lite, { g: bg, caps, S, ho, hc } = bodyGeo(sp, b, HQ), L = sp.L, F = L / 2, wf = S.wid(F), wb = S.wid(-F), hf = S.deck(F), hb = S.deck(-F), bot = S.bot + .14, botF = HQ ? S.bot + .05 : bot;
    // plan-view curve: the nose and tail wrap around toward the corners, and everything bolted on follows
    const boxy = sp.st.boxy, f0 = Math.max(S.zf + S.R + .02, F - .62), r0 = Math.min(S.zr - S.R - .02, -F + .5), swp = boxy ? .1 : .19, rake = boxy ? .04 : .07, ym = botF + (hf - botF) * .3;
    const bend = (x, y, z) => { if (!HQ) return 0; if (z > f0) { let q = clamp((z - f0) / (F - f0), 0, 1); q = q * q * (3 - 2 * q); return -q * (swp * Math.pow(Math.min(1.1, Math.abs(x) / sp.W), 2.3) + rake * clamp((y - ym) / (hf - ym + .01), 0, 1.2) + .05 * clamp((botF + .1 - y) / .1, 0, 1)); } if (z < r0) { let q = clamp((r0 - z) / (r0 + F), 0, 1); q = q * q * (3 - 2 * q); return q * (.17 * Math.pow(Math.min(1.1, Math.abs(x) / sp.W), 2.4) + .05 * clamp((ym - y) / .25, 0, 1)); } return 0; };
    const warp = geo => { if (geo.userData.bent) return geo; geo.userData.bent = 1; const p = geo.attributes.position, n = geo.attributes.normal, e = .004; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z <= f0 && z >= r0) continue; const g0 = bend(x, y, z), gx = (bend(x + e, y, z) - bend(x - e, y, z)) / (2 * e), gy = (bend(x, y + e, z) - bend(x, y - e, z)) / (2 * e), gz = (bend(x, y, z + e) - bend(x, y, z - e)) / (2 * e), a = n.getZ(i) / Math.max(.3, 1 + gz), nx = n.getX(i) - gx * a, ny = n.getY(i) - gy * a, l = Math.hypot(nx, ny, a) || 1; p.setZ(i, z + g0); n.setXYZ(i, nx / l, ny / l, a / l); } return geo; };
    const add = (geo, mat, sh = true) => { if (HQ) warp(geo); const m = new T.Mesh(geo, mat); m.castShadow = sh; m.receiveShadow = false; body.add(m); return m; };
    add(bg, paint); caps.forEach(c => add(c, paint, false)); const cg = cabinGeo(sp, S), cabin = add(cg, [paint, glass]);
    if (HQ) {
      if (b.finish !== 'chrome') { paint.color.setScalar(.66); flat.color.multiplyScalar(.66); } CarDetail.shine(paint); CarDetail.shine(flat); CarDetail.shine(glass, 'glass'); paint.bumpMap = CarDetail.relief(sp, b, 2048, 1024, VS); paint.bumpScale = 1.1; paint.addEventListener('dispose', () => paint.bumpMap.dispose()); cabin.renderOrder = 2;
      glass.transparent = true; glass.opacity = { '#27454f': .3, '#050607': .88, '#5a3a12': .55 }[b.tint] || .52; glass.roughness = .02; glass.metalness = 0;
      const K = CarDetail.mats(); add(cg, [K.liner, K.none], false); const top = S.deck((ho + hc) / 2) + .01, tub = new T.BoxGeometry(sp.W * 1.24, top - .47, hc - ho + .08); tub.translate(0, (top + .47) / 2, (ho + hc) / 2); add(tub, K.liner, false);
    }

    if (sp.st.top && b.livery === 'none' && b.roof !== 'carbon') { const m = flat.clone(); m.color.set(sp.st.top); if (HQ) { m.color.multiplyScalar(.8); CarDetail.shine(m); } cabin.material = [m, glass]; }

    // dark trim: underbody, arches, grille, bumpers, skirts
    const D = [], K = '#0d0e10', C2 = '#1b1d20';
    D.push([box(sp.W * 1.42, .3, L * .93, 0, S.bot + .17, 0), K]);
    for (const z of [S.zf, S.zr]) { const lo = sp.wr - .05, hi = Math.min(sp.wr + .37, S.deck(z + .4) - .07, S.deck(z - .4) - .07); D.push([box(sp.W * 1.5, hi - lo, .8, 0, (hi + lo) / 2, z), K]); }
    if (!HQ) D.push([box(wf * 1.3, Math.max(.1, (hf - bot) * .34), .05, 0, bot + (hf - bot) * .24, F - .005), K]);
    if (!HQ && sp.st.boxy) D.push([box(wf * 1.72, .15, .05, 0, hf - .13, F - .008), K]);
    D.push([box(wb * 1.5, .15, .06, 0, bot + .04, -F + .005), K]);
    if (kit) {
      D.push([box(wf * 1.9, .025, .34, 0, S.bot + .03, F - .06), C2]);
      for (const s of [1, -1]) { D.push([box(.09, .06, sp.wb - S.R * 2 + .05, s * (S.wid(0) - .005), S.bot + .02, (S.zf + S.zr) / 2), C2]); }
      for (let i = -2; i <= 2; i++) D.push([box(.02, .13, .3, i * .2, S.bot + .08, -F + .08, .25), C2]);
    }
    if (kit > 1) for (const s of [1, -1]) { D.push([box(.02, .1, .32, s * (wf * .97), bot + .12, F - .12, 0, 0, s * .35), C2]); for (const z of [S.zf, S.zr]) for (let i = 0; i < 5; i++) { const a = (.18 + i * .16) * Math.PI, ry = sp.wr + Math.sin(a) * (S.R + .035), rz = z + Math.cos(a) * (S.R + .035); const bolt = new T.SphereGeometry(.013, 6, 5); bolt.translate(s * S.wid(rz) * .995, ry, rz); D.push([bolt, '#888d91']); } }
    for (const s of [1, -1]) { // exhausts and mirrors
      if (!HQ) { const e = new T.CylinderGeometry(.045, .045, .14, 14, 1, true); e.rotateX(Math.PI / 2); e.translate(s * wb * .58, bot + .02, -F - .03); D.push([e, '#9aa0a4']);
      const e2 = new T.CircleGeometry(.042, 14); e2.rotateY(Math.PI); e2.translate(s * wb * .58, bot + .02, -F - .06); D.push([e2, '#050505']); }
      const mz = (sp.cabin[sp.cabin.length - 1][0] - .5) * L - .42; D.push([box(.14, .03, .04, s * (sp.cw + .05), S.deck(mz) + .07, mz), K]);
      const mir = new T.SphereGeometry(.1, 12, 8); mir.scale(HQ ? .92 : 1, HQ ? .58 : .68, HQ ? .5 : .62); mir.translate(s * (sp.cw + .16), S.deck(mz) + .1, mz); add(mir, flat);
    }
    if (sp.bed) { D.push([box(sp.W * 1.55, .02, 1.55, 0, S.deck(-F + .9) + .03, -F + .93), K]); }
    // hood scoop, spoilers
    const hz = F - L * .17;
    if (b.hood === 'scoop') { const g2 = box(.5, .13, .62, 0, S.deck(hz - .2) + .06, hz - .25), p = g2.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < hz - .3 && p.getY(i) > S.deck(hz - .2)) p.setY(i, p.getY(i) - .08); g2.computeVertexNormals(); add(g2, flat); D.push([box(.42, .075, .02, 0, S.deck(hz - .2) + .07, hz + .062), K]); }
    const pb = (w, h, d, ...q) => HQ ? CarDetail.rbox(w, h, d, Math.min(w, h, d) * .3, ...q) : box(w, h, d, ...q), CF = '#16181a', roofY = z => { const t = z / L + .5, c = sp.cabin; for (let i = 1; i < c.length; i++) if (t <= c[i][0]) return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (t - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[c.length - 1][1]; };
    if (b.hood === 'blower') { const y = S.deck(hz - .25), z = hz - .25; D.push([pb(.34, .12, .5, 0, y + .04, z), '#2a2d30'], [pb(.26, .16, .4, 0, y + .16, z), '#b9bfc3'], [pb(.4, .11, .3, 0, y + .29, z - .02), '#c4122f']); for (let i = -1; i < 2; i++) D.push([box(.09, .075, .02, i * .12, y + .295, z + .135), '#050505']); for (let i = 0; i < 6; i++) D.push([box(.27, .012, .02, 0, y + .16, z - .17 + i * .068), '#7d8488']); }
    if (b.front === 'lip') D.push([pb(wf * 1.86, .03, .16, 0, S.bot + .045, F - .01), CF]);
    if (b.front === 'splitter' || b.front === 'canard') { D.push([pb(wf * 2.04, .022, .34, 0, S.bot + .035, F + .03), CF]); for (const s of [1, -1]) { D.push([pb(.02, .13, .3, s * wf * 1.01, S.bot + .09, F - .0), CF], [box(.012, .16, .012, s * wf * .5, S.bot + .12, F + .13, .5), '#c9ccce']); if (b.front === 'canard') for (const q of [0, .11]) D.push([pb(.17, .012, .26, s * (S.wid(F - .3) + .03), bot + .1 + q, F - .34, .28, 0, s * .14), CF]); } }
    if (b.diffuser !== 'stock' && b.diffuser) { const n = b.diffuser === 'race' ? 4 : 2, l = b.diffuser === 'race' ? .42 : .24; D.push([pb(wb * 1.4, .02, l, 0, S.bot + .06, -F + .02, .22), CF]); for (let i = -n; i <= n; i++) D.push([pb(.016, b.diffuser === 'race' ? .17 : .12, l, i * wb * .62 / n, S.bot + .09, -F + .02, .16), CF]); }
    if (b.roof === 'scoop' || b.roof === 'fin') { const z = ((sp.cabin[2][0] + sp.cabin[3][0]) / 2 - .5) * L, y = roofY(z); if (b.roof === 'scoop') { add(pb(.36, .1, .44, 0, y + .06, z), flat); D.push([box(.29, .06, .02, 0, y + .07, z + .222), '#050505']); } else { const g2 = box(.02, .22, .62, 0, y + .09, z - .5), p2 = g2.attributes.position; for (let i = 0; i < p2.count; i++) if (p2.getY(i) > y + .1 && p2.getZ(i) > z - .5) { p2.setZ(i, p2.getZ(i) - .42); p2.setY(i, p2.getY(i) - .03); } g2.computeVertexNormals(); add(g2, flat); } }
    const ty = S.deck(-F + .15);
    if (b.spoiler === 'lip') add(pb(wb * 1.7, .03, .13, 0, ty + .035, -F + .05, .25), flat);
    if (b.spoiler === 'tail') { add(pb(wb * 1.72, .03, .5, 0, ty + .01, -F - .1, .06), flat); D.push([pb(wb * 1.74, .012, .1, 0, ty + .012, -F - .33), CF]); }
    if (b.spoiler === 'swan' || b.spoiler === 'twin') {
      const y = ty + .46, ww = sp.W * 1.98, z = -F + .02; D.push([pb(ww, .032, .33, 0, y, z, .15), CF]); if (b.spoiler === 'twin') D.push([pb(ww, .026, .2, 0, y + .13, z - .13, .42), CF], [pb(ww * .92, .02, .2, 0, y - .22, z + .02, .1), CF]);
      for (const s of [1, -1]) { D.push([pb(.02, .34, .5, s * ww / 2, y + .02, z - .02), b.paint3 || CF]); if (b.spoiler === 'swan') D.push([pb(.024, y - ty + .1, .09, s * .38, (y + ty) / 2 + .04, z + .22, -.18), '#2a2d30'], [pb(.024, .07, .24, s * .38, y + .07, z + .1, .12), '#2a2d30']); else D.push([pb(.024, y - ty + .02, .2, s * .42, (y + ty) / 2, z + .05), '#2a2d30']); }
    }
    if (b.spoiler === 'duck') { const g2 = box(wb * 1.75, .05, .3, 0, ty + .07, -F + .1, .42); add(g2, flat); }
    if (b.spoiler === 'wing' || b.spoiler === 'big') {
      const big = b.spoiler === 'big', y = ty + (big ? .46 : .3), ww = big ? sp.W * 2.05 : sp.W * 1.75, wing = box(ww, .035, big ? .36 : .27, 0, y, -F + .06, .16);
      add(wing, big ? flat : M.dark.clone()); if (!big) body.children[body.children.length - 1].material = new T.MeshStandardMaterial({ color: '#17191b', roughness: .35 });
      if (big) { D.push([box(ww * .98, .025, .16, 0, y + .1, -F - .06, .4), C2]); }
      for (const s of [1, -1]) { D.push([box(.025, y - ty + .04, .14, s * .42, (y + ty) / 2 - .02, -F + .12, .12), C2]); D.push([box(.018, big ? .26 : .16, big ? .44 : .32, s * ww / 2, y + .02, -F + .05), C2]); }
    }
    add(merge(D), M.dark);

    // lamps
    const head = [], tail = [], round = (r, x, y, z) => { const c = new T.CylinderGeometry(r, r, .04, 20); c.rotateX(Math.PI / 2); c.translate(x, y, z); return [c]; };
    const fit = HQ && CarDetail.fit({ sp, b, S, L, F, wf, wb, hf, hb, bot, botF, add, flat, body });
    if (fit) { head.push(...fit.head); tail.push(...fit.tail); if (fit.amber.length) add(merge(fit.amber), new T.MeshStandardMaterial({ color: '#c96a08', emissive: '#ff8a10', emissiveIntensity: .5, roughness: .3 }), false); }
    else { const q = CarStyle.lights({ sp, S, F, wf, wb, hf, hb, hq: false }), E = []; head.push(...q.head.map(g => [g])); tail.push(...q.tail.map(g => [g])); E.push(...q.dark.map(g => [g, K]), ...q.chrome.map(g => [g, '#b9bfc3']), ...q.amber.map(g => [g, '#e07a10'])); if (q.painted.length) add(merge(q.painted.map(g => [g, '#fff'])), flat, false);
      CarStyle.sides({ sp, S, F, hq: false }, (k, g, c) => k === 'painted' ? add(g, flat, false) : E.push([g, c])); if (E.length) add(merge(E), M.dark, false); }
    if (!head.length) head.push([box(.01, .01, .01, 0, hf - .2, F - .1)]);
    const hm = new T.MeshStandardMaterial({ color: '#fff', emissive: b.hl || '#fff3d8', emissiveIntensity: .7, roughness: .2 }), tm = new T.MeshStandardMaterial({ color: '#7a0d0d', emissive: '#ff1a0d', emissiveIntensity: .35, roughness: .3 });
    add(merge(head), hm, false); add(merge(tail), tm, false);
    if (lite !== true) { // plate
      const pc = document.createElement('canvas'); pc.width = 256; pc.height = 64; const x = pc.getContext('2d'); const [pa, pi, pb2] = { white: ['#f6f4ea', '#112233', '#112233'], black: ['#0c0d0f', '#e9ecee', '#c9a227'], yellow: ['#f3c51d', '#14161a', '#14161a'], blue: ['#163a7a', '#f4f3ee', '#f3c51d'] }[b.pl] || ['#f6f4ea', '#112233', '#112233']; x.fillStyle = pa; x.fillRect(0, 0, 256, 64); x.fillStyle = pb2; x.fillRect(0, 0, 22, 64); x.fillStyle = pi; x.font = '700 50px "Barlow Condensed", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.fillText(b.plate, 138, 50);
      const pt = new T.CanvasTexture(pc); pt.colorSpace = T.SRGBColorSpace; const pg = new T.PlaneGeometry(.46, .115); pg.rotateY(Math.PI); pg.translate(0, bot + (hb - bot) * .42, -F - .021); add(pg, new T.MeshStandardMaterial({ map: pt, roughness: .5 }), false);
    }
    // wheels
    const hw = HQ && CarDetail.wheel(sp, b), [tg, rg, ww] = hw ? [hw.tyre, hw.rim, hw.w] : wheelGeo(sp, b), rm = new T.MeshStandardMaterial({ vertexColors: true, metalness: .75, roughness: .28 }), wheels = [];
    const cam = b.camber * Math.PI / 180;
    for (const [z, f] of [[S.zf, 1], [S.zr, 0]]) for (const s of [1, -1]) {
      const piv = new T.Group(), spin = new T.Group(), tilt = new T.Group(); piv.position.set(s * (S.wid(z) - ww / 2 - .012), sp.wr, z);
      const a = new T.Mesh(tg, M.tyre), c = new T.Mesh(rg, rm); a.castShadow = true; c.castShadow = false; spin.add(a, c); if (hw) { const K = CarDetail.mats(); a.material = CarDetail.tyreMat(); spin.add(new T.Mesh(hw.bolts, K.chrome), new T.Mesh(hw.disc, K.disc)); } if (s < 0) spin.rotation.y = Math.PI;
      const inner = new T.Group(); inner.add(spin); tilt.rotation.z = s * cam * (f ? 1 : .5); tilt.add(inner); piv.add(tilt); if (hw) { const cal = new T.Mesh(hw.cal, CarDetail.mats().gloss); if (s < 0) cal.rotation.y = Math.PI; if ((s > 0) === !!f) cal.rotation.x = 0; tilt.add(cal); } g.add(piv); wheels.push({ piv, inner, f, s, z });
    }
    body.position.y = -b.ride * .01;
    const under = []; if (b.glow) { const gm = new T.Mesh(new T.PlaneGeometry(3.6, L + 1.6), new T.MeshBasicMaterial({ map: glowTex(), color: b.glow, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .8 })); gm.rotation.x = -Math.PI / 2; gm.position.y = .06; gm.renderOrder = 2; g.add(gm); under.push(gm); }
    const sh = new T.Mesh(new T.PlaneGeometry(2.7, L + .7), new T.MeshBasicMaterial({ map: glowTex(), color: '#000', transparent: true, opacity: .62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 })); sh.rotation.x = -Math.PI / 2; sh.position.y = .045; sh.renderOrder = 1; g.add(sh); under.push(sh);
    if (HQ) CarDetail.shine(rm, 'plain');
    if (fit) for (const q of [fit.ex, fit.tl]) q[2] += bend(...q);
    return { g, body, under, wheels, swheel: fit && fit.wheel, fit, spec: sp, head: hm, tail: tm, L, wr: sp.wr, F, baseY: body.position.y,
      dispose() { g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); const keep = lite ? [] : Object.values(CarDetail.mats()).concat(CarDetail.tyreMat()); for (const m of [].concat(o.material)) if (m !== M.dark && m !== M.tyre && !keep.includes(m)) m.dispose(); } }); map.dispose(); } };
  }
  let gt; function glowTex() { if (gt) return gt; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.filter = 'none'; const im = x.createImageData(128, 128); for (let i = 0; i < 16384; i++) { const u = Math.abs((i % 128) / 63.5 - 1), v = Math.abs((i >> 7) / 63.5 - 1), f = q => { q = clamp((1 - q) / .42, 0, 1); return q * q * (3 - 2 * q); }; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = 255 * f(u) * f(v); } x.putImageData(im, 0, 0); gt = new T.CanvasTexture(c); return gt; }

  window.Cars = { CARS, PARTS, stockBuild, build, merge, box, glowTex };
}
