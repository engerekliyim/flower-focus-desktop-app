// Otomatik test: `npm test` (electron . --test). Gerçek bitkiye dokunmaz, test-out/ klasörünü kullanır.
// Öndeki pencereyi ve boşta kalma süresini taklit eder, kuralları kontrol eder ve ekran görüntüleri kaydeder.
const { app, screen } = require('electron');
const fs = require('fs');
const path = require('path');

module.exports = async function selfTest(dir, api) {
  const shots = path.join(dir, 'ekran');
  fs.mkdirSync(shots, { recursive: true });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let failed = 0;
  const check = (label, ok, info = '') => {
    if (!ok) failed++;
    console.log(ok ? 'TAMAM' : 'HATA ', label, info === '' ? '' : `(${info})`);
  };
  const shot = async (name) => {
    const img = await api.win.webContents.capturePage();
    fs.writeFileSync(path.join(shots, `${name}.png`), img.toPNG());
  };
  const d = () => api.durum;
  const stage = () => api.plantState().stage;
  api.win.webContents.on('console-message', (e) => console.log('[bitki]', e.message));

  try {
    await wait(1500);

    // ---- Gerçek ön pencere okuyucu ----
    const real = await api.fgReader.query(10000);
    check('ön pencere okunuyor (PowerShell yardımcısı)', real && real.exe.length > 0, real && real.exe);

    // Bundan sonra ön pencere ve boşta kalma taklit edilir.
    let fake = { title: '', exe: '' };
    let idle = 0;
    api.sources.foreground = async () => fake;
    api.sources.idleSeconds = () => idle;

    // ---- Dosyalar ----
    check('ayarlar.json varsayılanlarla oluştu', JSON.parse(fs.readFileSync(api.ayarlarFile, 'utf8')).boyut === 3);
    check('durum.json oluştu', fs.existsSync(api.durumFile));

    // ---- Sınıflandırma ----
    const cls = (title, exe) => api.currentMode({ title, exe });
    check('Code.exe çalışma', cls('main.js - proje - Visual Studio Code', 'Code.exe') === 'calisma');
    check('büyük/küçük harf ve .exe fark etmez', cls('x', 'PHOTOSHOP.EXE') === 'calisma');
    check('Instagram başlığı dikkat dağıtıcı', cls('Instagram • Fotoğraflar - Google Chrome', 'chrome.exe') === 'dikkat');
    check('YouTube, çalışma uygulamasında bile dikkat', cls('YouTube - Visual Studio Code', 'Code.exe') === 'dikkat');
    check('listede olmayan nötr', cls('Adsız - Not Defteri', 'notepad.exe') === 'notr');
    check('okunamayan pencere nötr', api.currentMode(null) === 'notr');
    // macOS uygulama adları: sürüm ekli adlar da eşleşir, benzer başlangıçlı başka ad eşleşmez.
    const plant = require('./plant');
    const macAyar = { ...api.ayarlar, calismaUygulamalari: ['Code', 'Adobe Photoshop'] };
    check('macOS: "Adobe Photoshop 2025" çalışma', plant.classify({ title: 'resim.psd', exe: 'Adobe Photoshop 2025' }, macAyar) === 'calisma');
    check('macOS: "Code" çalışma, "Codex" değil', plant.classify({ title: 'x', exe: 'Code' }, macAyar) === 'calisma' && plant.classify({ title: 'x', exe: 'Codex' }, macAyar) === 'notr');
    check('macOS: başlık izni yoksa uygulama adıyla çalışır', plant.classify({ title: '', exe: 'Code' }, macAyar) === 'calisma');
    const config = require('./config');
    const eski = config.normalizeDurum({ tur: 'bonsai', bahce: [{ tur: 'bonsai', bitis: 1, dogum: 0, odak: 720 }] });
    check('eski "bonsai" kaydı niwaki olur', eski.tur === 'niwaki' && eski.bahce[0].tur === 'niwaki');
    check('niwaki adı', plant.SPECIES.niwaki.name === 'Niwaki' && !plant.SPECIES.bonsai);
    idle = 181;
    check('3 dakikadan uzun boşta', cls('x', 'Code.exe') === 'bosta');
    idle = 179;
    check('3 dakikadan kısa boşta sayılmaz', cls('x', 'Code.exe') === 'calisma');
    idle = 0;

    // ---- Normal hız ----
    api.applyTick('calisma', 60);
    check('normal modda 60 sn = 1 odak dakikası', Math.abs(d().odakDakika - 1) < 1e-9, d().odakDakika);
    api.applyTick('dikkat', 60);
    check('dikkat dağıtıcıda dakikada −2 sağlık', d().saglik === 98, d().saglik);
    check('dikkat dağıtıcıda büyüme yok', Math.abs(d().odakDakika - 1) < 1e-9);
    api.applyTick('calisma', 60);
    check('çalışırken dakikada +1 sağlık', d().saglik === 99, d().saglik);
    api.applyTick('bosta', 600);
    api.applyTick('notr', 600);
    check('boşta ve nötrde hiçbir şey değişmez', Math.abs(d().odakDakika - 2) < 1e-9 && d().saglik === 99);

    // ---- Geliştirici modu ve aşamalar ----
    api.updateAyarlar({ gelistiriciModu: true });
    check('geliştirici modu ayar dosyasına yazıldı', JSON.parse(fs.readFileSync(api.ayarlarFile, 'utf8')).gelistiriciModu === true);
    api.setDurum({ odakDakika: 0, saglik: 100 });
    await wait(600);
    await shot('1-tohum');
    api.applyTick('calisma', 1);
    check('geliştirici modunda 1 sn = 1 dk', Math.abs(d().odakDakika - 1) < 1e-9, d().odakDakika);
    const names = ['1-tohum', '2-filiz', '3-fide', '4-tomurcuk', '5-cicek'];
    const thresholds = api.ayarlar.asamaDakikalari;
    for (let s = 1; s < 5; s++) {
      let events = [];
      let guard = 0;
      while (stage() < s && guard++ < 2000) events = api.applyTick('calisma', 1);
      check(`aşama ${s + 1} ${thresholds[s]} dakikada`, stage() === s && d().odakDakika >= thresholds[s] && d().odakDakika < thresholds[s] + 1.01, d().odakDakika);
      check(`aşama ${s + 1} olayı`, events.includes('asama'));
      await wait(150);
      if (s === 1) await shot('asama-atlama-parilti');
      await wait(1200);
      await shot(names[s]);
    }
    api.applyTick('calisma', 600);
    check('son aşamada kalır', stage() === 4);

    // ---- Solma ----
    api.setDurum({ saglik: 100 });
    const focusBefore = d().odakDakika;
    fake = { title: 'Instagram - Google Chrome', exe: 'chrome.exe' };
    let secs = 0;
    while (!d().solgun && secs < 100) {
      await api.tick(); // gerçek kontrol yolu: taklit pencere + geçen süre
      api.applyTick(api.mode, 1);
      secs++;
    }
    check('Instagram açılınca 60x hızda yarım dakikada soldu', d().solgun && secs <= 31, `${secs} sn, sağlık ${d().saglik}`);
    check('solarken büyümedi', d().odakDakika === focusBefore);
    await wait(400);
    await shot('solma-ani');
    await wait(2500);
    await shot('5-cicek-solgun');
    fake = { title: 'proje - Visual Studio Code', exe: 'Code.exe' };
    api.setDurum({ saglik: 59 });
    api.applyTick('calisma', 1);
    check('sağlık 60 olunca hâlâ solgun (iki eşik)', d().solgun, d().saglik);
    api.applyTick('calisma', 1);
    check('60\'ı geçince canlandı', !d().solgun, d().saglik);
    await wait(300);
    await shot('canlanma');
    await wait(1500);
    // Daha hızlı: gelistiriciHizi 300 ile (1 sn = 5 dk) birkaç saniyede solar.
    api.updateAyarlar({ gelistiriciHizi: 300 });
    api.setDurum({ saglik: 100 });
    secs = 0;
    while (!d().solgun && secs < 100) {
      api.applyTick('dikkat', 1);
      secs++;
    }
    check('300x hızda birkaç saniyede solar', d().solgun && secs <= 7, `${secs} sn`);
    api.updateAyarlar({ gelistiriciHizi: 60 });
    api.devHeal();
    await wait(1500);

    // ---- Sağlık sınırları ----
    api.setDurum({ saglik: 3 });
    api.applyTick('dikkat', 60);
    check('sağlık 0\'ın altına inmez, bitki ölmez', d().saglik === 0 && stage() === 4);
    api.setDurum({ saglik: 99 });
    api.applyTick('calisma', 60);
    check('sağlık 100\'ü geçmez', d().saglik === 100);

    // ---- Sulama ----
    api.setDurum({ saglik: 35 });
    check('35 sağlıkta solgun', d().solgun);
    api.doWater();
    check('sulama +10', d().saglik === 45, d().saglik);
    await wait(500);
    await shot('sulama');
    await wait(1500);
    api.updateAyarlar({ gelistiriciModu: false });
    api.doWater();
    check('normal modda 30 dk dolmadan tekrar sulanmaz', d().saglik === 45, d().saglik);
    api.updateAyarlar({ gelistiriciModu: true });

    // ---- Geliştirici kısayolları ----
    api.devHeal();
    api.devWilt();
    check('"Hemen solsun" anında soldurur', d().solgun, d().saglik);
    api.devHeal();
    check('"İyileştir" canlandırır', !d().solgun && d().saglik === 100);
    api.devReset();
    check('"Tohuma sıfırla"', stage() === 0 && d().odakDakika === 0);
    api.devNextStage();
    api.devNextStage();
    check('"Sonraki aşama"', stage() === 2, stage());
    await wait(1500);

    // ---- Kalıcılık ----
    api.setDurum({ odakDakika: 400, saglik: 33, duraklatildi: false });
    api.saveDurum();
    const saved = JSON.parse(fs.readFileSync(api.durumFile, 'utf8'));
    check('durum diske yazıldı', saved.odakDakika === 400 && saved.saglik === 33 && saved.solgun === true);
    d().odakDakika = 0;
    d().saglik = 100;
    api.loadAll();
    check('yeniden açılınca kaldığı yerden devam', d().odakDakika === 400 && d().saglik === 33 && d().solgun && stage() === 3);
    fs.writeFileSync(api.durumFile, '{ bozuk');
    api.loadAll();
    check('bozuk durum dosyası çökertmez, yedeklenir', d().odakDakika === 0 && fs.readdirSync(path.dirname(api.durumFile)).some((f) => f.includes('.bozuk-')));
    api.setDurum({ odakDakika: 400, saglik: 100 });

    // ---- Duraklatma ----
    api.setDurum({ duraklatildi: true });
    check('duraklatılınca sayılmaz', cls('x', 'Code.exe') === 'durdu');
    api.setDurum({ duraklatildi: false });

    // ---- Ayar dosyasını elle düzenleme ----
    const edit = async (obj) => {
      fs.writeFileSync(api.ayarlarFile, typeof obj === 'string' ? obj : '﻿' + JSON.stringify(obj, null, 2));
      await wait(2600);
    };
    const current = JSON.parse(fs.readFileSync(api.ayarlarFile, 'utf8'));
    await edit({ ...current, calismaUygulamalari: [...current.calismaUygulamalari, 'chrome'] });
    check('elle eklenen uygulama yeniden başlatmadan geçerli (BOM ile)', cls('Belgeler - Google Chrome', 'chrome.exe') === 'calisma');
    check('tarayıcı çalışma listesinde olsa da Instagram dikkat', cls('Instagram - Google Chrome', 'chrome.exe') === 'dikkat');
    await edit('{ "calismaUygulamalari": [ "bozuk"');
    check('yazım hatalı ayar dosyası eski ayarları bozmaz', cls('x', 'chrome.exe') === 'calisma');
    await edit({ ...current, boyut: 99, asamaDakikalari: [0, 10, 5] });
    check('geçersiz alanlar varsayılana döner', api.ayarlar.boyut === 3 && api.ayarlar.asamaDakikalari[1] === 30);
    await edit({ ...current, boyut: 4 });
    check('boyut değişince pencere büyür', api.win.getBounds().height === Math.ceil(48 * 4 * 1.5), JSON.stringify(api.win.getBounds()));
    await wait(500);
    await shot('boyut-4');
    await edit({ ...current, boyut: 3 });


    // ---- Fare: üstüne gelince tepki, tutup sürükleme ----
    const realCursor = screen.getCursorScreenPoint;
    let cur = { x: 0, y: 0 };
    screen.getCursorScreenPoint = () => cur;
    const b0 = api.win.getBounds();
    cur = { x: b0.x + Math.round(b0.width / 2), y: b0.y + b0.height - 20 }; // saksının üstü
    await wait(700);
    check('saksının üstünde tıklanabilir', api.hit === true);
    await shot('fare-ustunde');
    cur = { x: b0.x + 3, y: b0.y + 3 }; // pencerenin boş köşesi
    await wait(300);
    check('boş alanda tıklamalar alttaki pencereye geçer', api.hit === false);
    cur = { x: b0.x + Math.round(b0.width / 2), y: b0.y + b0.height - 20 };
    await wait(300);

    // ---- Menü paneli ----
    const panelShot = async (name) => {
      await wait(250);
      fs.writeFileSync(path.join(shots, `${name}.png`), (await api.panel.webContents.capturePage()).toPNG());
    };
    const inPanel = (js) => api.panel.webContents.executeJavaScript(js);
    api.setDurum({ odakDakika: 400, saglik: 72 });
    api.dragStart();
    cur = { x: cur.x + 2, y: cur.y + 1 }; // titrek el: hâlâ tıklama
    await wait(100);
    api.dragEnd();
    await wait(600);
    check('bitkiye tıklayınca menü açılır', api.panel.isVisible());
    check('tıklama bitkiyi yerinden oynatmaz', JSON.stringify(api.win.getBounds()) === JSON.stringify(b0));
    const pb = api.panel.getBounds();
    const plantMid = b0.x + b0.width / 2;
    check('menü bitkinin üstünde', pb.y + pb.height <= b0.y + b0.height - 60 && pb.x <= plantMid && pb.x + pb.width >= plantMid, JSON.stringify(pb));
    check('menü yüksekliği içeriğe göre', Math.abs(pb.height - api.panelSize.height) <= 1 && pb.height > 150, pb.height);
    const text = await inPanel('document.body.innerText');
    check('menüde can ve odak görünür', text.includes('72') && text.includes('CAN') && text.includes('6 sa 40 dk'), text.split('\n').slice(0, 6).join(' / '));
    check('sonraki aşamaya kalan süre', text.includes('Çiçeğe 5 sa 20 dk'));
    await panelShot('menu');
    api.sources.foreground = async () => ({ title: 'Instagram - Google Chrome', exe: 'chrome.exe' });
    await api.tick();
    await panelShot('menu-dikkat');
    check('menüde dikkat dağıtıcı durumu', (await inPanel('document.getElementById("mode").textContent')).startsWith('Dikkat'));
    const inPlant = (js) => api.win.webContents.executeJavaScript(js);
    let dbg = await inPlant('window.__bitkiDebug()');
    check('dikkat dağılınca "!" balonu ve uyarı sesi', dbg.bubble === '!' && dbg.sound === 'dikkat', JSON.stringify(dbg));
    await shot('dikkat-balon');
    // Menü öne gelince öndeki pencere bitkinin kendisi olur; önceki uygulama sayılmaya devam etmeli.
    api.sources.foreground = async () => ({ title: 'resim.psd - Photoshop', exe: 'Photoshop.exe', pid: 4242 });
    await api.tick();
    api.sources.foreground = async () => ({ title: 'Masaüstü Bitki', exe: 'electron.exe', pid: process.pid });
    await api.tick();
    const ownMode = await inPanel('document.getElementById("mode").textContent');
    check('menü öndeyken önceki uygulama sayılmaya devam eder', api.mode === 'calisma' && ownMode.includes('Photoshop') && !/electron/i.test(ownMode), ownMode);
    api.sources.foreground = async () => fake;
    await api.tick();
    const beforeWater = d().saglik;
    await inPanel('document.querySelector("[data-action=water]").click()');
    await wait(200);
    check('menüden Sula +10 can', Math.abs(d().saglik - Math.min(100, beforeWater + 10)) < 1e-9, `${beforeWater.toFixed(1)} → ${d().saglik.toFixed(1)}`);
    await inPanel('document.querySelector("[data-action=scale]").click()');
    await wait(400);
    check('menüden Boyut döner', api.ayarlar.boyut === 4);
    await wait(300);
    const pb4 = api.panel.getBounds();
    const b4 = api.win.getBounds();
    check('boyut değişince menü yine bitkinin üstünde', pb4.y + pb4.height <= b4.y + b4.height - 80, JSON.stringify({ pb4, b4 }));
    await inPanel('[1,2,3].forEach(() => document.querySelector("[data-action=scale]").click())');
    await wait(400);
    check('dört boyuttan sonra başa döner', api.ayarlar.boyut === 3);
    await inPanel('document.querySelector("[data-view-open=dev]").click()');
    await panelShot('menu-gelistirici');
    await inPanel('document.querySelector("[data-action=dev-wilt]").click()');
    await wait(200);
    check('menüden Hemen solsun', d().solgun);
    await wait(250);
    await shot('soldu-an');
    dbg = await inPlant('window.__bitkiDebug()');
    check('solunca üzgün yüz, kırık kalp balonu ve ses', dbg.face === 'sad' && dbg.bubble === 'kirik' && dbg.sound === 'soldu', JSON.stringify(dbg));
    check('solma sayısı hikâyeye yazıldı', d().solmaSayisi >= 1 && d().sulamaSayisi >= 1, `${d().solmaSayisi}/${d().sulamaSayisi}`);
    await panelShot('menu-solgun');
    await inPanel('document.querySelector("[data-action=dev-heal]").click()');
    await inPanel('document.querySelector("[data-action=dev-toggle]").click()');
    await wait(200);
    check('menüden geliştirici modu kapanır', !api.ayarlar.gelistiriciModu);
    check('mod kapalıyken geliştirici düğmeleri pasif', await inPanel('document.querySelector("[data-action=dev-wilt]").disabled'));
    await inPanel('document.querySelector("[data-action=dev-toggle]").click()');
    await wait(200);
    await inPanel('document.querySelector("[data-view-open=settings]").click()');
    await panelShot('menu-ayarlar');
    check('paketlenmemişken "Windows ile" gizli', await inPanel('document.getElementById("autostart").hidden'));
    await inPanel('document.querySelector("[data-action=sound]").click()');
    await wait(200);
    check('menüden ses kapanır', api.ayarlar.ses === false && JSON.parse(fs.readFileSync(api.ayarlarFile, 'utf8')).ses === false);
    await inPanel('document.querySelector("[data-action=sound]").click()');
    await wait(200);
    check('menüden ses açılır', api.ayarlar.ses === true);

    // ---- Listeler ----
    api.sources.foreground = async () => ({ title: 'sahne.blend - Blender', exe: 'blender.exe', pid: 4343 });
    await api.tick();
    api.sources.foreground = async () => fake;
    await inPanel('document.querySelector("[data-view-open=lists]").click()');
    await wait(200);
    check('öndeki uygulama ekleme düğmesinde', (await inPanel('document.getElementById("add-front-text").textContent')) === 'Ekle: blender');
    await inPanel('document.getElementById("add-front").click()');
    await wait(300);
    check('öndeki uygulama çalışma listesine eklendi', api.ayarlar.calismaUygulamalari.includes('blender.exe') && JSON.parse(fs.readFileSync(api.ayarlarFile, 'utf8')).calismaUygulamalari.includes('blender.exe'));
    check('eklenen uygulama çalışma sayılır', api.currentMode({ title: 'x', exe: 'Blender.exe' }) === 'calisma');
    check('eklendikten sonra düğme pasif', await inPanel('document.getElementById("add-front").disabled'));
    await inPanel(`(() => { const i = document.getElementById("distract-input"); i.value = "Reddit"; document.getElementById("distract-form").requestSubmit(); })()`);
    await wait(300);
    check('dikkat dağıtıcı kelime eklendi', api.ayarlar.dikkatDagiticilar.includes('reddit'));
    check('eklenen kelime soldurur', api.currentMode({ title: 'r/pixelart - Reddit - Chrome', exe: 'chrome.exe' }) === 'dikkat');
    await panelShot('menu-listeler');
    await inPanel(`[...document.querySelectorAll("#work-chips .chip")].find((c) => c.textContent.startsWith("blender")).querySelector("button").click()`);
    await inPanel(`[...document.querySelectorAll("#distract-chips .chip")].find((c) => c.textContent.startsWith("reddit")).querySelector("button").click()`);
    await wait(300);
    check('listeden çıkarma', !api.ayarlar.calismaUygulamalari.includes('blender.exe') && !api.ayarlar.dikkatDagiticilar.includes('reddit'));

    // ---- Hikâye ----
    await inPanel('document.querySelector("[data-view-open=main]").click()');
    await inPanel('document.querySelector("[data-view-open=story]").click()');
    await wait(200);
    const story = await inPanel('document.querySelector(".view[data-view=story]").innerText');
    check('hikâyede gün, odak, solma ve aşamalar', story.includes('1. GÜN') && story.includes('kez soldu') && story.includes('Tomurcuk') && story.includes('1. gün'), story.replace(/\n/g, ' / '));
    await panelShot('menu-hikaye');

    // ---- Yeni saksı ----
    await inPanel('document.querySelector(".view[data-view=story] .back").click()');
    await inPanel('document.querySelector("[data-view-open=garden]").click()');
    await wait(300);
    await panelShot('menu-saksi');
    await inPanel('document.querySelector(".card[data-species=kaktus]").click()');
    await wait(150);
    check('büyüyen bitki için onay istenir', (await inPanel('!document.getElementById("confirm").hidden')) && d().tur === 'cicek');
    await panelShot('menu-saksi-onay');
    await inPanel('document.getElementById("confirm-yes").click()');
    await wait(1200);
    check('yeni saksı: kaktüs tohumu', d().tur === 'kaktus' && d().odakDakika === 0 && d().solmaSayisi === 0 && d().bahce.length === 0);
    dbg = await inPlant('window.__bitkiDebug()');
    check('bitki penceresi kaktüs sprite\'larına geçti', dbg.dir === 'kaktus/', JSON.stringify(dbg));
    check('menü ana sayfaya döndü', await inPanel('!document.querySelector(".view[data-view=main]").hidden'));
    await shot('yeni-saksi-kaktus');
    api.setDurum({ odakDakika: api.ayarlar.asamaDakikalari[4] });
    await wait(300);
    await inPanel('document.querySelector("[data-view-open=garden]").click()');
    await inPanel('document.querySelector(".card[data-species=niwaki]").click()');
    await wait(1200);
    check('tam çiçekteki bitki onaysız bahçeye taşınır', d().tur === 'niwaki' && d().bahce.length === 1 && d().bahce[0].tur === 'kaktus');
    check('durum dosyasında bahçe', JSON.parse(fs.readFileSync(api.durumFile, 'utf8')).bahce.length === 1);
    api.newPot('cicek');
    await wait(1200);
    api.setDurum({ odakDakika: 400, saglik: 80 });
    await inPanel('document.querySelector("[data-view-open=story]").click()');
    await wait(300);
    check('bahçede tamamlanan bitki görünür', (await inPanel('document.querySelectorAll("#garden-row canvas").length')) === 1);
    await panelShot('menu-hikaye-bahce');
    await inPanel('document.querySelector(".view[data-view=story] .back").click()');
    await wait(200);
    api.dragStart();
    api.dragEnd();
    await wait(300);
    check('bitkiye yine tıklayınca menü kapanır', !api.panel.isVisible());
    api.togglePanel();
    await wait(400);
    check('her açılış ana sayfadan başlar', await inPanel('!document.querySelector(".view[data-view=main]").hidden && document.body.querySelector(".body").dataset.view === "main"'));
    api.panelAction('close');
    await wait(100);
    api.togglePanel();
    await wait(300);
    api.dragStart();
    cur = { x: cur.x - 300, y: cur.y - 250 };
    await wait(200);
    check('sürükleyince menü kapanır', !api.panel.isVisible());
    const held = api.win.getBounds();
    check('sürüklenince fareyi izler', held.x === b0.x - 300 && held.y === b0.y - 250, JSON.stringify(held));
    api.dragEnd();
    await wait(1500);
    const landed = api.win.getBounds();
    const wa = screen.getPrimaryDisplay().workArea;
    check('bırakınca görev çubuğunun üstüne düşer', landed.y === wa.y + wa.height - landed.height && landed.x === held.x, JSON.stringify(landed));
    const konum = JSON.parse(fs.readFileSync(api.durumFile, 'utf8')).konum;
    check('yeni yer kaydedildi', Math.abs(api.restBounds().x - landed.x) <= 1, konum.toFixed(3));
    cur = { x: wa.x + wa.width + 500, y: landed.y };
    api.dragStart();
    await wait(200);
    api.dragEnd();
    await wait(1500);
    check('ekranın dışına taşmaz', api.win.getBounds().x + api.win.getBounds().width <= wa.x + wa.width);
    screen.getCursorScreenPoint = realCursor;

    // ---- Diğer türler: tam çiçek ve solgun hâl ----
    for (const tur of ['kaktus', 'aycicegi', 'niwaki']) {
      api.newPot(tur);
      await wait(900);
      api.setDurum({ odakDakika: api.ayarlar.asamaDakikalari[4] });
      await wait(1000);
      await shot(`tur-${tur}`);
      api.setDurum({ saglik: 10 });
      await wait(2000);
      await shot(`tur-${tur}-solgun`);
      fs.writeFileSync(path.join(shots, `tepsi-${tur}.png`), api.pixelIcon(api.spriteFile(4, false), 32).toPNG());
    }
    api.newPot('cicek');
    await wait(900);

    // ---- Tüm sprite'lar ve tepsi simgeleri ----
    for (const wilted of [false, true]) {
      for (let s = 0; s < 5; s++) {
        api.setDurum({ odakDakika: api.ayarlar.asamaDakikalari[s], saglik: wilted ? 10 : 100 });
        await wait(wilted ? 1900 : 900);
        await shot(`hepsi-${s + 1}${wilted ? '-solgun' : ''}`);
        fs.writeFileSync(path.join(shots, `tepsi-${s + 1}${wilted ? '-solgun' : ''}.png`), api.pixelIcon(api.spriteFile(s, wilted), 32).toPNG());
      }
    }
  } catch (e) {
    failed++;
    console.log('HATA ', e);
  }
  console.log(failed ? `\n${failed} kontrol başarısız` : '\nTüm kontroller geçti');
  console.log(`Ekran görüntüleri: ${shots}`);
  api.fgReader.stop();
  app.exit(failed ? 1 : 0);
};
