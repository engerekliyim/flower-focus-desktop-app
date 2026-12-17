// Çizim: bitkinin sprite'ını en yakın komşu ölçeklemeyle çizer, durum değişince
// animasyon oynatır (aşama atlama, solma, canlanma, sulama, yeni saksı) ve fareye tepki verir.
// Saksının üstünde duruma göre küçük bir yüz, dikkat dağılınca "!" balonu belirir; kısa pixel sesler çalar.
(async function () {
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const { sprites, state: initial } = await window.bitki.getConfig();
  let state = initial;

  const S = 48;
  const PLANT_MAX_Y = 30; // toprağın başladığı satır: bunun üstü bitki, altı saksı
  const C = window.PARTICLE_COLORS;
  const INK = '#1b1024';

  // ---- sprite'ları yükle ----
  function silhouette(img, color) {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, S, S);
    return c;
  }
  async function load(name) {
    const img = new Image();
    img.src = `../assets/sprites/${name}.png`;
    await img.decode();
    const off = document.createElement('canvas');
    off.width = off.height = S;
    const octx = off.getContext('2d');
    octx.drawImage(img, 0, 0);
    const data = octx.getImageData(0, 0, S, S).data;
    const alpha = new Uint8Array(S * S);
    let top = S, bottom = -1, left = S, right = -1;
    const plant = []; // bitkinin (saksı hariç) dolu pikselleri
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const a = data[(y * S + x) * 4 + 3];
        alpha[y * S + x] = a;
        if (!a) continue;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
        if (y < PLANT_MAX_Y) plant.push([x, y]);
      }
    // Aşama atlarken beyaz, solarken kırmızı parlayan siluet
    return { img, alpha, top, bottom, left, right, plant, white: silhouette(img, '#ffffff'), red: silhouette(img, '#ff3b4e') };
  }
  async function loadSet(dir) {
    const [h, w] = await Promise.all([
      Promise.all(sprites.map((s) => load(`${dir}${s}`))),
      Promise.all(sprites.map((s) => load(`${dir}${s}_solgun`))),
    ]);
    return { dir, healthy: h, wilted: w, bottom: Math.max(...h.map((s) => s.bottom), ...w.map((s) => s.bottom)) };
  }
  let set = await loadSet(state.spriteDir || '');
  let healthy = set.healthy;
  let wilted = set.wilted;
  let BOTTOM = set.bottom;
  const spriteOf = (v) => (v.wilted ? wilted : healthy)[v.stage];

  const particles = new window.Particles();
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---- kısa pixel sesler (Web Audio, dosya yok) ----
  let actx = null;
  const SOUNDS = {
    // [frekans, süre, başlangıç, dalga]
    dikkat: [[988, 0.06, 0], [988, 0.06, 0.11], [740, 0.12, 0.22]],
    soldu: [[523, 0.14, 0], [440, 0.14, 0.15], [349, 0.16, 0.3], [262, 0.42, 0.47, 'triangle']],
    canlandi: [[392, 0.09, 0], [523, 0.09, 0.09], [659, 0.09, 0.18], [784, 0.22, 0.27]],
    asama: [[523, 0.08, 0], [659, 0.08, 0.08], [784, 0.08, 0.16], [1047, 0.32, 0.24], [1319, 0.2, 0.36, 'triangle']],
    water: [[620, 0.05, 0, 'sine'], [840, 0.05, 0.08, 'sine'], [720, 0.07, 0.17, 'sine'], [960, 0.07, 0.27, 'sine']],
    newpot: [[392, 0.08, 0], [523, 0.08, 0.09], [784, 0.24, 0.18, 'triangle']],
  };
  let lastSound = '';
  function play(name) {
    lastSound = name;
    if (!state.sound || !SOUNDS[name]) return;
    try {
      actx = actx || new AudioContext();
      const t0 = actx.currentTime + 0.02;
      for (const [f, dur, at, type = 'square'] of SOUNDS[name]) {
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, t0 + at);
        const vol = type === 'square' ? 0.035 : 0.07;
        g.gain.setValueAtTime(vol, t0 + at);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + at + dur);
        o.connect(g).connect(actx.destination);
        o.start(t0 + at);
        o.stop(t0 + at + dur + 0.03);
      }
    } catch {}
  }

  // ---- yerleşim ----
  let u = 1; // bir sprite pikselinin cihaz pikseli
  let ox = 0;
  let oy = 0;
  function layout() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    u = Math.max(1, Math.round(state.scale * dpr));
    ox = Math.round((canvas.width - S * u) / 2);
    oy = canvas.height - (BOTTOM + 1) * u; // saksının dibi pencerenin altına basar
    dirty = true;
    reportTop();
  }

  // Menü paneli bitkinin tepesine oturur: aşamanın sağlıklı ve solgun hâlinden uzun olanı.
  let lastTop = null;
  function reportTop() {
    const dpr = window.devicePixelRatio || 1;
    const top = Math.min(healthy[shown.stage].top, wilted[shown.stage].top);
    const y = Math.round((oy + top * u) / dpr);
    if (y === lastTop) return;
    lastTop = y;
    window.bitki.reportTop(y);
  }

  // ---- animasyon durumu ----
  let shown = { stage: state.stage, wilted: state.wilted };
  let fade = null; // { fromSprite, t, dur }
  let shake = null; // { t, dur, amp }
  let hop = null; // { t, dur, h }
  let flash = null; // { t, dur }
  let redFlash = null; // { t, dur }
  let bubble = null; // { kind: '!' | 'kirik', until, born }
  let tear = null; // { t } solgunken gözden süzülen damla
  let happyUntil = 0;
  let barUntil = 0;
  let hovered = false;
  let held = false;
  let panelOpen = false;
  let heartWait = 0;
  let worryWait = 1000;
  let tearWait = 1500;
  let dirty = true;
  let swapping = false;

  const start = (dur, extra = {}) => ({ t: 0, dur, ...extra });
  const showBar = (ms) => (barUntil = Math.max(barUntil, performance.now() + ms));
  const showBubble = (kind, ms) => {
    const now = performance.now();
    if (!bubble || bubble.kind !== kind || now > bubble.until) bubble = { kind, born: now, until: now + ms };
    else bubble.until = Math.max(bubble.until, now + ms);
  };

  function randomPlantPixel(sp) {
    return sp.plant.length ? pick(sp.plant) : [S / 2, PLANT_MAX_Y - 1];
  }

  function celebrate(sp, big) {
    const cy = (Math.min(sp.top, PLANT_MAX_Y - 6) + PLANT_MAX_Y) / 2;
    particles.burst(S / 2, cy, big ? 18 : 10, C.sparkGold, 30);
    particles.burst(S / 2, cy, big ? 10 : 6, C.sparkGreen, 22, 150);
    for (let i = 0; i < (big ? 6 : 3); i++) {
      const [x, y] = randomPlantPixel(sp);
      particles.leaf(x, y, C.leaf, PLANT_MAX_Y + 4, { vy: rand(-22, -12), vx: rand(-14, 14), delay: rand(0, 200) });
    }
  }

  // Yeni saksı: yeni türün sprite'larını yükle, parıltıyla geçiş yap.
  async function swapSpecies(next) {
    swapping = true;
    const nextSet = await loadSet(next.spriteDir || '');
    const fromSprite = spriteOf(shown);
    set = nextSet;
    healthy = set.healthy;
    wilted = set.wilted;
    BOTTOM = set.bottom;
    shown = { stage: state.stage, wilted: state.wilted };
    fade = start(500, { fromSprite });
    flash = start(900);
    hop = start(420, { h: 3 });
    bubble = null;
    const sp = spriteOf(shown);
    celebrate(sp, true);
    for (let i = 0; i < 4; i++) {
      particles.dust(sp.left + 1, BOTTOM, -1);
      particles.dust(sp.right - 1, BOTTOM, 1);
    }
    happyUntil = performance.now() + 2500;
    swapping = false;
    lastTop = null;
    layout();
  }

  function onState(next) {
    const prev = state;
    state = next;
    if (prev.scale !== next.scale) layout();
    if ((next.spriteDir || '') !== set.dir) {
      if (!swapping) swapSpecies(next);
      dirty = true;
      return;
    }
    if (swapping) return;
    const target = { stage: next.stage, wilted: next.wilted };
    if (target.stage !== shown.stage || target.wilted !== shown.wilted) {
      const goingWilt = target.wilted && !shown.wilted;
      const recovering = !target.wilted && shown.wilted;
      const grew = target.stage > shown.stage;
      fade = start(goingWilt ? 1600 : 700, { fromSprite: spriteOf(shown) });
      const sp = spriteOf(target);
      if (grew) {
        flash = start(800);
        hop = start(380, { h: 2 });
        celebrate(sp, true);
        happyUntil = performance.now() + 3000;
        showBar(3000);
        play('asama');
      }
      if (goingWilt) {
        // En görünür an: kırmızı parlar, sarsılır, rengi solar, kuru yapraklar dökülür.
        shake = start(1300, { amp: 2 });
        redFlash = start(900);
        showBubble('kirik', 3200);
        const from = spriteOf(shown);
        for (let i = 0; i < 16; i++) {
          const [x, y] = randomPlantPixel(from);
          particles.leaf(x, y, pick([C.leafDry, C.leafDead]), BOTTOM - rand(0, 2), { delay: rand(80, 1500), vx: rand(-10, 10) });
        }
        tear = { t: 0 };
        showBar(5000);
        play('soldu');
      }
      if (recovering) {
        hop = start(320, { h: 2 });
        for (let i = 0; i < 14; i++) {
          const [x, y] = randomPlantPixel(sp);
          particles.spark(x, y, C.sparkGreen, { delay: rand(0, 800) });
        }
        bubble = null;
        happyUntil = performance.now() + 3000;
        showBar(3000);
        if (!grew) play('canlandi');
      }
      shown = target;
      reportTop();
    }
    if (next.mode === 'dikkat' && prev.mode !== 'dikkat') {
      shake = start(400, { amp: 1 });
      worryWait = 2500;
      if (!next.wilted) showBubble('!', 2600);
      showBar(3000);
      play('dikkat');
    }
    if (next.mode !== 'dikkat' && prev.mode === 'dikkat' && bubble && bubble.kind === '!') bubble = null;
    dirty = true;
  }

  function onEffect(name) {
    const sp = spriteOf(shown);
    if (name === 'water') {
      for (let i = 0; i < 12; i++) {
        const x = Math.round(rand(Math.max(14, sp.left - 2), Math.min(34, sp.right + 2)));
        particles.drop(x, Math.min(sp.top, PLANT_MAX_Y - 4) - rand(6, 14), PLANT_MAX_Y, i * 80 + rand(0, 60));
      }
      for (let i = 0; i < 6; i++) {
        const [x, y] = randomPlantPixel(sp);
        particles.spark(x, y, C.sparkGreen, { delay: 900 + rand(0, 400) });
      }
      happyUntil = performance.now() + 2200;
      showBar(3500);
      play('water');
    } else if (name === 'landed') {
      for (let i = 0; i < 3; i++) {
        particles.dust(sp.left + 1, BOTTOM, -1);
        particles.dust(sp.right - 1, BOTTOM, 1);
      }
    } else if (name === 'newpot') {
      play('newpot');
    }
    dirty = true;
  }

  // ---- fare ----
  let cursor = null;
  // İmleç bitkinin dolu bir pikselinin (1 piksel pay ile) üstünde mi?
  function overPlant() {
    if (!cursor) return false;
    const dpr = window.devicePixelRatio || 1;
    const sx = Math.floor((cursor.x * dpr - ox) / u);
    const sy = Math.floor((cursor.y * dpr - oy) / u);
    const sp = spriteOf(shown);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = sx + dx;
        const y = sy + dy;
        if (x >= 0 && y >= 0 && x < S && y < S && sp.alpha[y * S + x]) return true;
      }
    return false;
  }

  let lastHit = false;
  function updateHover() {
    const over = overPlant();
    if (over !== lastHit) {
      lastHit = over;
      window.bitki.setHit(over);
    }
    if (over && !hovered && !held) hop = start(220, { h: 1 });
    if (over !== hovered) dirty = true;
    hovered = over;
  }

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) window.bitki.dragStart();
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) window.bitki.dragEnd();
  });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.bitki.openMenu();
  });

  // ---- çizim ----
  const px = (cx, cy, cw, ch, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + cx * u, oy + cy * u, cw * u, ch * u);
  };

  function easeOffset() {
    let dx = 0;
    let dy = 0;
    if (shake) {
      const amp = shake.amp || 1;
      const a = shake.t < shake.dur * 0.35 ? amp : 1;
      dx = (Math.floor(shake.t / 70) % 2 ? 1 : -1) * a;
    }
    if (hop) dy = -Math.round(Math.sin(Math.PI * Math.min(1, hop.t / hop.dur)) * hop.h);
    return { dx, dy };
  }

  function drawSprite(img, dx, dy, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, ox + dx * u, oy + dy * u, S * u, S * u);
    ctx.globalAlpha = 1;
  }

  // Saksının üstündeki yüz. Saksı her türde aynı yerde olduğu için koordinatlar sabit.
  const FACES = {
    happy: { ink: [[19, 39], [20, 38], [21, 39], [26, 39], [27, 38], [28, 39], [22, 41], [23, 42], [24, 42], [25, 41]], pink: [[18, 41], [29, 41]] },
    worried: { ink: [[20, 38], [20, 39], [27, 38], [27, 39], [19, 37], [28, 37], [22, 42], [23, 41], [24, 42], [25, 41]], blue: [[30, 37], [30, 38]] },
    sad: { ink: [[19, 38], [20, 38], [21, 38], [26, 38], [27, 38], [28, 38], [22, 42], [23, 41], [24, 41], [25, 42]] },
  };
  function faceNow(now) {
    if (hovered && !shown.wilted) return 'happy';
    if (shown.wilted) return 'sad';
    if (state.mode === 'dikkat') return 'worried';
    if (now < happyUntil) return 'happy';
    return null;
  }
  function drawFace(kind, dx, dy) {
    const f = FACES[kind];
    for (const [x, y] of f.ink) px(x + dx, y + dy, 1, 1, INK);
    for (const [x, y] of f.pink || []) px(x + dx, y + dy, 1, 1, '#ff8fc0');
    for (const [x, y] of f.blue || []) px(x + dx, y + dy, 1, 1, y === 37 ? '#a8dcff' : '#3f8fff');
    if (kind === 'sad' && tear) {
      // gözün altından süzülen gözyaşı
      const ty = 39 + Math.min(4, Math.floor(tear.t / 160));
      px(20 + dx, ty + dy, 1, 1, '#a8dcff');
      if (ty > 39) px(20 + dx, ty - 1 + dy, 1, 1, '#3f8fff');
    }
  }

  // Konuşma balonu: "!" (dikkat dağıldı) ya da kırık kalp (soldu).
  const BUBBLE_FRAME = ['.kkkkkkk.', 'kwwwwwwwk', 'kwwwwwwwk', 'kwwwwwwwk', 'kwwwwwwwk', 'kwwwwwwwk', 'kwwwwwwwk', 'kwwwwwwwk', '.kkkkkkk.', '.kwk.....', '.kk......'];
  const BUBBLE_ICON = {
    '!': ['...r...', '..rrr..', '..rrr..', '...r...', '.......', '...r...', '.......'],
    kirik: ['.......', '.rr.rr.', 'rrrkrrr', 'rrrrkrr', '.rrkrr.', '..rkr..', '...r...'],
  };
  const BCOL = { k: INK, w: '#ffffff', r: '#ff3b4e' };
  function drawBubble(now, sp, dy) {
    const age = now - bubble.born;
    const pop = age < 90 ? 2 : age < 180 ? -1 : 0; // küçük bir zıplamayla belirir
    const left = Math.min(sp.right + 1, S + 4);
    const top = Math.max(-Math.floor(oy / u) + 1, Math.min(sp.top, PLANT_MAX_Y - 8) - 12) + pop + dy;
    BUBBLE_FRAME.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && px(left + x, top + y, 1, 1, BCOL[c])));
    const blink = bubble.kind === '!' && Math.floor(age / 260) % 2 === 1;
    BUBBLE_ICON[bubble.kind].forEach((row, y) =>
      [...row].forEach((c, x) => c !== '.' && px(left + 1 + x, top + 1 + y, 1, 1, blink && c === 'r' ? '#ff9aa3' : BCOL[c]))
    );
  }

  // Çubuk, aşamanın sağlıklı ve solgun hâlinden uzun olanının üstünde durur; solarken yerinden oynamaz.
  function drawBar(stage, dy) {
    const w = 18;
    const x = S / 2 - w / 2 + 2;
    const top = Math.min(healthy[stage].top, wilted[stage].top);
    const y = Math.max(-Math.floor(oy / u) + 2, top - 6) + dy;
    const h = state.health;
    const color = h > 60 ? ['#39d353', '#8dff8a', '#1f9e3a'] : h >= 40 ? ['#ffd43b', '#ffe98a', '#e0a800'] : ['#ff5f6e', '#ff9aa3', '#c93a4a'];
    px(x - 1, y - 1, w + 2, 5, INK);
    px(x, y, w, 3, '#3f1a6b');
    const fill = Math.round((w * h) / 100);
    if (fill > 0) {
      px(x, y, fill, 3, color[0]);
      px(x, y, fill, 1, color[1]);
      px(x, y + 2, fill, 1, color[2]);
    }
    // solda küçük kalp
    const hx = x - 7;
    const hy = y - 1;
    const HEART = [[1, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]];
    for (const [a, b] of HEART)
      for (const [ax, ay] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) px(hx + a + ax, hy + b + ay, 1, 1, INK);
    for (const [a, b] of HEART) px(hx + a, hy + b, 1, 1, '#ff5fa8');
    px(hx + 1, hy + 1, 1, 1, '#ffa3cf');
  }

  function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    const { dx, dy } = easeOffset();
    const to = spriteOf(shown);
    if (fade) {
      const p = Math.min(1, fade.t / fade.dur);
      drawSprite(fade.fromSprite.img, dx, dy, 1 - p);
      drawSprite(to.img, dx, dy, p);
    } else {
      drawSprite(to.img, dx, dy);
    }
    if (flash) {
      const p = Math.min(1, flash.t / flash.dur);
      drawSprite(to.white, dx, dy, 0.9 * (1 - p) * (1 - p));
    }
    if (redFlash) {
      // iki kez kırmızı nabız
      const p = redFlash.t / redFlash.dur;
      const pulse = Math.max(0, Math.sin(p * Math.PI * 2));
      drawSprite((fade ? fade.fromSprite : to).red, dx, dy, 0.55 * pulse * (1 - p * 0.5));
    }
    const face = faceNow(now);
    if (face) drawFace(face, dx, dy);
    if (bubble && now < bubble.until) drawBubble(now, to, dy);
    // Menü açıkken can zaten panelde görünüyor.
    if (!panelOpen && (hovered || held || state.mode === 'dikkat' || now < barUntil)) drawBar(shown.stage, dy);
    particles.draw(ctx, ox, oy, u);
  }

  // ---- döngü ----
  let last = performance.now();
  let lastFace = null;
  function frame(now) {
    const dt = Math.min(now - last, 100);
    last = now;
    updateHover();
    for (const name of ['fade', 'shake', 'hop', 'flash', 'redFlash']) {
      const a = { fade, shake, hop, flash, redFlash }[name];
      if (!a) continue;
      a.t += dt;
      if (a.t >= a.dur) {
        if (name === 'fade') fade = null;
        if (name === 'shake') shake = null;
        if (name === 'hop') hop = null;
        if (name === 'flash') flash = null;
        if (name === 'redFlash') redFlash = null;
      }
    }
    if (bubble && now >= bubble.until) {
      bubble = null;
      dirty = true;
    }
    if (hovered && !held) {
      heartWait -= dt;
      if (heartWait <= 0) {
        heartWait = rand(220, 380);
        const sp = spriteOf(shown);
        const side = Math.random();
        const top = Math.min(sp.top, PLANT_MAX_Y - 6);
        if (side < 0.35) particles.heart(sp.left - rand(4, 7), rand(top, PLANT_MAX_Y + 2));
        else if (side < 0.7) particles.heart(sp.right + rand(1, 3), rand(top, PLANT_MAX_Y + 2));
        else particles.heart(rand(sp.left, sp.right - 4), top - rand(5, 8));
      }
    } else heartWait = 0;
    // Dikkat dağıtıcıdayken ara ara ürperir, "!" yanıp söner ve bir yaprak düşürür.
    if (state.mode === 'dikkat') {
      worryWait -= dt;
      if (worryWait <= 0) {
        worryWait = rand(2200, 3200);
        shake = start(300, { amp: 1 });
        if (!shown.wilted) showBubble('!', 1100);
        const sp = spriteOf(shown);
        if (sp.plant.length > 4) {
          const [x, y] = randomPlantPixel(sp);
          particles.leaf(x, y, shown.wilted ? C.leafDead : C.leafDry, BOTTOM - rand(0, 2));
        }
      }
    }
    // Solgunken arada bir gözyaşı süzülür.
    if (shown.wilted) {
      if (tear) {
        tear.t += dt;
        if (tear.t > 900) tear = null;
      } else {
        tearWait -= dt;
        if (tearWait <= 0) {
          tearWait = rand(3500, 6000);
          tear = { t: 0 };
        }
      }
    } else tear = null;
    particles.update(dt);
    const face = faceNow(now);
    if (face !== lastFace) {
      lastFace = face;
      dirty = true;
    }
    const animating =
      fade || shake || hop || flash || redFlash || bubble || tear || particles.active || hovered || held || state.mode === 'dikkat' || now < barUntil + 100;
    if (dirty || animating) {
      draw(now);
      dirty = false;
    }
    requestAnimationFrame(frame);
  }

  window.bitki.onState(onState);
  window.bitki.onEffect(onEffect);
  window.bitki.onCursor((p) => (cursor = p));
  window.bitki.onHeld((on) => {
    held = on;
    dirty = true;
  });
  window.bitki.onPanelOpen((on) => {
    panelOpen = on;
    dirty = true;
  });
  window.addEventListener('resize', layout);
  // Otomatik test için anlık görünüm bilgisi.
  window.__bitkiDebug = () => ({ face: faceNow(performance.now()), bubble: bubble && bubble.kind, dir: set.dir, stage: shown.stage, wilted: shown.wilted, sound: lastSound });
  layout();
  requestAnimationFrame(frame);
})();
