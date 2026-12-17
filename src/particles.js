// Bitkinin etrafındaki küçük pixel parçacıklar: kalpler, parıltılar, yapraklar, su damlaları.
// Konumlar sprite pikseli cinsinden (bitki karesinin sol üstü 0,0). Çizerken piksel ızgarasına oturur.
(function () {
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // [x, y, renkSırası]: renkSırası 0 ana renk, 1 açık ton
  const SHAPES = {
    heart: [[1, 0, 0], [3, 0, 0], [0, 1, 0], [1, 1, 1], [2, 1, 0], [3, 1, 0], [4, 1, 0], [1, 2, 0], [2, 2, 0], [3, 2, 0], [2, 3, 0]],
    spark: [[0, -1, 1], [-1, 0, 1], [0, 0, 0], [1, 0, 1], [0, 1, 1]],
    dot: [[0, 0, 0]],
    leafR: [[0, 0, 0], [1, 0, 1], [1, -1, 1]],
    leafL: [[0, 0, 0], [1, 0, 1], [0, -1, 1]],
    drop: [[0, 0, 1], [0, 1, 0], [-1, 2, 0], [0, 2, 0], [1, 2, 0]],
  };

  const COLORS = {
    heart: ['#ff5fa8', '#ffa3cf'],
    sparkGreen: ['#8dff8a', '#39d353'],
    sparkGold: ['#ffffff', '#ffd43b'],
    leaf: ['#3fbf4f', '#7ee87a'],
    leafDry: ['#a8963f', '#cdbd62'],
    leafDead: ['#7d6a2b', '#a8963f'],
    drop: ['#3f8fff', '#a8dcff'],
    soil: ['#5a3a26', '#3a2418'],
  };

  class Particles {
    constructor() {
      this.list = [];
    }

    get active() {
      return this.list.length > 0;
    }

    // delay: ms sonra görünür
    add(p) {
      this.list.push({
        vx: 0, vy: 0, g: 0, maxFall: Infinity, sway: 0, swayF: 0, delay: 0, land: Infinity,
        ...p,
        age: -(p.delay || 0),
        x0: p.x,
      });
    }

    heart(x, y) {
      this.add({ kind: 'heart', x, y, vy: rand(-12, -8), sway: rand(1, 2.5) * pick([-1, 1]), swayF: rand(5, 8), life: rand(900, 1400), colors: COLORS.heart });
    }

    spark(x, y, colors = COLORS.sparkGold, opts = {}) {
      this.add({ kind: 'spark', x, y, life: rand(500, 900), colors, ...opts });
    }

    burst(cx, cy, n, colors, speed = 26, delay = 0) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(speed * 0.4, speed);
        this.spark(cx, cy, colors, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, g: 20, delay: delay + rand(0, 120) });
      }
    }

    leaf(x, y, colors, land, opts = {}) {
      this.add({
        kind: 'leaf', x, y, colors, land,
        vx: rand(-4, 4), vy: rand(-4, 2), g: 30, maxFall: rand(9, 14),
        sway: rand(2, 4), swayF: rand(4, 7),
        life: rand(2200, 3200),
        ...opts,
      });
    }

    drop(x, y, land, delay) {
      this.add({ kind: 'drop', x, y, colors: COLORS.drop, vy: 20, g: 160, land, life: 2000, delay, dieOnLand: true });
    }

    dust(x, y, dir) {
      this.add({ kind: 'dust', x, y, colors: COLORS.soil, vx: dir * rand(8, 18), vy: rand(-10, -4), g: 60, land: y, life: rand(400, 650) });
    }

    update(dt) {
      const s = dt / 1000;
      for (const p of this.list) {
        p.age += dt;
        if (p.age < 0) continue;
        if (p.landed) continue;
        p.vy = Math.min(p.vy + p.g * s, p.maxFall);
        p.x0 += p.vx * s;
        p.y += p.vy * s;
        if (p.y >= p.land) {
          p.y = p.land;
          if (p.dieOnLand) p.age = p.life;
          p.landed = true;
          // Yere düşen yaprak biraz daha görünür kalıp söner.
          p.age = Math.max(p.age, p.life - 700);
        }
      }
      this.list = this.list.filter((p) => p.age < p.life);
    }

    draw(ctx, ox, oy, u) {
      for (const p of this.list) {
        if (p.age < 0) continue;
        const t = p.age / p.life;
        const wave = p.landed ? 0 : Math.sin((p.age / 1000) * p.swayF);
        const x = p.x0 + wave * p.sway;
        let shape;
        if (p.kind === 'spark') shape = t < 0.45 ? SHAPES.spark : SHAPES.dot;
        else if (p.kind === 'leaf') shape = wave >= 0 ? SHAPES.leafR : SHAPES.leafL;
        else if (p.kind === 'dust') shape = SHAPES.dot;
        else shape = SHAPES[p.kind];
        ctx.globalAlpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
        // parıltı yanıp söner
        const flip = p.kind === 'spark' && Math.floor(p.age / 90) % 2 === 1;
        const bx = Math.round(x);
        const by = Math.round(p.y);
        for (const [dx, dy, c] of shape) {
          ctx.fillStyle = p.colors[flip ? 1 - c : c];
          ctx.fillRect(ox + (bx + dx) * u, oy + (by + dy) * u, u, u);
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  window.Particles = Particles;
  window.PARTICLE_COLORS = COLORS;
})();
