// Ana süreç: görev çubuğunun (macOS'ta Dock'un) hemen üstünde duran, şeffaf, hep üstte
// küçük bir bitki penceresi açar. Arka planda öndeki pencereye bakıp odak dakikalarını sayar.
const { app, BrowserWindow, Tray, Notification, screen, ipcMain, nativeImage, powerMonitor, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const plant = require('./plant');
const config = require('./config');
const { ForegroundReader } = require('./foreground');

const isMac = process.platform === 'darwin';
const SPRITES = path.join(__dirname, '..', 'assets', 'sprites');
const TEST_DIR = process.argv.includes('--test') ? path.join(__dirname, '..', 'test-out') : process.env.BITKI_TEST;
const DEV_FLAG = process.argv.includes('--gelistirici');

// Ayar klasörü: %APPDATA%\masaustu-bitki (macOS: ~/Library/Application Support/masaustu-bitki).
// Test kendi klasörünü kullanır, gerçek bitkiye dokunmaz.
if (TEST_DIR) {
  fs.rmSync(path.join(TEST_DIR, 'userData'), { recursive: true, force: true });
  app.setPath('userData', path.join(path.resolve(TEST_DIR), 'userData'));
} else {
  app.setPath('userData', path.join(app.getPath('appData'), 'masaustu-bitki'));
}

// ---- Ayarlar ve durum -------------------------------------------------------
let ayarlarFile;
let durumFile;
let ayarlar = { ...config.DEFAULT_AYARLAR };
let durum = config.normalizeDurum(null);
let lastAyarlarText = '';
let durumDirty = false;

const devMode = () => ayarlar.gelistiriciModu || DEV_FLAG;

function loadAll() {
  const dir = app.getPath('userData');
  ayarlarFile = path.join(dir, 'ayarlar.json');
  durumFile = path.join(dir, 'durum.json');
  reloadAyarlar(false);
  try {
    durum = config.normalizeDurum(config.readJson(durumFile));
  } catch (e) {
    if (e.code !== 'ENOENT') {
      // Bozuk durum dosyasını silmeden kenara al; bitki yeni baştan başlar.
      console.error('durum.json okunamadı:', e.message);
      try {
        fs.copyFileSync(durumFile, `${durumFile}.bozuk-${Date.now()}`);
      } catch {}
    }
    durum = config.normalizeDurum(null);
  }
  if (!durum.dogum) durum.dogum = Date.now();
  plant.updateWilt(durum);
  noteStages();
  saveDurum();
}

// Hikâye ekranı için her aşamaya ilk ulaşılan anı not eder.
function noteStages() {
  const s = plant.stageFor(durum.odakDakika, ayarlar.asamaDakikalari);
  const z = durum.asamaZamanlari;
  let changed = false;
  for (let i = 0; i <= s; i++)
    if (!z[i]) {
      z[i] = Date.now();
      changed = true;
    }
  return changed;
}

// Dosya yoksa varsayılanlarla oluşturur. Bozuksa eski ayarlarla devam eder ve haber verir.
function reloadAyarlar(notifyUser = true) {
  let text;
  try {
    text = fs.readFileSync(ayarlarFile, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') {
      lastAyarlarText = config.writeJsonAtomic(ayarlarFile, ayarlar);
      return;
    }
    throw e;
  }
  if (text === lastAyarlarText) return; // kendi yazdığımız
  let raw;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch (e) {
    console.error('ayarlar.json okunamadı:', e.message);
    if (notifyUser) notify('ayarlar.json okunamadı', 'Dosyada yazım hatası var, eski ayarlarla devam ediliyor.');
    return;
  }
  lastAyarlarText = text;
  const before = ayarlar;
  const { ayarlar: next, fixed } = config.normalizeAyarlar(raw);
  ayarlar = next;
  if (fixed.length && notifyUser) notify('Bazı ayarlar geçersiz', `Varsayılan kullanıldı: ${fixed.join(', ')}`);
  if (before.boyut !== ayarlar.boyut) relayout();
  if (before.gelistiriciModu !== ayarlar.gelistiriciModu) restartTicks();
  // Aşama eşikleri değiştiyse aşama da değişebilir; animasyon yok.
  pushState();
}

function updateAyarlar(patch) {
  const before = ayarlar;
  ayarlar = { ...ayarlar, ...patch };
  // Kullanıcının dosyasındaki diğer alanları koru; yalnızca değişeni yaz.
  let raw = {};
  try {
    raw = config.readJson(ayarlarFile);
  } catch {}
  lastAyarlarText = config.writeJsonAtomic(ayarlarFile, { ...raw, ...patch });
  if (before.boyut !== ayarlar.boyut) relayout();
  if (before.gelistiriciModu !== ayarlar.gelistiriciModu) restartTicks();
  pushState();
}

function saveDurum() {
  try {
    config.writeJsonAtomic(durumFile, durum);
    durumDirty = false;
  } catch (e) {
    console.error('durum.json kaydedilemedi:', e);
  }
}

// ---- Odak takibi --------------------------------------------------------------
const fgReader = new ForegroundReader();
let mode = 'notr'; // 'calisma' | 'dikkat' | 'notr' | 'bosta' | 'durdu'
let fgApp = ''; // menüde göstermek için öndeki uygulamanın adı
let lastTickAt = 0;
let tickTimer = null;
let ticking = false;

// Testte değiştirilebilsin diye ayrı fonksiyonlar.
const sources = {
  foreground: () => fgReader.query(),
  idleSeconds: () => (powerMonitor.getSystemIdleState(1) === 'locked' ? Infinity : powerMonitor.getSystemIdleTime()),
};

const tickMs = () => (devMode() ? 1000 : 5000);

let lastOtherFg = null; // bizim dışımızdaki son öndeki pencere
// macOS: diğer uygulamaların pencere başlıkları okunabiliyor mu (Ekran Kaydı izni). null: bilinmiyor / Windows.
let titleAccess = null;
let titleWarned = false;
const SCREEN_CAPTURE_PREFS = 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';
function isOwnProcess(fg) {
  if (!fg.pid) return false;
  if (fg.pid === process.pid) return true;
  try {
    return app.getAppMetrics().some((m) => m.pid === fg.pid);
  } catch {
    return false;
  }
}

function currentMode(fg) {
  if (durum.duraklatildi) return 'durdu';
  if (sources.idleSeconds() >= ayarlar.bostaSiniriDakika * 60) return 'bosta';
  return plant.classify(fg, ayarlar);
}

// Gerçek `seconds` saniyeyi `m` modunda geçmiş say. Geliştirici modunda süre hızlanır.
function applyTick(m, seconds) {
  const prevMode = mode;
  mode = m;
  const minutes = (seconds / 60) * (devMode() ? ayarlar.gelistiriciHizi : 1);
  const events = plant.advance(durum, m, minutes, ayarlar);
  if (events.includes('asama')) noteStages();
  if (minutes > 0 && (m === 'calisma' || m === 'dikkat')) durumDirty = true;
  if (events.length) saveDurum();
  if (events.length || prevMode !== m || m === 'calisma' || m === 'dikkat') pushState();
  return events;
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const now = Date.now();
    // Bilgisayar uykudan döndüyse aradaki süre sayılmaz.
    const seconds = lastTickAt ? Math.min(now - lastTickAt, tickMs() * 2) / 1000 : 0;
    lastTickAt = now;
    let fg = await sources.foreground();
    // Menü paneli öne gelince öndeki pencere bitkinin kendisi olur. Bunu yok say ve
    // panel açılmadan önceki uygulamayla devam et (yoksa Photoshop "Electron" olur).
    if (fg && isOwnProcess(fg)) fg = lastOtherFg;
    else lastOtherFg = fg;
    fgApp = fg ? fg.exe.replace(/\.exe$/i, '') : '';
    if (isMac && fg && typeof fg.titles === 'boolean') noteTitleAccess(fg.titles);
    applyTick(currentMode(fg), seconds);
  } catch (e) {
    console.error('Kontrol hatası:', e);
  } finally {
    ticking = false;
  }
}

// İzin yoksa bitki yalnızca uygulama adıyla çalışır; bir kez haber ver, menüde düğme göster.
function noteTitleAccess(ok) {
  if (titleAccess === ok) return;
  titleAccess = ok;
  if (!ok && !titleWarned && !TEST_DIR) {
    titleWarned = true;
    notify('Pencere başlıkları okunamıyor', 'Tarayıcıdaki Instagram, YouTube gibi siteleri tanımak için Ekran Kaydı izni ver (Menü > Ayarlar).');
  }
  sendPanelState();
}

function restartTicks() {
  clearInterval(tickTimer);
  if (TEST_DIR) return; // test adımları elle ilerletir
  lastTickAt = Date.now();
  tickTimer = setInterval(tick, tickMs());
}

// ---- Bitki penceresi -----------------------------------------------------------
let win = null;
let hit = false;
let drag = null; // { grip, timer } sürüklenirken
let fall = null; // bırakıldıktan sonra düşerken
const CLICK_SLOP = 5; // px: bundan az oynayan basış tıklama sayılır
const GRAVITY = 3200; // px / sn²
const BOUNCE = 0.3;

const SPRITE = 48;
function windowSize() {
  return { width: Math.ceil(SPRITE * ayarlar.boyut * 1.6), height: Math.ceil(SPRITE * ayarlar.boyut * 1.5) };
}

function workArea() {
  return screen.getPrimaryDisplay().workArea;
}

// Saksının dibi çalışma alanının alt kenarına, yani görev çubuğunun üstüne basar.
function groundY(height) {
  const wa = workArea();
  return wa.y + wa.height - height;
}

function restBounds() {
  const wa = workArea();
  const { width, height } = windowSize();
  const x = Math.round(wa.x + durum.konum * Math.max(0, wa.width - width));
  return { x, y: groundY(height), width, height };
}

function createWindow() {
  win = new BrowserWindow({
    ...restBounds(),
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false, // yazı yazarken odağı çalmasın; yine de tutulup sürüklenebilir
    acceptFirstMouse: true,
    show: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required', // solma sesi tıklama beklemeden çalsın
    },
  });
  win.setAlwaysOnTop(true, isMac ? 'floating' : 'screen-saver');
  if (isMac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Bitkinin dışındaki şeffaf alan tıklamaları alttaki pencerelere geçirir.
  win.setIgnoreMouseEvents(true);
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.showInactive());
}

function relayout() {
  if (!win || drag) return;
  stopFall();
  win.setBounds(restBounds());
  pushState();
  if (panelOpen()) positionPanel();
}

function setHit(on) {
  hit = on;
  if (!drag) win.setIgnoreMouseEvents(!on);
}

// Fare pencereyi göremediği için (tıklamaları geçiriyor) imlecin yerini buradan bildiriyoruz.
let cursorInside = false;
function trackCursor() {
  if (!win || !win.isVisible()) return;
  const p = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const inside = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
  if (inside) win.webContents.send('cursor', { x: p.x - b.x, y: p.y - b.y });
  else if (cursorInside) {
    win.webContents.send('cursor', null);
    if (hit && !drag) setHit(false);
  }
  cursorInside = inside;
}

function clampToWork(b) {
  const wa = workArea();
  return {
    ...b,
    x: Math.max(wa.x, Math.min(b.x, wa.x + wa.width - b.width)),
    y: Math.max(wa.y, Math.min(b.y, groundY(b.height))),
  };
}

function dragStart() {
  if (drag) return;
  stopFall();
  const p = screen.getCursorScreenPoint();
  const b = win.getBounds();
  win.setIgnoreMouseEvents(false);
  // Fare birkaç pikselden fazla oynamadan bırakılırsa bu bir tıklamadır: menüyü açar.
  drag = {
    start: p,
    grip: { x: p.x - b.x, y: p.y - b.y },
    moved: false,
    timer: setInterval(() => {
      const c = screen.getCursorScreenPoint();
      if (!drag.moved) {
        if (Math.hypot(c.x - drag.start.x, c.y - drag.start.y) < CLICK_SLOP) return;
        drag.moved = true;
        hidePanel();
        win.webContents.send('held', true);
      }
      const { width, height } = windowSize();
      win.setBounds(clampToWork({ x: c.x - drag.grip.x, y: c.y - drag.grip.y, width, height }));
    }, 16),
  };
}

// Bırakıldığı yerden görev çubuğuna düşer, biraz zıplar ve orada kalır.
function dragEnd() {
  if (!drag) return;
  clearInterval(drag.timer);
  const { moved } = drag;
  drag = null;
  win.setIgnoreMouseEvents(!hit);
  if (!moved) return togglePanel();
  win.webContents.send('held', false);
  const { width, height } = windowSize();
  let { x, y } = win.getBounds();
  let vy = 0;
  let last = Date.now();
  fall = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(now - last, 50) / 1000;
    last = now;
    vy += GRAVITY * dt;
    y += vy * dt;
    const ground = groundY(height);
    if (y >= ground) {
      y = ground;
      vy = -vy * BOUNCE;
      if (Math.abs(vy) < 150) {
        stopFall();
        landed(x, width);
      }
    }
    win.setBounds({ x, y: Math.round(y), width, height });
  }, 16);
}

function stopFall() {
  clearInterval(fall);
  fall = null;
}

function landed(x, width) {
  const wa = workArea();
  durum.konum = wa.width > width ? (x - wa.x) / (wa.width - width) : 0;
  saveDurum();
  win.webContents.send('effect', 'landed');
}

// ---- Renderer'a giden durum ------------------------------------------------------
function plantState() {
  const stage = plant.stageFor(durum.odakDakika, ayarlar.asamaDakikalari);
  return {
    stage,
    stageName: plant.STAGES[stage].name,
    wilted: durum.solgun,
    health: Math.round(durum.saglik),
    focusMinutes: Math.floor(durum.odakDakika),
    mode,
    scale: ayarlar.boyut,
    devMode: devMode(),
    paused: durum.duraklatildi,
    species: durum.tur,
    speciesName: plant.SPECIES[durum.tur].name,
    spriteDir: plant.SPECIES[durum.tur].dir,
    sound: ayarlar.ses,
  };
}

let lastTrayKey = '';
function pushState() {
  if (win) win.webContents.send('state', plantState());
  sendPanelState();
  updateTray();
}

function effect(name) {
  if (win) win.webContents.send('effect', name);
}

// ---- Eylemler ----------------------------------------------------------------------
function doWater() {
  if (!plant.canWater(durum, Date.now(), devMode())) return;
  const wasWilted = durum.solgun;
  plant.water(durum, Date.now());
  saveDurum();
  effect('water');
  pushState();
  if (wasWilted && !durum.solgun) console.log('sulayınca canlandı');
}

function setDurum(patch) {
  Object.assign(durum, patch);
  plant.updateWilt(durum);
  noteStages();
  saveDurum();
  pushState();
}

// Yeni saksı: tam çiçek açmış bitki bahçeye geçer, seçilen türün tohumu ekilir.
function newPot(tur) {
  if (!plant.SPECIES[tur]) return false;
  const t = ayarlar.asamaDakikalari;
  const finished = plant.stageFor(durum.odakDakika, t) >= t.length - 1;
  if (finished) durum.bahce.push({ tur: durum.tur, dogum: durum.dogum, bitis: Date.now(), odak: Math.round(durum.odakDakika) });
  const now = Date.now();
  Object.assign(durum, {
    tur,
    odakDakika: 0,
    saglik: 100,
    solgun: false,
    sonSulama: 0,
    dogum: now,
    asamaZamanlari: [now],
    dikkatDakika: 0,
    solmaSayisi: 0,
    sulamaSayisi: 0,
  });
  saveDurum();
  pushState();
  effect('newpot');
  return true;
}

// Çalışma ve dikkat dağıtıcı listelerini menüden düzenleme. Dosyadaki diğer alanlar korunur.
const sameName = (a, b) => a.toLowerCase().replace(/\.exe$/, '') === b.toLowerCase().replace(/\.exe$/, '');
function addWorkApp() {
  const exe = lastOtherFg && lastOtherFg.exe;
  if (!exe || ayarlar.calismaUygulamalari.some((a) => sameName(a, exe))) return false;
  updateAyarlar({ calismaUygulamalari: [...ayarlar.calismaUygulamalari, exe] });
  return true;
}
function removeWorkApp(name) {
  updateAyarlar({ calismaUygulamalari: ayarlar.calismaUygulamalari.filter((a) => a !== name) });
}
function addDistraction(word) {
  const w = String(word || '').trim().toLowerCase().slice(0, 40);
  if (!w || ayarlar.dikkatDagiticilar.some((k) => k.toLowerCase() === w)) return false;
  updateAyarlar({ dikkatDagiticilar: [...ayarlar.dikkatDagiticilar, w] });
  return true;
}
function removeDistraction(word) {
  updateAyarlar({ dikkatDagiticilar: ayarlar.dikkatDagiticilar.filter((k) => k !== word) });
}

// Geliştirici: solma anını hemen göstermek için sağlığı eşiğin altına indirir.
function devWilt() {
  setDurum({ saglik: Math.min(durum.saglik, plant.WILT_BELOW - 15) });
}
function devHeal() {
  setDurum({ saglik: 100 });
}
function devNextStage() {
  const t = ayarlar.asamaDakikalari;
  const s = plant.stageFor(durum.odakDakika, t);
  if (s < t.length - 1) setDurum({ odakDakika: t[s + 1] });
}
function devReset() {
  const now = Date.now();
  setDurum({ odakDakika: 0, saglik: 100, solgun: false, sonSulama: 0, dogum: now, asamaZamanlari: [now], dikkatDakika: 0, solmaSayisi: 0, sulamaSayisi: 0 });
}

// ---- Tepsi ve menü ---------------------------------------------------------------------
let tray = null;

// Sprite'tan bitkinin bulunduğu kareyi kırpar ve en yakın komşu ile küçültür (bulanıklaşmaz).
function pixelIcon(file, size) {
  const img = nativeImage.createFromPath(file);
  const { width: w, height: h } = img.getSize();
  const src = img.toBitmap(); // BGRA
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (src[(y * w + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return img;
  const side = Math.max(x1 - x0, y1 - y0) + 1;
  const ox = x0 - Math.floor((side - (x1 - x0 + 1)) / 2);
  const oy = y0 - (side - (y1 - y0 + 1)); // altta hizalı
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sx = ox + Math.floor((x * side) / size);
      const sy = oy + Math.floor((y * side) / size);
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      src.copy(out, (y * size + x) * 4, (sy * w + sx) * 4, (sy * w + sx) * 4 + 4);
    }
  return nativeImage.createFromBitmap(out, { width: size, height: size, scaleFactor: size / 16 });
}

function spriteFile(stage, wilted, tur = durum.tur) {
  return path.join(SPRITES, `${plant.SPECIES[tur].dir}${plant.STAGES[stage].sprite}${wilted ? '_solgun' : ''}.png`);
}

function formatMinutes(m) {
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  if (!h) return `${mm} dk`;
  return mm ? `${h} sa ${mm} dk` : `${h} sa`;
}

function tooltip() {
  const s = plantState();
  return `Masaüstü Bitki: ${s.stageName}, sağlık ${s.health}, odak ${formatMinutes(durum.odakDakika)}`;
}

function updateTray() {
  if (!tray) return;
  const s = plantState();
  const key = `${s.species}:${s.stage}:${s.wilted}`;
  if (key !== lastTrayKey) {
    lastTrayKey = key;
    tray.setImage(pixelIcon(spriteFile(s.stage, s.wilted), 32));
  }
  tray.setToolTip(tooltip());
}

// ---- Bitkinin üstündeki menü paneli ------------------------------------------------------
// Bitkiye tıklayınca (ya da tepsi simgesine) bitkinin tam üstünde açılır. Dışına tıklanınca kapanır.
const PANEL_WIDTH = 320;
let panel = null;
let panelSize = { width: PANEL_WIDTH, height: 300 };
let panelHiddenAt = 0;
let plantTop = 0; // bitkinin en üst pikseli, bitki penceresine göre (css px)

const SCALES = [
  ['Küçük', 2],
  ['Orta', 3],
  ['Büyük', 4],
  ['Çok büyük', 5],
];

function createPanel() {
  panel = new BrowserWindow({
    width: panelSize.width,
    height: panelSize.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'panel-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  panel.setAlwaysOnTop(true, isMac ? 'pop-up-menu' : 'screen-saver');
  if (isMac) panel.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  panel.loadFile(path.join(__dirname, 'panel.html'));
  panel.on('blur', () => hidePanel());
}

const panelOpen = () => !!(panel && panel.isVisible());

// Panelin kuyruğu bitkinin ortasını gösterir; ekran kenarında panel kayar, kuyruk kaymaz.
function positionPanel() {
  const b = win.getBounds();
  const wa = workArea();
  const { width, height } = panelSize;
  const cx = b.x + b.width / 2;
  const x = Math.round(Math.max(wa.x + 4, Math.min(cx - width / 2, wa.x + wa.width - width - 4)));
  const y = Math.round(Math.max(wa.y + 4, b.y + plantTop - height - 2));
  panel.setBounds({ x, y, width, height });
  panel.webContents.send('panel-tail', Math.max(16, Math.min(cx - x, width - 16)));
}

function showPanel() {
  if (!panel) createPanel();
  sendPanelState();
  positionPanel();
  panel.show();
  if (isMac) app.focus({ steal: true }); // menü dışına tıklanınca kapanabilsin
  panel.focus();
  panel.webContents.send('panel-shown');
  win.webContents.send('panel-open', true);
}

function hidePanel() {
  if (!panelOpen()) return;
  panel.hide();
  panelHiddenAt = Date.now();
  panel.webContents.send('panel-reset');
  win.webContents.send('panel-open', false);
}

function togglePanel() {
  if (panelOpen()) return hidePanel();
  // Panel açıkken simgeye tıklanınca önce blur onu kapatır; hemen yeniden açmayalım.
  if (Date.now() - panelHiddenAt < 300) return;
  showPanel();
}

const STAGE_TO = ['Filize', 'Fideye', 'Tomurcuğa', 'Çiçeğe'];
const MODE_TEXT = {
  calisma: 'Çalışıyorsun',
  dikkat: 'Dikkat dağıtıcı!',
  notr: 'Sayılmıyor',
  bosta: 'Boştasın, sayaç durdu',
  durdu: 'Duraklatıldı',
};

function panelState() {
  const s = plantState();
  const t = ayarlar.asamaDakikalari;
  const last = s.stage >= t.length - 1;
  const progress = last ? 1 : (durum.odakDakika - t[s.stage]) / (t[s.stage + 1] - t[s.stage]);
  const now = Date.now();
  const canWater = plant.canWater(durum, now, devMode());
  const waitMin = Math.ceil((plant.WATER_COOLDOWN_MS - (now - durum.sonSulama)) / 60000);
  const showApp = fgApp && (mode === 'calisma' || mode === 'dikkat' || mode === 'notr');
  return {
    ...s,
    progress: Math.max(0, Math.min(1, progress)),
    focusText: formatMinutes(durum.odakDakika),
    nextText: last ? 'Tam çiçekte!' : `${STAGE_TO[s.stage]} ${formatMinutes(Math.max(0, t[s.stage + 1] - durum.odakDakika))}`,
    modeText: `${MODE_TEXT[mode] || mode}${showApp ? ` · ${fgApp}` : ''}`,
    canWater,
    waterText: canWater ? '+10 can' : `${waitMin} dk sonra`,
    scaleLabel: (SCALES.find(([, v]) => v === ayarlar.boyut) || [`${ayarlar.boyut}x`])[0],
    devSpeed: formatMinutes(ayarlar.gelistiriciHizi),
    devLocked: DEV_FLAG,
    autostart: app.isPackaged ? app.getLoginItemSettings().openAtLogin : null,
    macTitles: isMac ? titleAccess : null,
    soundText: ayarlar.ses ? 'Açık' : 'Kapalı',
    story: storyState(now),
    species: durum.tur,
    speciesList: Object.entries(plant.SPECIES).map(([id, sp]) => ({ id, name: sp.name, dir: sp.dir })),
    finished: last,
    fresh: durum.odakDakika < 1,
    lists: { work: ayarlar.calismaUygulamalari, distract: ayarlar.dikkatDagiticilar },
    frontApp: lastOtherFg && lastOtherFg.exe ? lastOtherFg.exe.replace(/\.exe$/i, '') : '',
    frontInWork: !!(lastOtherFg && lastOtherFg.exe && ayarlar.calismaUygulamalari.some((a) => sameName(a, lastOtherFg.exe))),
  };
}

// Hikâye sayfası: bu saksının kaçıncı günü, toplamlar ve aşamalara ulaşılan günler.
const dayOf = (start, t) => Math.floor((t - start) / 86400000) + 1;
function storyState(now) {
  const z = durum.asamaZamanlari;
  return {
    day: dayOf(durum.dogum, now),
    focus: formatMinutes(durum.odakDakika),
    distract: formatMinutes(durum.dikkatDakika),
    wilts: durum.solmaSayisi,
    waters: durum.sulamaSayisi,
    stages: plant.STAGES.map((st, i) => ({ name: st.name, day: z[i] ? dayOf(durum.dogum, z[i]) : null })),
    garden: durum.bahce.map((b) => ({ tur: b.tur, dir: plant.SPECIES[b.tur].dir, name: plant.SPECIES[b.tur].name, days: dayOf(b.dogum, b.bitis), focus: formatMinutes(b.odak) })),
  };
}

function sendPanelState() {
  if (panel) panel.webContents.send('panel-state', panelState());
}

function panelAction(action, arg) {
  switch (action) {
    case 'sound':
      return updateAyarlar({ ses: !ayarlar.ses });
    case 'new-pot':
      return newPot(arg);
    case 'add-work-app':
      return addWorkApp();
    case 'remove-work-app':
      return removeWorkApp(arg);
    case 'add-distraction':
      return addDistraction(arg);
    case 'remove-distraction':
      return removeDistraction(arg);
    case 'water':
      return doWater();
    case 'pause':
      setDurum({ duraklatildi: !durum.duraklatildi });
      return tick();
    case 'scale': {
      const i = SCALES.findIndex(([, v]) => v === ayarlar.boyut);
      return updateAyarlar({ boyut: SCALES[(i + 1) % SCALES.length][1] });
    }
    case 'dev-toggle':
      return updateAyarlar({ gelistiriciModu: !ayarlar.gelistiriciModu });
    case 'dev-wilt':
      return devMode() && devWilt();
    case 'dev-heal':
      return devMode() && devHeal();
    case 'dev-next':
      return devMode() && devNextStage();
    case 'dev-reset':
      return devMode() && devReset();
    case 'open-settings':
      hidePanel();
      return shell.openPath(ayarlarFile);
    case 'mac-permission':
      hidePanel();
      return shell.openExternal(SCREEN_CAPTURE_PREFS);
    case 'open-folder':
      hidePanel();
      return shell.showItemInFolder(ayarlarFile);
    case 'autostart':
      if (!app.isPackaged) return;
      app.setLoginItemSettings({ openAtLogin: !app.getLoginItemSettings().openAtLogin });
      return sendPanelState();
    case 'close':
      return hidePanel();
    case 'quit':
      return app.quit();
  }
}

function createTray() {
  const s = plantState();
  tray = new Tray(pixelIcon(spriteFile(s.stage, s.wilted), 32));
  lastTrayKey = `${s.species}:${s.stage}:${s.wilted}`;
  tray.setToolTip(tooltip());
  tray.on('click', togglePanel);
  tray.on('right-click', togglePanel);
}

function notify(title, content) {
  console.log(`[bildirim] ${title}: ${content}`);
  if (tray && process.platform === 'win32') tray.displayBalloon({ title, content, iconType: 'warning' });
  else if (isMac && Notification.isSupported()) new Notification({ title, body: content, silent: true }).show();
}

// ---- IPC -----------------------------------------------------------------------------
ipcMain.handle('get-config', () => ({
  sprites: plant.STAGES.map((s) => s.sprite),
  state: plantState(),
}));
ipcMain.on('hit', (_e, on) => setHit(!!on));
ipcMain.on('drag-start', () => dragStart());
ipcMain.on('drag-end', () => dragEnd());
ipcMain.on('menu', () => togglePanel());
ipcMain.handle('panel-get-state', () => panelState());
ipcMain.on('panel-action', (_e, action, arg) => panelAction(action, typeof arg === 'string' ? arg : undefined));
ipcMain.on('panel-size', (_e, size) => {
  panelSize = { width: PANEL_WIDTH, height: Math.max(40, Math.min(800, Math.round(size.height))) };
  if (panelOpen()) positionPanel();
});
ipcMain.on('plant-top', (_e, y) => {
  plantTop = Math.max(0, Number(y) || 0);
  if (panelOpen()) positionPanel();
});
ipcMain.on('water', () => doWater());

// ---- Yaşam döngüsü ------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(() => {
    if (isMac && app.dock) app.dock.hide();
    if (process.platform === 'win32') app.setAppUserModelId('com.masaustubitki.app');
    loadAll();
    createWindow();
    createTray();
    createPanel();
    fgReader.start();
    setInterval(trackCursor, 60);
    restartTicks();
    // Odak sürekli artarken her saniye diske yazmamak için yarım dakikada bir kaydet.
    setInterval(() => durumDirty && saveDurum(), 30 * 1000);
    fs.watchFile(ayarlarFile, { interval: 1000 }, (cur, prev) => {
      if (cur.mtimeMs !== prev.mtimeMs) reloadAyarlar(true);
    });
    screen.on('display-metrics-changed', relayout);
    screen.on('display-added', relayout);
    screen.on('display-removed', relayout);
    powerMonitor.on('resume', () => (lastTickAt = Date.now()));
    if (TEST_DIR) require('./selftest')(TEST_DIR, testApi());
  });
  app.on('before-quit', () => {
    fgReader.stop();
    if (durumFile) saveDurum();
  });
  // Tepside yaşayan bir uygulama: pencere kapanınca çıkma.
  app.on('window-all-closed', (e) => e.preventDefault());
}

// Otomatik testin iç durumu görüp değiştirebilmesi için.
function testApi() {
  return {
    get win() { return win; },
    get tray() { return tray; },
    get ayarlar() { return ayarlar; },
    get durum() { return durum; },
    get mode() { return mode; },
    get drag() { return drag; },
    get hit() { return hit; },
    get fall() { return fall; },
    get ayarlarFile() { return ayarlarFile; },
    get durumFile() { return durumFile; },
    sources,
    fgReader,
    plantState,
    applyTick,
    currentMode,
    tick,
    setDurum,
    updateAyarlar,
    doWater,
    devWilt,
    devHeal,
    devNextStage,
    devReset,
    panelState,
    panelAction,
    newPot,
    get lastOtherFg() { return lastOtherFg; },
    noteTitleAccess,
    togglePanel,
    get panel() { return panel; },
    get panelSize() { return panelSize; },
    dragStart,
    dragEnd,
    restBounds,
    windowSize,
    loadAll,
    saveDurum,
    pixelIcon,
    spriteFile,
    setLastTick: (t) => (lastTickAt = t),
  };
}
