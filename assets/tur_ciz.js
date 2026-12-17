// Ek bitki türlerinin sprite'larını üretir: kaktüs, ayçiçeği, niwaki.
// Çalıştırma: node assets/tur_ciz.js  (ek paket gerekmez)
// Saksı, toprak ve dış çizgi sprite_ciz.py ile birebir aynıdır; her tür 5 aşama + 5 solgun hâl üretir.
// Çıktı: assets/sprites/<tür>/1_tohum.png ... 5_cicek_solgun.png ve assets/onizleme_turler.png
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const S = 48;
const OUT = path.join(__dirname, 'sprites');
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const T = Math.trunc;

// ---- tuval ve PNG ----------------------------------------------------------------
class Canvas {
  constructor(w = S, h = S) {
    this.w = w;
    this.h = h;
    this.a = new Uint8Array(w * h * 4);
  }
  px(x, y, c) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.a.set(c, (y * this.w + x) * 4);
  }
  filled(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.a[(y * this.w + x) * 4 + 3] > 0;
  }
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(cv) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((cv.w * 4 + 1) * cv.h);
  for (let y = 0; y < cv.h; y++) Buffer.from(cv.a.buffer, y * cv.w * 4, cv.w * 4).copy(raw, y * (cv.w * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- saksı (sprite_ciz.py ile aynı) ------------------------------------------------
const PAL = {
  outline: hex('#1b1024'),
  pot: hex('#5b2a91'), pot_d: hex('#3f1a6b'), pot_l: hex('#7f45bf'), pot_ll: hex('#a070dc'),
  rim: hex('#39d353'), rim_d: hex('#1f9e3a'), rim_l: hex('#8dff8a'),
  soil: hex('#3a2418'), soil_l: hex('#5a3a26'),
  soil_dry: hex('#6e5038'), soil_dry_l: hex('#8c6a4c'),
};

function drawPot(cv, dry) {
  const [soil, soilL] = dry ? [PAL.soil_dry, PAL.soil_dry_l] : [PAL.soil, PAL.soil_l];
  for (let x = 15; x < 33; x++) cv.px(x, 31, soil);
  for (let x = 17; x < 31; x++) cv.px(x, 30, soil);
  for (const x of [18, 19, 25, 26]) cv.px(x, 30, soilL);
  if (dry) for (const [x, y] of [[20, 31], [21, 30], [28, 31]]) cv.px(x, y, PAL.soil);
  for (let y = 32; y < 35; y++)
    for (let x = 13; x < 35; x++) {
      let c = PAL.rim;
      if (y === 32) c = x >= 15 && x <= 20 ? PAL.rim_l : PAL.rim;
      if (y === 34) c = PAL.rim_d;
      if (x >= 32 && y > 32) c = PAL.rim_d;
      cv.px(x, y, c);
    }
  for (let y = 35; y < 46; y++) {
    const inset = T((y - 35) / 5);
    const x0 = 15 + inset;
    const x1 = 32 - inset;
    for (let x = x0; x <= x1; x++) {
      let c = PAL.pot;
      if (x <= x0 + 1) c = PAL.pot_l;
      if (x === x0 + 1 && y >= 36 && y <= 40) c = PAL.pot_ll;
      if (x >= x1 - 2) c = PAL.pot_d;
      if (y === 45) c = PAL.pot_d;
      if (y === 35) c = x > x0 + 1 ? PAL.pot_d : PAL.pot;
      cv.px(x, y, c);
    }
  }
}

function outline(cv) {
  const filled = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) filled.push(cv.filled(x, y));
  const isF = (x, y) => x >= 0 && y >= 0 && x < S && y < S && filled[y * S + x];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      if (isF(x, y)) continue;
      if (isF(x + 1, y) || isF(x - 1, y) || isF(x, y + 1) || isF(x, y - 1)) cv.px(x, y, PAL.outline);
    }
}

// Tohum: toprağın üstünde, türüne göre renkli; sağlıklıysa küçük bir filiz ucu.
function drawSeed(cv, sc, sd, sprout) {
  for (const [x, y, c] of [[22, 29, sc], [23, 28, sc], [24, 28, sc], [25, 29, sd], [23, 29, sc], [24, 29, sd]]) cv.px(x, y, c);
  if (sprout) for (const [x, y, c] of sprout) cv.px(x, y, c);
}

// ---- sprite_ciz.py'deki sap ve yaprak yardımcıları ------------------------------------
function stemPoints(length, wilt, tipDroop = 0, base = [23.5, 30.0]) {
  const pts = [];
  let [x, y] = base;
  const maxang = ((115 * Math.PI) / 180) * wilt;
  const steps = T(length * 4);
  for (let i = 0; i <= steps; i++) {
    const t = i / Math.max(steps, 1);
    const ang = maxang * t ** 1.8 + ((tipDroop * Math.PI) / 180) * Math.max(0, (t - 0.65) / 0.35) ** 1.5;
    pts.push([x, y, ang, t]);
    x += Math.sin(ang) * 0.25;
    y -= Math.cos(ang) * 0.25;
  }
  return pts;
}
function drawStem(cv, pts, P, thick) {
  for (const [x, y, , t] of pts) {
    if (thick >= 2 && t < 0.75) {
      cv.px(Math.floor(x - 0.5), y, P.stem);
      cv.px(Math.floor(x + 0.5), y, P.stem_d);
    } else cv.px(Math.floor(x), y, P.stem);
  }
}
const pointAt = (pts, t) => pts.reduce((b, p) => (Math.abs(p[3] - t) < Math.abs(b[3] - t) ? p : b));
function drawLeaf(cv, sx, sy, side, L, W, angDeg, P) {
  const th = (angDeg * Math.PI) / 180;
  const ux = side * Math.cos(th);
  const uy = Math.sin(th);
  const vx = -uy * side;
  const vy = ux * side;
  const cx = sx + (ux * L) / 2;
  const cy = sy + (uy * L) / 2;
  const a = L / 2;
  const b = W / 2;
  for (let y = T(cy - L); y <= T(cy + L); y++)
    for (let x = T(cx - L); x <= T(cx + L); x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const u = dx * ux + dy * uy;
      const v = dx * vx + dy * vy;
      const taper = 1 - Math.max(0, u / a) * 0.35;
      if ((u / a) ** 2 + (v / (b * taper)) ** 2 <= 1) {
        const rel = dy / Math.max(b, 1);
        cv.px(x, y, rel < -0.35 ? P.leaf_l : rel > 0.45 ? P.leaf_d : P.leaf);
      }
    }
}
function disk(cv, cx, cy, r, color) {
  for (let y = T(cy - r - 1); y < T(cy + r + 2); y++)
    for (let x = T(cx - r - 1); x < T(cx + r + 2); x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) cv.px(x, y, typeof color === 'function' ? color(x, y) : color);
    }
}
function petal(cv, cx, cy, a, dist, L, W, c, cEdge) {
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const pcx = cx + ux * dist;
  const pcy = cy + uy * dist;
  for (let y = T(pcy - L - 1); y < T(pcy + L + 2); y++)
    for (let x = T(pcx - L - 1); x < T(pcx + L + 2); x++) {
      const dx = x + 0.5 - pcx;
      const dy = y + 0.5 - pcy;
      const u = dx * ux + dy * uy;
      const v = -dx * uy + dy * ux;
      const r = (u / L) ** 2 + (v / W) ** 2;
      if (r <= 1) cv.px(x, y, r > 0.55 && u > 0 ? cEdge : c);
    }
}
function drawLeaves(cv, pts, leaves, wilt, P, wiltL = 0.85, wiltW = 0.85) {
  leaves.forEach(([t, L, W], i) => {
    const [x, y] = pointAt(pts, t);
    for (const side of [-1, 1]) {
      const a = wilt ? 38 + 8 * i : -28 - 8 * i;
      const yy = y - (side === 1 && !wilt ? 1 : 0);
      drawLeaf(cv, x, yy, side, wilt ? L * wiltL : L, W * (wilt ? wiltW : 1), a, P);
    }
  });
}

// Konuma bağlı, her çalıştırmada aynı "rastgele" sayı (dokular için).
const hash = (x, y, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 1000;
};

// ---- KAKTÜS ---------------------------------------------------------------------------
const KAKTUS = {
  healthy: {
    body: hex('#46b871'), light: hex('#8fe3a0'), dark: hex('#2a8a57'), rib: hex('#36a062'), spine: hex('#f4f0d0'),
    pet: hex('#ff6f91'), pet_l: hex('#ffb3c6'), pet_d: hex('#d6406a'), cen: hex('#ffd43b'),
    seed: hex('#6b4a2a'), seed_d: hex('#4a2f1a'),
  },
  wilt: {
    body: hex('#a8963f'), light: hex('#cdbd62'), dark: hex('#7d6a2b'), rib: hex('#958438'), spine: hex('#c9bfa0'),
    pet: hex('#b98a9e'), pet_l: hex('#d6b3c2'), pet_d: hex('#8a6072'), cen: hex('#c9a64a'),
    seed: hex('#7d6a4a'), seed_d: hex('#5a4a33'),
  },
};

// Yuvarlak tepeli gövde sütunu. bottom satırından yukarı `height` satır. lean: tepenin yana kayması.
function cactusColumn(cv, P, cx, bottom, height, hw, lean = 0, spines = true) {
  let topX = cx;
  for (let i = 0; i < height; i++) {
    const y = bottom - i;
    const t = i / Math.max(1, height - 1);
    const c = cx + lean * t * t;
    const fromTop = height - 1 - i;
    let w = hw;
    if (fromTop < hw) {
      const k = hw - fromTop - 0.5;
      w = Math.sqrt(Math.max(0.6, hw * hw - k * k));
    }
    const x0 = Math.round(c - w);
    const x1 = Math.round(c + w) - 1;
    for (let x = x0; x <= x1; x++) {
      let col = P.body;
      if (x === x0) col = P.light;
      else if (x === x1 || (x === x1 - 1 && x1 - x0 >= 5)) col = P.dark;
      else if (x1 - x0 >= 5 && x === Math.round(c) - 1) col = P.rib;
      cv.px(x, y, col);
    }
    if (spines && i % 3 === 1 && fromTop > 1 && x1 - x0 >= 3) {
      cv.px(x0, y, P.spine);
      cv.px(x1, y, P.spine);
    }
    topX = c;
  }
  return topX;
}

// Yan kol: gövdeden yatay çıkıp yukarı (solgunsa aşağı sarkarak) kıvrılır.
function cactusArm(cv, P, fromX, toX, y, up, wilt) {
  const dir = Math.sign(toX - fromX);
  for (let x = fromX; x !== toX + dir; x += dir) {
    cv.px(x, y, P.body);
    cv.px(x, y - 1, P.light);
    cv.px(x, y + 1, P.dark);
  }
  if (wilt) cactusColumn(cv, P, toX + 0.5, y + 3, 4, 1.8, dir * 1.5, false);
  else cactusColumn(cv, P, toX + 0.5, y + 1, up, 2, 0, true);
}

function kaktus(stage, wilt) {
  const cv = new Canvas();
  const P = wilt ? KAKTUS.wilt : KAKTUS.healthy;
  drawPot(cv, wilt);
  if (stage === 0) {
    drawSeed(cv, P.seed, P.seed_d, wilt ? null : [[23, 27, KAKTUS.healthy.body], [24, 27, KAKTUS.healthy.dark], [23, 26, KAKTUS.healthy.light], [24, 26, KAKTUS.healthy.body]]);
  } else {
    const lean = wilt ? 3 : 0;
    const shrink = wilt ? 0.5 : 0;
    const defs = [
      null,
      { h: 6, hw: 2.5 },
      { h: 12, hw: 3.5 },
      { h: 18, hw: 4, arms: [[-1, 22, 6]], top: 'bud' },
      { h: 19, hw: 4, arms: [[-1, 23, 7], [1, 20, 5]], top: 'flower' },
    ];
    const d = defs[stage];
    for (const [side, y, up] of d.arms || []) {
      const from = side < 0 ? 20 : 27;
      const to = side < 0 ? 15 : 32;
      cactusArm(cv, P, from, to, wilt ? y + 2 : y, up, wilt);
    }
    const h = wilt ? d.h - 1 : d.h;
    const topX = cactusColumn(cv, P, 24, 30, h, d.hw - shrink, lean);
    const ty = 30 - h;
    if (d.top === 'bud') {
      for (const [x, y, c] of [[-1, 0, P.pet], [0, 0, P.pet_l], [-1, -1, P.pet_l], [0, -1, P.pet], [-2, 0, P.pet_d], [1, 0, P.pet_d]]) cv.px(topX + x, ty + y, c);
    } else if (d.top === 'flower') {
      const cx = topX;
      const cy = ty - 0.5;
      for (let i = 0; i < 6; i++) {
        let a = (i * 2 * Math.PI) / 6 - Math.PI / 2;
        if (wilt) a = a * 0.4 + Math.PI / 2 * 0.6;
        petal(cv, cx, cy, a, wilt ? 2 : 2.6, wilt ? 1.9 : 2.4, 1.3, i % 2 ? P.pet : P.pet_l, P.pet_d);
      }
      disk(cv, cx, cy, 1.2, P.cen);
    }
  }
  outline(cv);
  return cv;
}

// ---- AYÇİÇEĞİ ------------------------------------------------------------------------
const AYCICEGI = {
  healthy: {
    stem: hex('#3f9e3a'), stem_d: hex('#2a7a2a'),
    leaf_l: hex('#86e07a'), leaf: hex('#46b84a'), leaf_d: hex('#2c8a35'),
    pet_l: hex('#ffe98a'), pet: hex('#ffd43b'), pet_d: hex('#e0a800'),
    disk: hex('#6b3e1f'), disk_l: hex('#8a5a2b'), disk_d: hex('#4a2a14'),
    bud: hex('#46b84a'), bud_l: hex('#86e07a'),
    seed: hex('#2e2430'), seed_d: hex('#e8e0d0'),
  },
  wilt: {
    stem: hex('#8a7a3a'), stem_d: hex('#6b5a2a'),
    leaf_l: hex('#cdbd62'), leaf: hex('#a8963f'), leaf_d: hex('#7d6a2b'),
    pet_l: hex('#d9bf6a'), pet: hex('#c9a64a'), pet_d: hex('#9c7e30'),
    disk: hex('#4a3a2a'), disk_l: hex('#5e4a35'), disk_d: hex('#33281d'),
    bud: hex('#a8963f'), bud_l: hex('#cdbd62'),
    seed: hex('#5a4a40'), seed_d: hex('#b0a590'),
  },
};

function sunflowerHead(cv, x, y, ang, P, wilt) {
  const dx = Math.sin(ang);
  const dy = -Math.cos(ang);
  const cx = x + dx * 4;
  const cy = y + dy * 4;
  const n = 12;
  for (let i = 0; i < n; i++) {
    let a = (i * 2 * Math.PI) / n;
    if (wilt) {
      a = a * 0.5 + Math.PI / 2 * 0.5 + 0.3;
      petal(cv, cx, cy, a, 3.6, 2.4, 1.2, i % 2 ? P.pet : P.pet_d, P.pet_d);
    } else petal(cv, cx, cy, a, 4.4, 2.8, 1.5, i % 2 ? P.pet : P.pet_l, P.pet_d);
  }
  disk(cv, cx, cy, wilt ? 2.8 : 3.4, (px, py) => ((px + py) % 2 ? P.disk : (px * 3 + py) % 5 === 0 ? P.disk_l : P.disk_d));
  if (!wilt) cv.px(cx - 1.5, cy - 1.5, P.disk_l);
}

function aycicegi(stage, wilt) {
  const cv = new Canvas();
  const P = wilt ? AYCICEGI.wilt : AYCICEGI.healthy;
  drawPot(cv, wilt);
  if (stage === 0) {
    drawSeed(cv, P.seed, P.seed_d, wilt ? null : [[24, 27, P.leaf], [24, 26, P.leaf], [25, 25, P.leaf_l], [23, 25, P.leaf_l], [22, 25, P.leaf]]);
  } else {
    const defs = [
      null,
      { len: 8, thick: 1, leaves: [[1.0, 7, 3.6]] },
      { len: 14, thick: 2, leaves: [[0.42, 9, 4.6], [0.82, 7, 3.8]] },
      { len: 17, thick: 2, leaves: [[0.3, 10, 4.8], [0.6, 9, 4.2], [0.86, 6, 3.2]], top: 'bud' },
      { len: 16, thick: 2, leaves: [[0.3, 10, 4.8], [0.6, 9, 4.2]], top: 'head' },
    ];
    const d = defs[stage];
    const w = wilt ? 1 : 0;
    const pts = stemPoints(d.len, 0.5 * w, wilt && d.top ? 80 : 0);
    drawLeaves(cv, pts, d.leaves, wilt, P, 0.6, 0.7);
    drawStem(cv, pts, P, d.thick);
    const [tx, ty, tang] = pts[pts.length - 1];
    if (d.top === 'bud') {
      const cx = tx + Math.sin(tang) * 2.6;
      const cy = ty - Math.cos(tang) * 2.6;
      disk(cv, cx, cy, 2.6, P.bud);
      cv.px(cx - 1, cy - 2, P.bud_l);
      for (const [x, y] of [[-1, -3], [1, -3], [-3, -1], [2, -1]]) cv.px(cx + x, cy + y, P.pet);
    } else if (d.top === 'head') {
      sunflowerHead(cv, tx, ty, tang, P, wilt);
    }
  }
  outline(cv);
  return cv;
}

// ---- NIWAKI --------------------------------------------------------------------------
const NIWAKI = {
  healthy: {
    bark: hex('#8a5a3a'), bark_l: hex('#b07a50'), bark_d: hex('#5e3a24'),
    leaf_l: hex('#7ad88a'), leaf: hex('#3aa65a'), leaf_d: hex('#22784a'),
    bloom: hex('#ffa3cf'), bloom_d: hex('#ff5fa8'),
    seed: hex('#9a6a3a'), seed_d: hex('#5e3a24'),
  },
  wilt: {
    bark: hex('#7a5e46'), bark_l: hex('#957a5e'), bark_d: hex('#54402e'),
    leaf_l: hex('#cdbd62'), leaf: hex('#a8963f'), leaf_d: hex('#7d6a2b'),
    bloom: hex('#d6b3c2'), bloom_d: hex('#b98a9e'),
    seed: hex('#7d6a4a'), seed_d: hex('#54402e'),
  },
};

// Kıvrımlı gövde: aşağıda kalın (3 px), yukarı doğru incelir.
function trunkPoints(len) {
  const pts = [];
  const steps = len * 3;
  const amp = Math.min(2.6, len / 5);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([23.5 + amp * Math.sin(t * Math.PI * 1.3), 30 - t * len, t]);
  }
  return pts;
}
function drawTrunk(cv, pts, P, base) {
  for (const [x, y, t] of pts) {
    const w = Math.max(1, Math.round(base - (base - 1) * t * 1.2));
    const x0 = Math.round(x - w / 2);
    for (let k = 0; k < w; k++) cv.px(x0 + k, y, w > 1 && k === 0 ? P.bark_l : w > 2 && k === w - 1 ? P.bark_d : P.bark);
  }
}
function branch(cv, P, x0, y0, x1, y1) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2);
  for (let i = 0; i <= n; i++) cv.px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, P.bark);
}
// Yaprak öbeği: düz tabanlı, üstü kabarık bir bulut.
function pad(cv, P, cx, cy, rx, ry, wilt, bloom) {
  const inside = (x, y) => {
    const a = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 && y + 0.5 <= cy + ry * 0.55;
    const b = ((x + 0.5 - (cx + rx * 0.25)) / (rx * 0.55)) ** 2 + ((y + 0.5 - (cy - ry * 0.55)) / (ry * 0.75)) ** 2 <= 1;
    const c = ((x + 0.5 - (cx - rx * 0.35)) / (rx * 0.45)) ** 2 + ((y + 0.5 - (cy - ry * 0.35)) / (ry * 0.7)) ** 2 <= 1;
    return a || b || c;
  };
  for (let y = T(cy - ry * 2); y <= T(cy + ry + 1); y++)
    for (let x = T(cx - rx - 1); x <= T(cx + rx + 1); x++) {
      if (!inside(x, y)) continue;
      if (wilt && hash(x, y) % 3 === 0) continue; // seyrelmiş, kurumuş
      const upEdge = !inside(x, y - 1);
      const downEdge = !inside(x, y + 1);
      let c = P.leaf;
      if (upEdge) c = P.leaf_l;
      else if (downEdge || y + 0.5 > cy + ry * 0.2) c = P.leaf_d;
      else if (hash(x, y, 1) % 6 === 0) c = P.leaf_l;
      if (bloom && !downEdge && hash(x, y, 2) % bloom === 0) c = hash(x, y, 3) % 2 ? P.bloom : P.bloom_d;
      cv.px(x, y + (wilt ? 1 : 0), c);
    }
}

function niwaki(stage, wilt) {
  const cv = new Canvas();
  const P = wilt ? NIWAKI.wilt : NIWAKI.healthy;
  drawPot(cv, wilt);
  if (stage === 0) {
    drawSeed(cv, P.seed, P.seed_d, wilt ? null : [[24, 27, NIWAKI.healthy.bark], [24, 26, NIWAKI.healthy.leaf], [25, 26, NIWAKI.healthy.leaf_l], [23, 26, NIWAKI.healthy.leaf]]);
  } else {
    const defs = [
      null,
      { len: 6, base: 1, pads: [[1, 0, 2.6, 1.6]] },
      { len: 10, base: 2, pads: [[1, 0, 4.6, 2.4], [0.5, -6, 3.2, 1.9]] },
      { len: 14, base: 3, pads: [[1, 0, 5.6, 2.8], [0.45, -7.5, 4.2, 2.2], [0.72, 7, 3.8, 2.1]], bloom: 11 },
      { len: 15, base: 3, pads: [[1, 0, 6.6, 3.2], [0.45, -8, 5, 2.6], [0.72, 7.5, 4.6, 2.5]], bloom: 4 },
    ];
    const d = defs[stage];
    const pts = trunkPoints(d.len);
    const at = (t) => pts.reduce((b, p) => (Math.abs(p[2] - t) < Math.abs(b[2] - t) ? p : b));
    // önce dallar, sonra gövde, en son yaprak öbekleri
    const placed = d.pads.map(([t, off, rx, ry]) => {
      const [x, y] = at(t);
      return { x, y, cx: x + off, cy: y - (t === 1 ? 1 : 1.5), rx, ry };
    });
    for (const p of placed) if (p.cx !== p.x) branch(cv, P, p.x, p.y, p.cx, p.cy + 1);
    drawTrunk(cv, pts, P, d.base);
    for (const p of placed) pad(cv, P, p.cx, p.cy, p.rx, p.ry, wilt, wilt ? 0 : d.bloom);
  }
  outline(cv);
  return cv;
}

// ---- üret ----------------------------------------------------------------------------
const NAMES = ['1_tohum', '2_filiz', '3_fide', '4_tomurcuk', '5_cicek'];
const TURLER = { kaktus, aycicegi, niwaki };

const rows = [];
for (const [tur, draw] of Object.entries(TURLER)) {
  const dir = path.join(OUT, tur);
  fs.mkdirSync(dir, { recursive: true });
  const row = [];
  for (let wilt = 0; wilt < 2; wilt++)
    NAMES.forEach((name, i) => {
      const cv = draw(i, !!wilt);
      fs.writeFileSync(path.join(dir, `${name}${wilt ? '_solgun' : ''}.png`), png(cv));
      row.push(cv);
    });
  rows.push(row);
}

// Önizleme: her tür iki satır (sağlıklı, solgun), 6x büyütülmüş, koyu zeminde.
const sc = 6;
const pad4 = 4;
const pw = (5 * (S + pad4) + pad4) * sc;
const ph = (rows.length * 2 * (S + pad4) + pad4) * sc;
const prev = new Canvas(pw, ph);
const bg = hex('#161222');
for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) prev.px(x, y, bg);
rows.forEach((row, r) =>
  row.forEach((cv, i) => {
    const gx = pad4 + (i % 5) * (S + pad4);
    const gy = pad4 + (r * 2 + Math.floor(i / 5)) * (S + pad4);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const o = (y * S + x) * 4;
        if (!cv.a[o + 3]) continue;
        const c = cv.a.subarray(o, o + 4);
        for (let yy = 0; yy < sc; yy++) for (let xx = 0; xx < sc; xx++) prev.px((gx + x) * sc + xx, (gy + y) * sc + yy, c);
      }
  })
);
fs.writeFileSync(path.join(__dirname, 'onizleme_turler.png'), png(prev));
console.log('Türler üretildi:', Object.keys(TURLER).join(', '));
