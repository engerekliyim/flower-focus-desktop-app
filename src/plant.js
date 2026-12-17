// Bitkinin kuralları: öndeki pencereyi sınıflandırma, büyüme, sağlık ve solma.
// Electron'a bağlı değil; yalnızca sayılarla çalışır.

const STAGES = [
  { sprite: '1_tohum', name: 'Tohum' },
  { sprite: '2_filiz', name: 'Filiz' },
  { sprite: '3_fide', name: 'Fide' },
  { sprite: '4_tomurcuk', name: 'Tomurcuk' },
  { sprite: '5_cicek', name: 'Çiçek' },
];

// Bitki türleri. Pembe çiçeğin sprite'ları assets/sprites/ kökünde, diğerleri kendi klasöründe.
const SPECIES = {
  cicek: { name: 'Pembe çiçek', dir: '' },
  kaktus: { name: 'Kaktüs', dir: 'kaktus/' },
  aycicegi: { name: 'Ayçiçeği', dir: 'aycicegi/' },
  niwaki: { name: 'Niwaki', dir: 'niwaki/' },
};

const WILT_BELOW = 40; // bunun altına inince solar
const RECOVER_ABOVE = 60; // bunun üstüne çıkınca canlanır
const WORK_HEAL = 1; // çalışılan her dakika +1 sağlık
const DISTRACT_HURT = 2; // dikkat dağıtıcıda geçen her dakika −2 sağlık
const WATER_BONUS = 10;
const WATER_COOLDOWN_MS = 30 * 60 * 1000;

const lower = (s) => String(s || '').toLowerCase().trim();
const noExe = (s) => lower(s).replace(/\.exe$/, '');

// fg: { title, exe }. Dönüş: 'dikkat' | 'calisma' | 'notr'
function classify(fg, ayarlar) {
  if (!fg) return 'notr';
  const title = lower(fg.title);
  const exe = lower(fg.exe);
  // Dikkat dağıtıcı önce bakılır: tarayıcıda YouTube açıksa tarayıcı çalışma listesinde olsa bile sayılmaz.
  for (const k of ayarlar.dikkatDagiticilar) {
    const kw = lower(k);
    if (kw && (title.includes(kw) || exe.includes(kw))) return 'dikkat';
  }
  const app = noExe(exe);
  for (const a of ayarlar.calismaUygulamalari) {
    const name = noExe(a);
    // tam ad ya da sürüm eki: "adobe photoshop" → "adobe photoshop 2025"
    if (name && (name === app || app.startsWith(name + ' '))) return 'calisma';
  }
  for (const k of ayarlar.calismaBasliklari) {
    const kw = lower(k);
    if (kw && title.includes(kw)) return 'calisma';
  }
  return 'notr';
}

function stageFor(minutes, thresholds) {
  let s = 0;
  for (let i = 0; i < thresholds.length; i++) if (minutes >= thresholds[i]) s = i;
  return s;
}

// Sağlığa göre solgunluğu iki eşikle günceller; değiştiyse true.
function updateWilt(durum) {
  const before = durum.solgun;
  if (durum.saglik < WILT_BELOW) durum.solgun = true;
  else if (durum.saglik > RECOVER_ABOVE) durum.solgun = false;
  if (durum.solgun && !before) durum.solmaSayisi = (durum.solmaSayisi || 0) + 1; // hikâye için
  return durum.solgun !== before;
}

const clampHealth = (h) => Math.max(0, Math.min(100, h));

// mode sürede geçen `minutes` (oyun dakikası) kadar ilerletir. Olay listesi döner.
function advance(durum, mode, minutes, ayarlar) {
  const events = [];
  if (!(minutes > 0)) return events;
  const stageBefore = stageFor(durum.odakDakika, ayarlar.asamaDakikalari);
  if (mode === 'calisma') {
    durum.odakDakika += minutes;
    durum.saglik = clampHealth(durum.saglik + WORK_HEAL * minutes);
  } else if (mode === 'dikkat') {
    durum.saglik = clampHealth(durum.saglik - DISTRACT_HURT * minutes);
    durum.dikkatDakika = (durum.dikkatDakika || 0) + minutes;
  }
  const stageAfter = stageFor(durum.odakDakika, ayarlar.asamaDakikalari);
  if (stageAfter > stageBefore) events.push('asama');
  if (updateWilt(durum)) events.push(durum.solgun ? 'soldu' : 'canlandi');
  return events;
}

function canWater(durum, now, devMode) {
  return devMode || now - (durum.sonSulama || 0) >= WATER_COOLDOWN_MS;
}

function water(durum, now) {
  durum.saglik = clampHealth(durum.saglik + WATER_BONUS);
  durum.sonSulama = now;
  durum.sulamaSayisi = (durum.sulamaSayisi || 0) + 1;
  updateWilt(durum);
}

module.exports = {
  STAGES,
  SPECIES,
  WILT_BELOW,
  RECOVER_ABOVE,
  WATER_COOLDOWN_MS,
  classify,
  stageFor,
  advance,
  updateWilt,
  canWater,
  water,
  clampHealth,
};
