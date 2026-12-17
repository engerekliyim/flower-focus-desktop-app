// Bitkinin üstündeki menü: canı, odağı ve o anki durumu gösterir; düğmeler ana sürece eylem yollar.
// Alt sayfalar: Hikâye (istatistik), Yeni saksı (tür seçimi), Ayarlar, Listeler, Geliştirici.
(function () {
  const $ = (id) => document.getElementById(id);
  const field = (name) => document.querySelector(`[data-field="${name}"]`);
  const button = (action) => document.querySelector(`[data-action="${action}"]`);
  const dpr = () => window.devicePixelRatio || 1;
  const INK = '#1b1024';
  const SPRITES = ['1_tohum', '2_filiz', '3_fide', '4_tomurcuk', '5_cicek'];

  // ---- pixel ikonlar: 9x9, her harf bir renk (k = koyu çizgi) ----
  const ICONS = {
    drop: [{ a: '#3f8fff', l: '#a8dcff', d: '#2a5fcc' }, ['....k....', '...kak...', '...kak...', '..kalak..', '.kalaaak.', '.klaaaak.', '.kaaaadk.', '..kaddk..', '...kkk...']],
    pause: [{ a: '#f4ecff', d: '#b9a3d9' }, ['.........', '.kkk.kkk.', '.kak.kak.', '.kak.kak.', '.kak.kak.', '.kak.kak.', '.kdk.kdk.', '.kkk.kkk.', '.........']],
    play: [{ a: '#39d353', l: '#8dff8a', d: '#1f9e3a' }, ['.kk......', '.klk.....', '.klak....', '.kaaak...', '.kaaaak..', '.kaaak...', '.kadk....', '.kdk.....', '.kk......']],
    book: [{ a: '#ff5fa8', l: '#ffa3cf', d: '#c93a7f', w: '#f4ecff' }, ['.kkkkkkk.', '.klllaak.', '.kawwwak.', '.kaaaaak.', '.kawwwak.', '.kaaaaak.', '.kawwaak.', '.kdddddk.', '.kkkkkkk.']],
    pot: [{ g: '#39d353', l: '#8dff8a', p: '#7f45bf', P: '#a070dc', d: '#5b2a91', s: '#7ee87a' }, ['..s...s..', '...s.s...', '....s....', 'kkkkkkkkk', 'kllgggggk', 'kkkkkkkkk', '.kPpppdk.', '.kPpppdk.', '..kkkkk..']],
    gear: [{ a: '#c9b3e6', l: '#f4ecff', d: '#8a7f99' }, ['...kkk...', '.kkalakk.', '.kaaaaak.', 'kaakkkaak', 'kalk.kadk', 'kaakkkadk', '.kaaaddk.', '.kkadakk.', '...kkk...']],
    wrench: [{ a: '#ffd43b', l: '#ffe98a', d: '#e0a800' }, ['.....kkk.', '....klak.', '....kak..', '...kaak..', '..kaadk..', '.kadk....', 'kadk.....', 'kdk......', '.k.......']],
    back: [{ a: '#f4ecff', d: '#b9a3d9' }, ['.........', '....kk...', '...kak...', '..kaak...', '.kaaak...', '..kdak...', '...kdk...', '....kk...', '.........']],
    up: [{ a: '#39d353', l: '#8dff8a', d: '#1f9e3a' }, ['....k....', '...klk...', '..klaak..', '.klaaaak.', 'kkkaaakkk', '..kaaak..', '..kaaak..', '..kaddk..', '..kkkkk..']],
    leaf: [{ a: '#3fbf4f', l: '#7ee87a', d: '#278f3a' }, ['.....kkkk', '...kklllk', '..klllaak', '.klaaaadk', '.kaaaadk.', '.kaaddk..', '.kaddk...', 'kkkkk....', 'k........']],
    phone: [{ a: '#ff5f6e', l: '#ff9aa3', w: '#f4ecff', d: '#b8303f' }, ['..kkkkk..', '..kdddk..', '..kwwwk..', '..kwlwk..', '..kwwwk..', '..kwwwk..', '..kdddk..', '..kdadk..', '..kkkkk..']],
    broken: [{ a: '#ff5fa8', l: '#ffa3cf', d: '#c93a7f' }, ['.........', '.kk.kk...', 'klakaak..', 'kaakdaak.', 'kaadkaak.', '.kakaak..', '..kdak...', '...kk....', '.........']],
    heart: [{ a: '#ff5fa8', l: '#ffa3cf' }, ['.........', '.kk...kk.', 'kllk.kaak', 'klaakaaak', 'kaaaaaaak', '.kaaaaak.', '..kaaak..', '...kak...', '....k....']],
    seed: [{ a: '#d9b26f', d: '#a8803f', g: '#7ee87a' }, ['....g....', '...g.g...', '....g....', '...kkk...', '..kaaak..', '.kaaaadk.', '.kaaaddk.', '..kaddk..', '...kkk...']],
    list: [{ a: '#f4ecff', g: '#39d353' }, ['.........', 'kkk.kkkkk', 'kgk.kaaak', 'kkk.kkkkk', '.........', 'kkk.kkkkk', 'kgk.kaaak', 'kkk.kkkkk', '.........']],
    sound: [{ a: '#f4ecff', d: '#b9a3d9', g: '#8dff8a' }, ['....k....', '...kak.g.', 'kkkaak..g', 'kaaaak.g.', 'kaaaak..g', 'kdddak.g.', 'kkkdak...', '...kdk...', '....k....']],
    mute: [{ a: '#b9a3d9', d: '#8a7f99', r: '#ff5f6e' }, ['....k....', '...kak...', 'kkkaak...', 'kaaaak.r.', 'kaaaak..r', 'kdddak.r.', 'kkkdak...', '...kdk...', '....k....']],
    size: [{ a: '#8dff8a', d: '#1f9e3a' }, ['kkkk.....', 'kaak.....', 'kak......', 'kk.k.....', '....k....', '.....k.kk', '......kak', '.....kaak', '.....kkkk']],
    'power-on': [{ a: '#8dff8a' }, ['....a....', '..a.a.a..', '.a..a..a.', 'a...a...a', 'a.......a', 'a.......a', '.a.....a.', '..aaaaa..', '.........']],
    power: [{ a: '#ffffff' }, ['....a....', '..a.a.a..', '.a..a..a.', 'a...a...a', 'a.......a', 'a.......a', '.a.....a.', '..aaaaa..', '.........']],
    file: [{ w: '#f4ecff', d: '#b9a3d9' }, ['kkkkkk...', 'kwwwwkk..', 'kwkkwkdk.', 'kwwwwwwk.', 'kwkkkkwk.', 'kwwwwwwk.', 'kwkkkkwk.', 'kwwwwwwk.', 'kkkkkkkk.']],
    folder: [{ a: '#ffd43b', l: '#ffe98a', d: '#e0a800' }, ['.........', 'kkkk.....', 'kaaakkkkk', 'kllllllak', 'kaaaaaaak', 'kaaaaaaak', 'kaaaaaaak', 'kdddddddk', 'kkkkkkkkk']],
    plus: [{ a: '#8dff8a', d: '#39d353' }, ['.........', '...kkk...', '...kak...', '.kkkakkk.', '.kaaaaak.', '.kkkakkk.', '...kak...', '...kkk...', '.........']],
  };

  function iconCanvas(name) {
    const [pal, rows] = ICONS[name] || ICONS.plus;
    const d = dpr();
    const k = Math.max(1, Math.round(2 * d)); // bir ikon pikseli
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(18 * d);
    const x = c.getContext('2d');
    const off = Math.floor((c.width - 9 * k) / 2);
    rows.forEach((row, yy) =>
      [...row].forEach((ch, xx) => {
        if (ch === '.') return;
        x.fillStyle = ch === 'k' ? INK : pal[ch];
        x.fillRect(off + xx * k, off + yy * k, k, k);
      })
    );
    return c;
  }

  function paintIcons(root = document) {
    root.querySelectorAll('i.ico[data-icon]').forEach((el) => {
      if (el.dataset.painted === el.dataset.icon) return;
      el.replaceChildren(iconCanvas(el.dataset.icon));
      el.dataset.painted = el.dataset.icon;
    });
  }

  // ---- sprite önizlemeleri (portre, tür kartları, bahçe) ----
  const cache = new Map();
  function loadSprite(path) {
    if (!cache.has(path)) {
      cache.set(
        path,
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = `../assets/sprites/${path}.png`;
        })
      );
    }
    return cache.get(path);
  }

  // Sprite'ı tam sayı katıyla, bulanıklaşmadan çizer. bottomRow: tuvalin altına oturacak sprite satırı.
  // cw, ch: tuvalin css boyu (sayfa gizliyken ölçülemediği için elle verilir).
  async function paintSprite(canvas, path, cw, ch, scale, bottomRow = null) {
    const key = `${path}@${scale}@${bottomRow}@${dpr()}`;
    if (canvas.dataset.key === key) return;
    canvas.dataset.key = key;
    const img = await loadSprite(path);
    if (!img || canvas.dataset.key !== key) return;
    const d = dpr();
    canvas.width = Math.round(cw * d);
    canvas.height = Math.round(ch * d);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const k = Math.max(1, Math.round(scale * d));
    const x = Math.round((canvas.width - 48 * k) / 2);
    const y = bottomRow === null ? Math.round((canvas.height - 48 * k) / 2) : canvas.height - (bottomRow + 1) * k;
    ctx.drawImage(img, x, y, 48 * k, 48 * k);
  }

  const spritePath = (dir, stage, wilted) => `${dir}${SPRITES[stage]}${wilted ? '_solgun' : ''}`;

  // ---- pixel kalpler: 10 kalp, her biri 10 can, koyu çizgili ----
  const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  const hearts = $('hearts');
  const hctx = hearts.getContext('2d');
  function drawHearts(health, wilted) {
    const d = dpr();
    const U = 2;
    hearts.width = Math.round(162 * d);
    hearts.height = Math.round(16 * d);
    hctx.setTransform(d, 0, 0, d, 0, 0);
    hctx.clearRect(0, 0, 162, 16);
    const col = wilted ? ['#b98a9e', '#d6b3c2', '#8a6072'] : ['#ff5fa8', '#ffa3cf', '#c93a7f'];
    for (let i = 0; i < 10; i++) {
      const ox = i * 16 + U;
      const oy = U;
      const fill = Math.max(0, Math.min(1, (health - i * 10) / 10));
      const filledCols = fill >= 1 ? 7 : fill >= 0.5 ? 4 : 0; // tam, yarım ya da boş
      // çizgi
      hctx.fillStyle = INK;
      HEART.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if (c !== 'X') return;
          hctx.fillRect(ox + (x - 1) * U, oy + y * U, U * 3, U);
          hctx.fillRect(ox + x * U, oy + (y - 1) * U, U, U * 3);
        })
      );
      HEART.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if (c !== 'X') return;
          const on = x < filledCols;
          let color = '#3f1a6b';
          if (on) color = x === 1 && y === 1 ? col[1] : y >= 3 && x >= 4 ? col[2] : col[0];
          hctx.fillStyle = color;
          hctx.fillRect(ox + x * U, oy + y * U, U, U);
        })
      );
    }
  }

  // ---- bölmeli odak çubuğu ----
  const SEGS = 15;
  const seg = $('seg');
  seg.replaceChildren(...Array.from({ length: SEGS }, () => document.createElement('i')));
  function drawSegs(progress) {
    const f = progress * SEGS;
    [...seg.children].forEach((el, i) => {
      el.className = i < Math.floor(f) ? 'on' : i === Math.floor(f) && f % 1 > 0.05 ? 'part' : '';
    });
  }

  // ---- render ----
  let state = null;
  let pending = null; // onay bekleyen tür

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function renderHead(s) {
    $('species').textContent = s.speciesName.toLocaleUpperCase('tr');
    $('stage-name').textContent = s.stageName;
    $('wilted').hidden = !s.wilted;
    $('pips').replaceChildren(
      ...[0, 1, 2, 3, 4].map((i) => el('i', i < s.stage ? 'done' : i === s.stage ? 'now' : ''))
    );
    paintSprite($('portrait'), spritePath(s.spriteDir, s.stage, s.wilted), 54, 54, 1);
  }

  function renderStory(st, s) {
    $('story-day').textContent = `${st.day}. GÜN`;
    $('story-sub').textContent = s.speciesName;
    $('story-focus').textContent = st.focus;
    $('story-distract').textContent = st.distract;
    $('story-wilts').textContent = st.wilts;
    $('story-waters').textContent = st.waters;
    $('timeline').replaceChildren(
      ...st.stages.map((x, i) => {
        const li = el('li', x.day ? (i === s.stage ? 'done now' : 'done') : '');
        li.append(el('i'), el('span', '', x.name), el('span', 'when', x.day ? `${x.day}. gün` : '—'));
        return li;
      })
    );
    const row = $('garden-row');
    if (!st.garden.length) row.replaceChildren(el('span', '', 'Henüz çiçek açan yok'));
    else {
      row.replaceChildren(
        ...st.garden.map((g) => {
          const c = el('canvas');
          c.title = `${g.name} · ${g.days} gün · ${g.focus}`;
          paintSprite(c, spritePath(g.dir, 4, false), 48, 48, 1);
          return c;
        })
      );
    }
  }

  function renderGarden(s) {
    $('garden-hint').textContent = s.finished
      ? 'Bitkin tam çiçekte! Yeni saksıya geçince bahçene taşınır.'
      : s.fresh
        ? 'Hangi bitkiyi yetiştirmek istersin?'
        : 'Şimdiki bitki büyüyor. Yeni saksı onu sıfırlar.';
    const cards = $('cards');
    if (cards.children.length !== s.speciesList.length) {
      cards.replaceChildren(
        ...s.speciesList.map((sp) => {
          const b = el('button', 'card');
          b.dataset.species = sp.id;
          const c = el('canvas');
          b.append(c, el('span', 'name', sp.name));
          b.addEventListener('click', () => pickSpecies(sp.id));
          return b;
        })
      );
    }
    [...cards.children].forEach((b, i) => {
      const sp = s.speciesList[i];
      const current = sp.id === s.species;
      b.classList.toggle('current', current);
      b.classList.toggle('pending', pending === sp.id);
      b.disabled = current && !s.finished;
      let badge = b.querySelector('.badge');
      if (current && !badge) b.append((badge = el('span', 'badge', 'ŞİMDİKİ')));
      if (!current && badge) badge.remove();
      paintSprite(b.querySelector('canvas'), spritePath(sp.dir, 4, false), 96, 72, 2, 36);
    });
    $('confirm').hidden = !pending;
  }

  function pickSpecies(id) {
    if (!state) return;
    if (state.finished || state.fresh) {
      window.panel.act('new-pot', id);
      showView('main');
      return;
    }
    if (id === state.species) return;
    pending = pending === id ? null : id;
    renderGarden(state);
    reportSize();
  }

  function chip(text, onRemove, hot) {
    const c = el('span', hot ? 'chip hot' : 'chip');
    c.append(el('span', '', text));
    const x = el('button', '', 'x');
    x.title = 'Listeden çıkar';
    x.addEventListener('click', onRemove);
    c.append(x);
    return c;
  }

  function renderLists(s) {
    const work = s.lists.work;
    const front = s.frontApp.toLowerCase();
    $('work-chips').replaceChildren(
      ...(work.length
        ? work.map((name) =>
            chip(name.replace(/\.exe$/i, ''), () => window.panel.act('remove-work-app', name), name.toLowerCase().replace(/\.exe$/, '') === front)
          )
        : [el('span', 'empty', 'Liste boş')])
    );
    const add = $('add-front');
    add.disabled = !s.frontApp || s.frontInWork;
    $('add-front-text').textContent = !s.frontApp ? 'Öndeki uygulama yok' : s.frontInWork ? `${s.frontApp} zaten listede` : `Ekle: ${s.frontApp}`;
    const dist = s.lists.distract;
    $('distract-chips').replaceChildren(
      ...(dist.length ? dist.map((w) => chip(w, () => window.panel.act('remove-distraction', w))) : [el('span', 'empty', 'Liste boş')])
    );
  }

  function render(s) {
    state = s;
    renderHead(s);

    drawHearts(s.health, s.wilted);
    $('health').textContent = s.health;
    drawSegs(s.progress);
    $('focus').textContent = s.focusText;
    $('next').textContent = s.nextText;
    $('mode-dot').dataset.mode = s.mode;
    $('status').dataset.mode = s.mode;
    $('mode').textContent = s.modeText;

    button('water').disabled = !s.canWater;
    field('water').textContent = s.waterText;
    field('pause').textContent = s.paused ? 'Devam et' : 'Duraklat';
    field('pause-cap').textContent = s.paused ? 'Sayaç durdu' : 'Sayaç açık';
    const pauseIco = document.querySelector('[data-field-icon="pause"]');
    pauseIco.dataset.icon = s.paused ? 'play' : 'pause';
    button('pause').classList.toggle('on', s.paused);
    field('day').textContent = `${s.story.day}. gün`;
    field('dev').textContent = s.devMode ? 'Açık' : 'Kapalı';
    field('dev-mode').textContent = s.devMode ? `1 dk = ${s.devSpeed}` : 'Kapalı';
    button('dev-toggle').classList.toggle('on', s.devMode);
    button('dev-toggle').disabled = s.devLocked;
    document.querySelectorAll('[data-dev]').forEach((b) => (b.disabled = !s.devMode));

    field('scale').textContent = s.scaleLabel;
    field('sound').textContent = s.soundText;
    button('sound').classList.toggle('on', s.sound);
    button('sound').querySelector('.ico').dataset.icon = s.sound ? 'sound' : 'mute';
    $('autostart').hidden = s.autostart === null;
    $('mac-perm').hidden = s.macTitles !== false; // yalnızca macOS'ta izin yokken
    field('autostart').textContent = s.autostart ? 'Açık' : 'Kapalı';
    $('autostart').classList.toggle('on', !!s.autostart);

    renderStory(s.story, s);
    renderGarden(s);
    renderLists(s);
    paintIcons();
    reportSize();
  }

  let lastSize = '';
  function reportSize() {
    // offsetHeight dönüşümleri (açılış animasyonu) saymaz
    const w = $('wrap');
    const size = { width: w.offsetWidth, height: w.offsetHeight };
    const key = `${size.width}x${size.height}`;
    if (key === lastSize) return;
    lastSize = key;
    window.panel.reportSize(size);
  }

  function showView(name) {
    if (name !== 'garden') pending = null;
    $('body').dataset.view = name;
    document.querySelectorAll('.view[data-view]').forEach((v) => {
      v.hidden = v.dataset.view !== name;
    });
    if (state) renderGarden(state);
    reportSize();
  }

  document.querySelectorAll('button[data-action]').forEach((b) => {
    b.addEventListener('click', () => window.panel.act(b.dataset.action));
  });
  document.querySelectorAll('button[data-view-open]').forEach((b) => {
    b.addEventListener('click', () => showView(b.dataset.viewOpen));
  });
  $('confirm-yes').addEventListener('click', () => {
    if (!pending) return;
    window.panel.act('new-pot', pending);
    showView('main');
  });
  $('confirm-no').addEventListener('click', () => {
    pending = null;
    if (state) renderGarden(state);
    reportSize();
  });
  $('distract-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('distract-input');
    if (input.value.trim()) window.panel.act('add-distraction', input.value);
    input.value = '';
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.panel.act('close');
  });

  window.panel.onState(render);
  window.panel.onTail((x) => document.documentElement.style.setProperty('--tail-x', `${Math.round(x)}px`));
  // Her açılış ana sayfadan başlasın.
  window.panel.onReset(() => {
    $('distract-input').value = '';
    showView('main');
  });
  window.panel.onShown(() => {
    const p = $('panel');
    p.classList.remove('pop');
    void p.offsetWidth;
    p.classList.add('pop');
  });
  paintIcons();
  document.fonts.ready.then(() => window.panel.getState().then(render));
})();
