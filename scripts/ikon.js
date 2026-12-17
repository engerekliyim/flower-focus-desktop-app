// Uygulama ikonunu üretir: build/icon.png (1024x1024). electron-builder bundan Windows .ico ve macOS .icns yapar.
// Çalıştırma: npm run ikon
// 64x64'lük bir pixel kare çizer (koyu çizgi, neon yeşil kenar, mor zemin), ortasına çiçek sprite'ını koyar
// ve en yakın komşu ile 16 kat büyütür.
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const G = 64;
const SCALE = 16;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];

app.whenReady().then(() => {
  const px = new Uint8Array(G * G * 4); // RGBA
  const set = (x, y, c) => {
    if (x < 0 || y < 0 || x >= G || y >= G) return;
    px.set(c, (y * G + x) * 4);
  };

  // Basamaklı köşeli kare: dış çizgi, yeşil kenar (üstü açık, altı koyu), dama desenli mor zemin.
  const inside = (x, y, m) => {
    const a = 3 + m;
    const b = G - 4 - m;
    if (x < a || y < a || x > b || y > b) return false;
    const dx = Math.min(x - a, b - x);
    const dy = Math.min(y - a, b - y);
    return !(dx + dy < 3 && dx < 2 && dy < 2) && !(dx === 0 && dy < 3) && !(dy === 0 && dx < 3);
  };
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      if (!inside(x, y, 0)) continue;
      let c = hex('#1b1024');
      if (inside(x, y, 2)) c = y < G / 2 ? hex('#8dff8a') : hex('#1f9e3a');
      if (inside(x, y, 2) && inside(x, y, 3)) c = hex('#39d353');
      if (inside(x, y, 5)) c = hex('#1b1024');
      if (inside(x, y, 6)) c = (Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? hex('#2b1645') : hex('#301a4d');
      set(x, y, c);
    }

  // Sprite: çiçek, karenin ortasına (saksı dibi biraz yukarıda).
  const img = nativeImage.createFromPath(path.join(ROOT, 'assets', 'sprites', '5_cicek.png'));
  const { width: w, height: h } = img.getSize();
  const src = img.toBitmap(); // BGRA
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (src[(y * w + x) * 4 + 3]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const ox = Math.round((G - (x1 - x0 + 1)) / 2) - x0;
  const oy = Math.round((G - (y1 - y0 + 1)) / 2) - y0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y * w + x) * 4;
      if (!src[i + 3]) continue;
      set(x + ox, y + oy, [src[i + 2], src[i + 1], src[i], 255]);
    }

  // 16 kat büyüt, BGRA'ya çevir
  const S = G * SCALE;
  const out = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = (Math.floor(y / SCALE) * G + Math.floor(x / SCALE)) * 4;
      const o = (y * S + x) * 4;
      out[o] = px[i + 2];
      out[o + 1] = px[i + 1];
      out[o + 2] = px[i];
      out[o + 3] = px[i + 3];
    }
  const file = path.join(ROOT, 'build', 'icon.png');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, nativeImage.createFromBitmap(out, { width: S, height: S }).toPNG());
  console.log('Yazıldı:', file);
  app.quit();
});
