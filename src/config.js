// ayarlar.json (kullanıcının elle düzenlediği) ve durum.json (bitkinin kaldığı yer).
const fs = require('fs');
const path = require('path');

const DEFAULT_AYARLAR = {
  // Windows'ta öndeki uygulamanın dosya adı (".exe" yazmak isteğe bağlı), macOS'ta menü çubuğundaki adı.
  // Büyük/küçük harf fark etmez. "Adobe Photoshop", "Adobe Photoshop 2025" ile de eşleşir.
  calismaUygulamalari:
    process.platform === 'darwin'
      ? ['Code', 'Adobe Photoshop', 'Adobe Premiere Pro', 'Figma']
      : ['Code.exe', 'Photoshop.exe', 'Adobe Premiere Pro.exe', 'Figma.exe'],
  // Pencere başlığında geçerse çalışma sayılır (tarayıcıda açılan araçlar için, ör. "Google Docs").
  calismaBasliklari: [],
  // Pencere başlığında ya da uygulama adında geçerse dikkat dağıtıcı sayılır.
  dikkatDagiticilar: ['instagram', 'youtube', 'tiktok', 'twitter', 'x.com'],
  // Her aşama için gereken toplam odak (dakika): tohum, filiz, fide, tomurcuk, çiçek.
  asamaDakikalari: [0, 30, 120, 360, 720],
  // Klavye ve fare bu kadar dakika kullanılmazsa sayaç durur.
  bostaSiniriDakika: 3,
  // Bir sprite pikselinin ekrandaki boyu (2–6).
  boyut: 3,
  // Geliştirici modu: her saniye kontrol eder ve süreyi gelistiriciHizi kadar hızlandırır
  // (60 = gerçek 1 dakika bitki için 1 saat).
  gelistiriciModu: false,
  gelistiriciHizi: 60,
  // Solma, canlanma, aşama atlama ve dikkat dağıtıcı anlarında kısa pixel sesler.
  ses: true,
};

const DEFAULT_DURUM = {
  odakDakika: 0,
  saglik: 100,
  solgun: false,
  konum: 0.9, // görev çubuğu boyunca yatay yer, 0 sol, 1 sağ
  sonSulama: 0,
  duraklatildi: false,
  tur: 'cicek', // cicek | kaktus | aycicegi | niwaki
  dogum: 0, // bu saksının başladığı an (ms)
  asamaZamanlari: [], // her aşamaya ilk ulaşılan an (ms), sıra aşama sırası
  dikkatDakika: 0, // dikkat dağıtıcıda geçen toplam süre
  solmaSayisi: 0,
  sulamaSayisi: 0,
  bahce: [], // tamamlanan bitkiler: { tur, dogum, bitis, odak }
};

const TURLER = ['cicek', 'kaktus', 'aycicegi', 'niwaki'];

const isStrList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// Geçersiz alanları varsayılanla değiştirir; hangi alanların düzeltildiğini döner.
function normalizeAyarlar(raw) {
  const out = { ...DEFAULT_AYARLAR };
  const fixed = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ayarlar: out, fixed: ['tamamı'] };
  for (const key of ['calismaUygulamalari', 'calismaBasliklari', 'dikkatDagiticilar']) {
    if (key in raw) isStrList(raw[key]) ? (out[key] = raw[key]) : fixed.push(key);
  }
  if ('asamaDakikalari' in raw) {
    const a = raw.asamaDakikalari;
    const ok = Array.isArray(a) && a.length === 5 && a.every(isNum) && a[0] === 0 && a.every((v, i) => i === 0 || v > a[i - 1]);
    ok ? (out.asamaDakikalari = a) : fixed.push('asamaDakikalari');
  }
  if ('bostaSiniriDakika' in raw) {
    isNum(raw.bostaSiniriDakika) && raw.bostaSiniriDakika > 0 ? (out.bostaSiniriDakika = raw.bostaSiniriDakika) : fixed.push('bostaSiniriDakika');
  }
  if ('boyut' in raw) {
    Number.isInteger(raw.boyut) && raw.boyut >= 2 && raw.boyut <= 6 ? (out.boyut = raw.boyut) : fixed.push('boyut');
  }
  if ('gelistiriciModu' in raw) {
    typeof raw.gelistiriciModu === 'boolean' ? (out.gelistiriciModu = raw.gelistiriciModu) : fixed.push('gelistiriciModu');
  }
  if ('gelistiriciHizi' in raw) {
    isNum(raw.gelistiriciHizi) && raw.gelistiriciHizi >= 1 && raw.gelistiriciHizi <= 3600
      ? (out.gelistiriciHizi = raw.gelistiriciHizi)
      : fixed.push('gelistiriciHizi');
  }
  if ('ses' in raw) {
    typeof raw.ses === 'boolean' ? (out.ses = raw.ses) : fixed.push('ses');
  }
  return { ayarlar: out, fixed };
}

function normalizeDurum(raw) {
  const d = { ...DEFAULT_DURUM, asamaZamanlari: [], bahce: [] }; // diziler paylaşılmasın
  if (!raw || typeof raw !== 'object') return d;
  if (isNum(raw.odakDakika) && raw.odakDakika >= 0) d.odakDakika = raw.odakDakika;
  if (isNum(raw.saglik)) d.saglik = Math.max(0, Math.min(100, raw.saglik));
  if (typeof raw.solgun === 'boolean') d.solgun = raw.solgun;
  if (isNum(raw.konum)) d.konum = Math.max(0, Math.min(1, raw.konum));
  if (isNum(raw.sonSulama)) d.sonSulama = raw.sonSulama;
  if (typeof raw.duraklatildi === 'boolean') d.duraklatildi = raw.duraklatildi;
  const tur = raw.tur === 'bonsai' ? 'niwaki' : raw.tur; // eski adı
  if (TURLER.includes(tur)) d.tur = tur;
  if (isNum(raw.dogum) && raw.dogum > 0) d.dogum = raw.dogum;
  if (Array.isArray(raw.asamaZamanlari)) d.asamaZamanlari = raw.asamaZamanlari.slice(0, 5).map((v) => (isNum(v) ? v : 0));
  for (const k of ['dikkatDakika', 'solmaSayisi', 'sulamaSayisi']) if (isNum(raw[k]) && raw[k] >= 0) d[k] = raw[k];
  if (Array.isArray(raw.bahce)) {
    d.bahce = raw.bahce
      .map((b) => (b && b.tur === 'bonsai' ? { ...b, tur: 'niwaki' } : b))
      .filter((b) => b && TURLER.includes(b.tur) && isNum(b.bitis))
      .map((b) => ({ tur: b.tur, dogum: isNum(b.dogum) ? b.dogum : b.bitis, bitis: b.bitis, odak: isNum(b.odak) ? b.odak : 0 }));
  }
  return d;
}

// Not Defteri UTF-8 BOM ekleyebiliyor; JSON.parse onu kabul etmez.
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
}

// Önce geçici dosyaya yazıp sonra adını değiştirir: yazarken kapanırsa dosya bozulmaz.
function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = JSON.stringify(data, null, 2) + '\n';
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
  return text;
}

module.exports = { TURLER, DEFAULT_AYARLAR, DEFAULT_DURUM, normalizeAyarlar, normalizeDurum, readJson, writeJsonAtomic };
