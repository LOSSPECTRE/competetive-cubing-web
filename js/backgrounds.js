/*
 * backgrounds.js — animated canvas backdrops behind the pages, and the picker UI.
 *
 * On the Timer page the scene is staged around the time (the black hole sits
 * behind it, the moon passes above it) and scrolls away with it. Other pages
 * get the same scene as a fixed backdrop, if "every page" is on.
 *
 * Every scene is drawn procedurally (no image files):
 *   build(w, h, s, rand, opts, ctx) → state   (device pixels; s = pixel ratio)
 *   draw(ctx, state, t)                       (t = seconds since build)
 * Static layers are painted once into offscreen canvases; each frame only
 * composites them plus the moving pieces, at most 30 times a second.
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const reduceMotion = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- helpers ---------- */
  function mulberry(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gauss = (R) => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(TAU * R());
  const mod = (a, n) => ((a % n) + n) % n;
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function fillV(g, w, h, stops) {
    const lg = g.createLinearGradient(0, 0, 0, h);
    for (const [o, c] of stops) lg.addColorStop(o, c);
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
  }
  /** Soft radial glow, optionally squashed (sx, sy) and rotated. */
  function glow(g, x, y, r, rgb, a, sx, sy, rot) {
    g.save();
    g.translate(x, y);
    if (rot) g.rotate(rot);
    if (sx != null) g.scale(sx, sy);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.35, `rgba(${rgb},${a * 0.45})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.restore();
  }
  /** Draw a sprite centred at (x, y), rotated and faded. */
  function spin(g, img, x, y, size, ang, alpha) {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.globalAlpha = alpha;
    g.drawImage(img, -size / 2, -size / 2, size, size);
    g.restore();
  }

  const STAR_RGB = ['255,255,255', '255,255,255', '255,255,255', '214,226,255', '190,208,255', '255,238,214', '255,222,196'];
  const pickRGB = (R) => STAR_RGB[(R() * STAR_RGB.length) | 0];

  function stars(g, w, h, n, R, o) {
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h;
      if (o.keep && !o.keep(x, y)) continue;
      const r = (0.35 + Math.pow(R(), 4) * o.max) * o.s;
      const a = (0.3 + 0.7 * R()) * o.alpha;
      const c = pickRGB(R);
      if (r > 1.15 * o.s) glow(g, x, y, r * 5, c, a * 0.3);
      g.fillStyle = `rgba(${c},${a.toFixed(3)})`;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
  }
  function makeTwinkles(w, h, n, R, s, keep) {
    const out = [];
    for (let i = 0; i < n * 4 && out.length < n; i++) {
      const x = R() * w, y = R() * h;
      if (keep && !keep(x, y)) continue;
      out.push({ x, y, r: (0.7 + R() * 1.1) * s, ph: R() * TAU, sp: 0.6 + R() * 1.8, c: pickRGB(R) });
    }
    return out;
  }
  function drawTwinkles(g, list, t, dx, w, s) {
    for (const p of list) {
      const k = 0.5 + 0.5 * Math.sin(t * p.sp + p.ph);
      const a = 0.12 + 0.88 * k * k;
      const x = dx ? mod(p.x - dx, w) : p.x;
      g.fillStyle = `rgba(${p.c},${a.toFixed(3)})`;
      g.beginPath();
      g.arc(x, p.y, p.r, 0, TAU);
      g.fill();
      if (k > 0.82 && p.r > 1.1 * s) {
        // a brief cross-shaped glint at the peak of the twinkle
        const ga = ((k - 0.82) * 4).toFixed(3), L = p.r * 4.5, lw = 0.6 * s;
        g.fillStyle = `rgba(${p.c},${ga})`;
        g.fillRect(x - L, p.y - lw / 2, L * 2, lw);
        g.fillRect(x - lw / 2, p.y - L, lw, L * 2);
      }
    }
  }
  /** Pre-rendered glowing star sprites, one per colour. */
  function starSprites() {
    return STAR_RGB.slice(2).map((rgb) => {
      const c = mk(32, 32), g = c.getContext('2d');
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, `rgba(${rgb},1)`);
      gr.addColorStop(0.1, `rgba(${rgb},0.9)`);
      gr.addColorStop(0.22, `rgba(${rgb},0.22)`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, 32, 32);
      return c;
    });
  }
  function driftStars(n, w, h, s, R, max, alpha, v) {
    const list = [];
    for (let i = 0; i < n; i++) {
      list.push({ x: R() * w, y: R() * h, r: (0.4 + Math.pow(R(), 3) * max) * s, a: (0.35 + 0.65 * R()) * alpha, k: (R() * 5) | 0 });
    }
    return { list, v };
  }
  /** Every so often a shooting star streaks across the top half (state lives in st.shot / st.next). */
  function shootingStar(g, st, t, gap, spread) {
    if (!st.shot && t > st.next) {
      const R = st.R, ang = 0.25 + R() * 0.35, dir = R() < 0.5 ? 1 : -1;
      st.shot = {
        x: st.w * (0.15 + R() * 0.7), y: st.h * R() * 0.45,
        dx: Math.cos(ang) * dir, dy: Math.sin(ang),
        len: (120 + R() * 140) * st.s, dist: (280 + R() * 320) * st.s, t0: t, dur: 0.7 + R() * 0.5,
      };
    }
    const sh = st.shot;
    if (!sh) return;
    const p = (t - sh.t0) / sh.dur;
    if (p >= 1) { st.shot = null; st.next = t + gap + st.R() * spread; return; }
    const hx = sh.x + sh.dx * sh.dist * p, hy = sh.y + sh.dy * sh.dist * p;
    const L = sh.len * Math.min(1, p * 4);
    const a = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
    const lg = g.createLinearGradient(hx, hy, hx - sh.dx * L, hy - sh.dy * L);
    lg.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
    lg.addColorStop(1, 'rgba(160,190,255,0)');
    g.strokeStyle = lg;
    g.lineWidth = 1.6 * st.s;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(hx, hy);
    g.lineTo(hx - sh.dx * L, hy - sh.dy * L);
    g.stroke();
  }

  /* ---------- accretion disk texture: a glowing ring with filaments and lanes ---------- */
  function heatRGB(u) {
    const A = [[255, 246, 228], [255, 200, 130], [255, 135, 60], [205, 70, 30]];
    const x = Math.min(0.999, Math.max(0, u)) * (A.length - 1), i = Math.floor(x), f = x - i;
    return A[i].map((v, k) => Math.round(v + (A[i + 1][k] - v) * f)).join(',');
  }
  function ring(rIn, rOut, R, stops, streaks) {
    const S = Math.ceil(rOut * 2) + 4, c = mk(S, S), g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    const gr = g.createRadialGradient(0, 0, rIn, 0, 0, rOut);
    for (const [o, rgb, a] of stops) gr.addColorStop(o, `rgba(${rgb},${a})`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, rOut, 0, TAU);
    g.arc(0, 0, rIn, 0, TAU, true);
    g.fill();
    const k = Math.max(0.5, rOut / 300);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < streaks; i++) {
      const u = Math.pow(R(), 1.4), rr = rIn + (rOut - rIn) * u, a0 = R() * TAU;
      g.strokeStyle = `rgba(${heatRGB(u)},${((0.05 + R() * 0.18) * (1 - u * 0.7)).toFixed(3)})`;
      g.lineWidth = (0.4 + R() * 2) * k;
      g.beginPath();
      g.arc(0, 0, rr, a0, a0 + 0.15 + R() * 1.3);
      g.stroke();
    }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < streaks * 0.4; i++) {
      const rr = rIn + (rOut - rIn) * R(), a0 = R() * TAU;
      g.strokeStyle = `rgba(0,0,0,${(0.12 + R() * 0.4).toFixed(3)})`;
      g.lineWidth = (0.6 + R() * 2.6) * k;
      g.beginPath();
      g.arc(0, 0, rr, a0, a0 + 0.3 + R() * 1.8);
      g.stroke();
    }
    return c;
  }

  /* ---------- planet pieces ---------- */
  /** Starburst rays around the sun; two copies turn in opposite directions. */
  function sunRays(S, R) {
    const c = mk(S, S), g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    g.globalCompositeOperation = 'lighter';
    const n = 14;
    for (let i = 0; i < n; i++) {
      const len = (S / 2) * (0.35 + R() * 0.65), wd = S * (0.003 + R() * 0.008);
      g.save();
      g.rotate((i / n) * TAU + (R() - 0.5) * 0.3);
      const lg = g.createLinearGradient(0, 0, len, 0);
      lg.addColorStop(0, `rgba(255,236,214,${(0.22 + R() * 0.25).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(255,205,165,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(0, -wd);
      g.lineTo(len, 0);
      g.lineTo(0, wd);
      g.closePath();
      g.fill();
      g.restore();
    }
    return c;
  }
  /** A small cratered moon, lit from +x (it is rotated to face the sun when drawn). */
  function moonSprite(r, R) {
    const S = Math.ceil(r * 2 + 4), c = mk(S, S), g = c.getContext('2d'), m = S / 2;
    g.beginPath();
    g.arc(m, m, r, 0, TAU);
    g.clip();
    g.fillStyle = '#10151f';
    g.fillRect(0, 0, S, S);
    const lit = g.createRadialGradient(m + r * 0.65, m, 0, m + r * 0.65, m, r * 1.75);
    lit.addColorStop(0, 'rgba(238,242,250,1)');
    lit.addColorStop(0.38, 'rgba(204,212,228,0.95)');
    lit.addColorStop(0.68, 'rgba(92,104,130,0.5)');
    lit.addColorStop(1, 'rgba(30,36,52,0)');
    g.fillStyle = lit;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 8; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * r * 0.8, cr = r * (0.07 + R() * 0.16);
      g.fillStyle = `rgba(22,28,42,${(0.12 + R() * 0.16).toFixed(3)})`;
      g.beginPath();
      g.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, cr, 0, TAU);
      g.fill();
    }
    return c;
  }

  /* ================================================================
     Scenes. build() returns { base, ... }: `base` is painted once onto a
     static canvas; draw() paints only the moving parts onto a transparent
     canvas layered on top, so each frame stays cheap.
     ================================================================ */
  const SCENES = {
    midnight: {
      name: 'Midnight', seed: 11,
      build(w, h, s, R) {
        const area = (w * h) / (s * s);
        const base = mk(w, h), g = base.getContext('2d');
        fillV(g, w, h, [[0, '#0b1129'], [0.55, '#070a17'], [1, '#030409']]);
        stars(g, w, h, area / 9000, R, { s, max: 1.2, alpha: 0.5 });
        // big soft lights wander around; they are drawn small and scaled up since they are so soft
        const D = 8;
        const lights = [
          { rgb: '70,100,230', a: 0.26, r: 0.72, x: 0.5, y: 0.02, ax: 0.32, ay: 0.12, fx: 1 / 38, fy: 1 / 27 },
          { rgb: '130,60,205', a: 0.17, r: 0.56, x: 0.82, y: 0.92, ax: 0.26, ay: 0.14, fx: 1 / 33, fy: 1 / 44 },
          { rgb: '30,150,215', a: 0.13, r: 0.46, x: 0.14, y: 0.62, ax: 0.2, ay: 0.22, fx: 1 / 47, fy: 1 / 31 },
          { rgb: '95,80,240', a: 0.11, r: 0.42, x: 0.6, y: 0.5, ax: 0.36, ay: 0.18, fx: 1 / 29, fy: 1 / 41 },
        ].map((L) => Object.assign(L, { ph: R() * TAU, pa: R() * TAU }));
        const L = mk(w / D, h / D);
        return { base, w, h, s, R, L, lg: L.getContext('2d'), M: Math.max(L.width, L.height), lights, tw: makeTwinkles(w, h, Math.round(area / 12000), R, s), next: 8, shot: null };
      },
      draw(g, st, t) {
        const { L, lg, M } = st;
        lg.globalCompositeOperation = 'source-over';
        lg.clearRect(0, 0, L.width, L.height);
        lg.globalCompositeOperation = 'lighter';
        for (const b of st.lights) {
          const x = (b.x + b.ax * Math.sin(t * b.fx * TAU + b.ph)) * L.width;
          const y = (b.y + b.ay * Math.cos(t * b.fy * TAU + b.ph)) * L.height;
          glow(lg, x, y, b.r * M, b.rgb, b.a * (0.75 + 0.25 * Math.sin(t * 0.23 + b.pa)));
        }
        g.drawImage(L, 0, 0, st.w, st.h);
        drawTwinkles(g, st.tw, t, 0, st.w, st.s);
        shootingStar(g, st, t, 9, 12);
      },
    },

    stars: {
      name: 'Starfield', seed: 7,
      build(w, h, s, R) {
        const area = (w * h) / (s * s), D = Math.hypot(w, h), tilt = -0.45;
        const base = mk(w, h), g = base.getContext('2d');
        fillV(g, w, h, [[0, '#03040b'], [1, '#080d1c']]);
        // a faint Milky Way band
        g.globalCompositeOperation = 'lighter';
        glow(g, w * 0.5, h * 0.5, D * 0.55, '120,140,255', 0.1, 1, 0.16, tilt);
        glow(g, w * 0.42, h * 0.56, D * 0.32, '170,120,255', 0.07, 1, 0.2, tilt);
        glow(g, w * 0.6, h * 0.45, D * 0.25, '255,190,150', 0.05, 1, 0.22, tilt);
        g.globalCompositeOperation = 'source-over';
        const ca = Math.cos(tilt), sa = Math.sin(tilt);
        for (let i = 0; i < area / 600; i++) {
          const u = (R() * 2 - 1) * D * 0.55, v = gauss(R) * D * 0.045;
          const sz = s * (0.4 + R() * 0.6);
          g.fillStyle = `rgba(220,225,255,${(0.12 + R() * 0.35).toFixed(3)})`;
          g.fillRect(w / 2 + u * ca - v * sa, h / 2 + u * sa + v * ca, sz, sz);
        }
        stars(g, w, h, area / 2200, R, { s, max: 0.6, alpha: 0.6 }); // the far layer barely moves: keep it static
        return {
          base, w, h, s, R, sprites: starSprites(),
          // three depths: the nearer the layer, the bigger its stars and the faster it drifts
          layers: [
            driftStars(area / 7000, w, h, s, R, 1.3, 0.85, 9 * s),
            driftStars(area / 26000, w, h, s, R, 2.2, 1, 20 * s),
            driftStars(area / 90000, w, h, s, R, 3, 1, 38 * s),
          ],
          tw: makeTwinkles(w, h, Math.round(area / 16000), R, s), next: 4.5, shot: null,
        };
      },
      draw(g, st, t) {
        for (const L of st.layers) {
          const off = t * L.v;
          for (const p of L.list) {
            const x = mod(p.x - off, st.w);
            if (p.r > 1.1 * st.s) {
              const S = p.r * 9;
              g.globalAlpha = p.a;
              g.drawImage(st.sprites[p.k], x - S / 2, p.y - S / 2, S, S);
              g.globalAlpha = 1;
            } else {
              g.fillStyle = `rgba(235,240,255,${p.a.toFixed(3)})`;
              g.fillRect(x - p.r, p.y - p.r, p.r * 2, p.r * 2);
            }
          }
        }
        drawTwinkles(g, st.tw, t, t * st.layers[1].v, st.w, st.s);
        shootingStar(g, st, t, 3, 6);
      },
    },

    nebula: {
      name: 'Nebula', seed: 23,
      build(w, h, s, R) {
        const area = (w * h) / (s * s);
        const base = mk(w, h), g = base.getContext('2d');
        fillV(g, w, h, [[0, '#06030f'], [1, '#0b0716']]);
        stars(g, w, h, area / 2600, R, { s, max: 1.6, alpha: 0.85 });
        // Two cloud layers at half resolution (they are soft anyway). Each tiles seamlessly
        // left to right so it can scroll forever; the front one moves faster, for depth.
        const nw = Math.ceil(w / 2), nh = Math.ceil(h / 2), mg = Math.ceil(nh * 0.06), M = Math.max(nw, nh);
        const PAL = ['90,60,255', '170,50,240', '240,50,160', '40,190,255'];
        const band = (u) => mg + nh * (0.5 + 0.17 * Math.sin(u * TAU + 0.6) + 0.05 * Math.sin(u * TAU * 2 + 1.9));
        const tiled = (fn) => (x, r) => { for (const o of [-nw, 0, nw]) if (x + o + r > 0 && x + o - r < nw) fn(x + o); };
        const back = mk(nw, nh + mg * 2), n = back.getContext('2d');
        n.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 76; i++) {
          const u = R(), y = band(u) + gauss(R) * nh * 0.11, r = M * (0.05 + R() * 0.2);
          const col = R() < 0.1 ? '255,120,80' : PAL[Math.floor(mod(u + (R() - 0.5) * 0.3, 1) * 4)];
          const a = 0.05 + R() * 0.09, sy = 0.35 + R() * 0.65, rot = R() * TAU;
          tiled((x) => glow(n, x, y, r, col, a, 1, sy, rot))(u * nw, r);
        }
        n.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 42; i++) {
          const u = R(), y = band(u) + gauss(R) * nh * 0.07, r = M * (0.02 + R() * 0.06);
          const a = 0.25 + R() * 0.3, sy = 0.25 + R() * 0.5, rot = R() * TAU;
          tiled((x) => glow(n, x, y, r, '0,0,0', a, 1, sy, rot))(u * nw, r);
        }
        n.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 8; i++) { // bright knots where stars are forming
          const u = R(), y = band(u) + gauss(R) * nh * 0.05, r = M * (0.02 + R() * 0.05), a = 0.15 + R() * 0.2;
          tiled((x) => glow(n, x, y, r, '255,225,240', a))(u * nw, r);
        }
        const front = mk(nw, nh + mg * 2), f = front.getContext('2d');
        f.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 28; i++) { // thin wisps
          const u = R(), y = band(mod(u + 0.12, 1)) + gauss(R) * nh * 0.17, r = M * (0.04 + R() * 0.1);
          const col = PAL[(R() * 4) | 0], a = 0.04 + R() * 0.07, sy = 0.18 + R() * 0.3, rot = (R() - 0.5) * 0.7;
          tiled((x) => glow(f, x, y, r, col, a, 1, sy, rot))(u * nw, r);
        }
        return { base, w, h, s, back, front, mg: mg * 2, vb: 10 * s, vf: 22 * s, tw: makeTwinkles(w, h, Math.round(area / 18000), R, s) };
      },
      draw(g, st, t) {
        const scroll = (img, v, dy, a) => {
          const W = img.width * 2, H = img.height * 2, x = -mod(t * v, W), y = dy - st.mg;
          g.globalAlpha = a;
          g.drawImage(img, x, y, W, H);
          g.drawImage(img, x + W, y, W, H);
        };
        g.globalCompositeOperation = 'lighter';
        scroll(st.back, st.vb, Math.sin(t * 0.07) * st.h * 0.02, 1);
        scroll(st.front, st.vf, Math.sin(t * 0.11 + 1) * st.h * 0.035, 0.7 + 0.3 * Math.sin(t * 0.35));
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        drawTwinkles(g, st.tw, t, 0, st.w, st.s);
      },
    },

    planet: {
      name: 'Planet', seed: 5, usesLayout: true,
      build(w, h, s, R, o) {
        const area = (w * h) / (s * s), M = Math.max(w, h);
        const base = mk(w, h), g = base.getContext('2d');
        fillV(g, w, h, [[0, '#02030a'], [0.7, '#050b1c'], [1, '#0a1630']]);
        const P = Math.max(w * 0.95, h * 1.25), cx = w * 0.5, cy = h * 0.72 + P;
        const outside = (x, y) => (x - cx) ** 2 + (y - cy) ** 2 > (P * 1.02) ** 2;
        stars(g, w, h, area / 2600, R, { s, max: 1.6, alpha: 0.85, keep: outside });
        // the sun is just rising over the limb (nearer the edge on tall screens, clear of the stats)
        const sx = w * (h > w ? 0.86 : 0.72), sy = cy - Math.sqrt(P * P - (sx - cx) ** 2);
        g.save();
        g.beginPath();
        g.arc(cx, cy, P, 0, TAU);
        g.clip();
        const body = g.createRadialGradient(sx, sy, 0, sx, sy, P * 1.1);
        body.addColorStop(0, '#2a5b9c');
        body.addColorStop(0.08, '#163566');
        body.addColorStop(0.35, '#0a1a38');
        body.addColorStop(1, '#02050c');
        g.fillStyle = body;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 40; i++) {
          const ang = -Math.PI / 2 + (R() - 0.5) * 1.4, rr = P * (0.93 + R() * 0.07);
          glow(g, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, P * (0.04 + R() * 0.1), '140,180,255', 0.015 + R() * 0.03, 1, 0.12 + R() * 0.2, ang + Math.PI / 2);
        }
        g.restore();
        // atmosphere, brightest towards the sun
        const rim = mk(w, h), rg = rim.getContext('2d');
        const ag = rg.createRadialGradient(cx, cy, P * 0.985, cx, cy, P * 1.045);
        ag.addColorStop(0, 'rgba(60,140,255,0)');
        ag.addColorStop(0.3, 'rgba(90,170,255,0.55)');
        ag.addColorStop(0.42, 'rgba(170,220,255,0.75)');
        ag.addColorStop(0.6, 'rgba(80,150,255,0.25)');
        ag.addColorStop(1, 'rgba(40,90,255,0)');
        rg.fillStyle = ag;
        rg.beginPath();
        rg.arc(cx, cy, P * 1.045, 0, TAU);
        rg.fill();
        rg.globalCompositeOperation = 'destination-in';
        const mg = rg.createRadialGradient(sx, sy, 0, sx, sy, w * 0.9);
        mg.addColorStop(0, 'rgba(0,0,0,1)');
        mg.addColorStop(0.5, 'rgba(0,0,0,0.55)');
        mg.addColorStop(1, 'rgba(0,0,0,0.18)');
        rg.fillStyle = mg;
        rg.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'lighter';
        g.drawImage(rim, 0, 0);
        glow(g, sx, sy, M * 0.35, '255,190,140', 0.1);
        glow(g, sx, sy, M * 0.45, '170,200,255', 0.18, 1, 0.012); // lens streak
        g.globalCompositeOperation = 'source-over';

        // moving parts: the sun's core and rays, cloud bands turning with the planet, a moon, a satellite
        const F = Math.ceil(Math.min(w, h) * 0.3), flare = mk(F, F), fg = flare.getContext('2d');
        fg.globalCompositeOperation = 'lighter';
        glow(fg, F / 2, F / 2, F / 2, '255,230,200', 0.45);
        glow(fg, F / 2, F / 2, 10 * s, '255,255,255', 1);
        const blob = mk(64, 64);
        glow(blob.getContext('2d'), 32, 32, 32, '175,210,255', 1);
        const clouds = [];
        for (let i = 0; i < 48; i++) {
          clouds.push({ a: (R() - 0.5) * 1.5, rr: P * (0.912 + R() * 0.085), L: P * (0.05 + R() * 0.13), T: P * (0.006 + R() * 0.014), al: 0.06 + R() * 0.12, v: 0.7 + R() * 0.6 });
        }
        // the moon arcs through the empty gap between the scramble and the time
        const mr = Math.max(9 * s, M * 0.016);
        let my0 = h * 0.3, amp = h * 0.1;
        if (o.skyTop != null && o.skyBottom > o.skyTop) {
          const top = o.skyTop * s, bot = o.skyBottom * s;
          amp = Math.max(0, Math.min(h * 0.08, bot - top - 3 * mr));
          my0 = (top + bot) / 2 + amp / 2;
        }
        return {
          base, w, h, s, R, cx, cy, P, sx, sy, flare, rays: sunRays(Math.ceil(Math.min(w, h) * 0.5), R), blob, clouds, om: (12 * s) / P,
          moon: moonSprite(mr, R), mr, my0, amp, sat: null, nextSat: 5, tw: makeTwinkles(w, h, Math.round(area / 14000), R, s, outside),
        };
      },
      draw(g, st, t) {
        const { w, h, s } = st;
        drawTwinkles(g, st.tw, t, 0, w, s);

        // the moon glides across the sky, always lit from the sun's side
        const p = mod(t / 95 + 0.35, 1), mr = st.mr;
        const mx = -4 * mr + p * (w + 8 * mr), my = st.my0 - st.amp * Math.sin(p * Math.PI);
        glow(g, mx, my, mr * 3.2, '170,195,255', 0.07);
        spin(g, st.moon, mx, my, st.moon.width, Math.atan2(st.sy - my, st.sx - mx), 1);

        // a satellite crosses now and then, its light blinking
        if (!st.sat && t > st.nextSat) {
          const R = st.R;
          st.sat = { t0: t, dur: 14 + R() * 8, y0: h * (0.06 + R() * 0.3), y1: h * (0.06 + R() * 0.3), dir: R() < 0.5 ? 1 : -1 };
        }
        const sat = st.sat;
        if (sat) {
          const q = (t - sat.t0) / sat.dur;
          if (q >= 1) { st.sat = null; st.nextSat = t + 10 + st.R() * 14; } else {
            const x = (sat.dir > 0 ? q : 1 - q) * w, y = sat.y0 + (sat.y1 - sat.y0) * q;
            const a = Math.min(1, q * 8, (1 - q) * 8);
            g.fillStyle = `rgba(230,236,255,${(0.75 * a).toFixed(3)})`;
            g.fillRect(x - 1.1 * s, y - 1.1 * s, 2.2 * s, 2.2 * s);
            if (mod(t * 1.1, 1) < 0.14) glow(g, x, y, 6 * s, '255,90,90', 0.9 * a);
          }
        }

        // cloud bands turning with the planet, brighter near the sun
        g.save();
        g.beginPath();
        g.arc(st.cx, st.cy, st.P, 0, TAU);
        g.clip();
        g.globalCompositeOperation = 'lighter';
        for (const c of st.clouds) {
          const a = mod(c.a + 0.75 + t * st.om * c.v, 1.5) - 0.75;
          const ang = -Math.PI / 2 + a, x = st.cx + Math.cos(ang) * c.rr, y = st.cy + Math.sin(ang) * c.rr;
          if (x < -c.L || x > w + c.L) continue;
          const lit = Math.max(0.1, 1 - Math.hypot(x - st.sx, y - st.sy) / (w * 0.7));
          g.globalAlpha = c.al * lit * Math.min(1, (0.75 - Math.abs(a)) / 0.15);
          g.setTransform(Math.cos(ang + Math.PI / 2), Math.sin(ang + Math.PI / 2), -Math.sin(ang + Math.PI / 2), Math.cos(ang + Math.PI / 2), x, y);
          g.drawImage(st.blob, -c.L / 2, -c.T / 2, c.L, c.T);
        }
        g.restore();

        // the sun: a pulsing core and two sets of rays turning opposite ways
        const k = 1 + 0.07 * Math.sin(t * 0.6), F = st.flare.width * k, RS = st.rays.width;
        g.globalCompositeOperation = 'lighter';
        spin(g, st.rays, st.sx, st.sy, RS * k, t * 0.06, 0.6);
        spin(g, st.rays, st.sx, st.sy, RS * 0.7, -t * 0.035 + 0.5, 0.4);
        g.drawImage(st.flare, st.sx - F / 2, st.sy - F / 2, F, F);
        g.globalCompositeOperation = 'source-over';
      },
    },

    blackhole: {
      name: 'Black hole', seed: 3, usesLayout: true,
      build(w, h, s, R, o, ctx) {
        const area = (w * h) / (s * s);
        const fx = o.x != null ? o.x * s : w / 2, fy = o.y != null ? o.y * s : h * 0.48;
        const r = o.r != null ? o.r * s : Math.min(w, h) * 0.14;
        const q = 0.5; // the disk is soft: build and spin it at half resolution
        const rc = (r / s) * q;
        const base = mk(w, h), g = base.getContext('2d');
        fillV(g, w, h, [[0, '#020207'], [1, '#05040a']]);
        g.globalCompositeOperation = 'lighter';
        glow(g, w * 0.18, h * 0.22, Math.max(w, h) * 0.4, '80,60,160', 0.06);
        g.globalCompositeOperation = 'source-over';
        stars(g, w, h, area / 2400, R, { s, max: 1.4, alpha: 0.8 });
        g.globalCompositeOperation = 'lighter';
        glow(g, fx, fy, r * 6, '255,140,60', 0.12);
        g.globalCompositeOperation = 'source-over';

        const K = 0.3; // disk tilt: minor / major axis
        const inner = ring(rc * 1.55, rc * 3.0, R, [[0, '255,250,240', 0.95], [0.06, '255,226,175', 0.9], [0.4, '255,165,85', 0.6], [0.75, '240,110,45', 0.25], [1, '200,70,30', 0]], 700);
        const outer = ring(rc * 2.2, rc * 4.0, R, [[0, '255,140,60', 0], [0.25, '245,125,55', 0.32], [0.6, '200,75,30', 0.16], [1, '120,35,15', 0]], 500);
        const halo = ring(rc * 1.02, rc * 1.7, R, [[0, '255,246,232', 0.95], [0.1, '255,214,160', 0.7], [0.45, '255,150,70', 0.28], [1, '220,90,40', 0]], 400);
        // hot clumps of gas orbiting in the disk, faster the closer they are (Kepler)
        const sparks = [], lw = Math.max(0.5, rc / 60);
        for (let i = 0; i < 42; i++) {
          const u = Math.pow(R(), 1.3), rr = 1.6 + u * 2.2;
          sparks.push({ rho: rc * rr, ph: R() * TAU, len: 0.12 + R() * 0.4, wd: (0.6 + R() * 1.5) * lw, al: (0.3 + R() * 0.55) * (1 - u * 0.55), c: heatRGB(u * 0.8), om: 0.55 * Math.pow(1.6 / rr, 1.5) });
        }

        const B = mk(outer.width, outer.width * K + 6), b = B.getContext('2d');
        const dop = b.createLinearGradient(0, 0, B.width, 0); // the side spinning towards us is brighter
        dop.addColorStop(0, 'rgba(0,0,0,1)');
        dop.addColorStop(0.5, 'rgba(0,0,0,0.72)');
        dop.addColorStop(1, 'rgba(0,0,0,0.32)');
        const H = mk(halo.width, halo.height), hb = H.getContext('2d');
        const hmask = hb.createLinearGradient(0, 0, 0, H.height); // far side of the disk, bent over the top
        hmask.addColorStop(0, 'rgba(0,0,0,1)');
        hmask.addColorStop(0.5, 'rgba(0,0,0,0.5)');
        hmask.addColorStop(1, 'rgba(0,0,0,0.3)');

        const pc = r / s; // photon ring at full resolution: it is thin and sharp
        const P = mk(pc * 2.4, pc * 2.4), pg = P.getContext('2d');
        const pr = pg.createRadialGradient(P.width / 2, P.height / 2, pc * 0.99, P.width / 2, P.height / 2, pc * 1.16);
        pr.addColorStop(0, 'rgba(255,235,200,0)');
        pr.addColorStop(0.25, 'rgba(255,244,222,0.95)');
        pr.addColorStop(0.5, 'rgba(255,200,140,0.35)');
        pr.addColorStop(1, 'rgba(255,160,90,0)');
        pg.fillStyle = pr;
        pg.fillRect(0, 0, P.width, P.height);

        const shadow = ctx.createRadialGradient(fx, fy, r * 0.95, fx, fy, r * 1.07);
        shadow.addColorStop(0, 'rgba(0,0,0,1)');
        shadow.addColorStop(1, 'rgba(0,0,0,0)');
        return { base, w, h, s: s / q, ps: s, fx, fy, r, K, inner, outer, halo, sparks, B, b, dop, H, hb, hmask, P, shadow };
      },
      draw(g, st, t) {
        const { w, h, s, fx, fy, r, B, b, H, hb } = st;
        // spin the disk (inner part faster), add the orbiting clumps, then flatten it into the tilted plane
        b.globalCompositeOperation = 'source-over';
        b.clearRect(0, 0, B.width, B.height);
        b.save();
        b.translate(B.width / 2, B.height / 2);
        b.scale(1, st.K);
        b.save();
        b.rotate(-t * 0.1);
        b.drawImage(st.outer, -st.outer.width / 2, -st.outer.height / 2);
        b.rotate(-t * 0.16);
        b.globalCompositeOperation = 'lighter';
        b.drawImage(st.inner, -st.inner.width / 2, -st.inner.height / 2);
        b.restore();
        b.globalCompositeOperation = 'lighter';
        b.lineCap = 'round';
        for (const p of st.sparks) {
          const a = p.ph - t * p.om;
          b.lineWidth = p.wd;
          b.strokeStyle = `rgba(${p.c},${(p.al * 0.4).toFixed(3)})`;
          b.beginPath();
          b.arc(0, 0, p.rho, a, a + p.len);
          b.stroke();
          b.strokeStyle = `rgba(${p.c},${p.al.toFixed(3)})`;
          b.beginPath();
          b.arc(0, 0, p.rho, a, a + p.len * 0.25);
          b.stroke();
        }
        b.restore();
        b.globalCompositeOperation = 'destination-in';
        b.fillStyle = st.dop;
        b.fillRect(0, 0, B.width, B.height);

        hb.globalCompositeOperation = 'source-over';
        hb.clearRect(0, 0, H.width, H.height);
        hb.save();
        hb.translate(H.width / 2, H.height / 2);
        hb.rotate(-t * 0.22);
        hb.drawImage(st.halo, -st.halo.width / 2, -st.halo.height / 2);
        hb.restore();
        hb.globalCompositeOperation = 'destination-in';
        hb.fillStyle = st.hmask;
        hb.fillRect(0, 0, H.width, H.height);

        const bw = B.width * s, bh = B.height * s, hw = H.width * s, hh = H.height * s, pw = st.P.width * st.ps;
        g.globalCompositeOperation = 'lighter';
        g.save(); // far half of the disk, behind the hole
        g.beginPath();
        g.rect(0, 0, w, fy);
        g.clip();
        g.drawImage(B, fx - bw / 2, fy - bh / 2, bw, bh);
        g.restore();
        g.drawImage(H, fx - hw / 2, fy - hh / 2, hw, hh);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = st.shadow;
        g.fillRect(fx - r * 1.2, fy - r * 1.2, r * 2.4, r * 2.4);
        g.globalCompositeOperation = 'lighter';
        g.drawImage(st.P, fx - pw / 2, fy - pw / 2, pw, pw);
        g.save(); // near half of the disk, in front of the hole
        g.beginPath();
        g.rect(0, fy, w, h - fy);
        g.clip();
        g.drawImage(B, fx - bw / 2, fy - bh / 2, bw, bh);
        g.restore();
        g.globalCompositeOperation = 'source-over';
      },
    },
  };

  const LIST = ['none', 'midnight', 'stars', 'nebula', 'planet', 'blackhole'];
  const NAMES = { none: 'Plain' };
  for (const k in SCENES) NAMES[k] = SCENES[k].name;

  /**
   * Where the scramble and the big time sit, so scenes can work around them:
   * the black hole sits right behind the time, the moon passes through the gap above it.
   * Layers are anchored to the top of the page, so these are page coordinates (CSS px).
   */
  function layout() {
    const el = document.getElementById('timeDisplay');
    if (!el || !el.offsetParent) return {};
    // layout offsets, not getBoundingClientRect: they ignore the page's slide-in
    // animation, so the scene is placed where the time comes to rest
    const at = (e) => { let x = 0, y = 0; for (; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return { x, y }; };
    const p = at(el);
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize) || 120;
    // the black hole keeps one size whatever the font (fonts are scaled to look alike)
    const base = fs / (parseFloat(cs.getPropertyValue('--tf-scale')) || 1);
    const y = p.y + el.offsetHeight / 2;
    const scr = document.querySelector('.stage-scramble');
    return {
      x: p.x + el.offsetWidth / 2, y, r: Math.max(44, base * 0.78),
      skyTop: scr ? at(scr).y + scr.offsetHeight : null,
      skyBottom: y - fs * 0.42, // top of the digits
    };
  }

  /* ================================================================
     Engine + picker
     ================================================================ */
  const Backdrop = {
    id: 'none',
    motion: true,
    all: true, // on every page, not just the Timer
    page: null,
    raf: 0,
    st: null,
    size: null,
    thumbs: {},

    init() {
      this.base = document.getElementById('bgBase'); // static layer, painted once per build
      this.cv = document.getElementById('bgCanvas'); // moving parts, redrawn each frame
      this.g = this.cv.getContext('2d');
      const S = root.TimerSettings;
      this.id = SCENES[S.bg] ? S.bg : 'none';
      this.motion = S.bgMotion !== false;
      this.all = S.bgAll !== false;
      let rt = 0;
      root.addEventListener('resize', () => {
        clearTimeout(rt);
        rt = setTimeout(() => {
          // mobile URL bars resize the viewport while scrolling: ignore small height changes
          const z = this.size;
          if (!z || z.w !== root.innerWidth || root.innerHeight > z.h || root.innerHeight < z.h - 160) this.build(true);
        }, 160);
      });
      document.addEventListener('visibilitychange', () => this.loop());
      const mq = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq && mq.addEventListener) mq.addEventListener('change', () => this.loop());
    },

    get on() { return !!this.page && this.id !== 'none' && (this.all || this.page === 'timer'); },
    /** Timer page: placed around the time and scrolls with the page. Elsewhere: fixed to the screen. */
    get staged() { return this.page === 'timer'; },

    save() {
      root.TimerSettings.bg = this.id;
      root.TimerSettings.bgMotion = this.motion;
      root.TimerSettings.bgAll = this.all;
      root.UI.Store.set('settings', root.TimerSettings);
      document.dispatchEvent(new CustomEvent('bgchange'));
    },
    set(id) {
      if (id !== 'none' && !SCENES[id]) return;
      this.id = id;
      this.save();
      this.apply();
    },
    setMotion(on) {
      this.motion = !!on;
      this.save();
      this.loop();
    },
    setAll(on) {
      this.all = !!on;
      this.save();
      this.apply(true);
    },
    /** Called by the router on every page change. */
    setPage(name) {
      const was = this.on && this.staged;
      this.page = name;
      // moving between two ordinary pages: the fixed backdrop just carries on
      if (this.on && this.st && !was && !this.staged) return;
      this.apply(true);
    },

    apply(keepClock) {
      const html = document.documentElement;
      html.classList.toggle('bg-on', this.on);
      html.classList.toggle('bg-fixed', this.on && !this.staged);
      this.cv.hidden = this.base.hidden = !this.on;
      if (this.on) this.build(keepClock);
      else { this.stop(); this.st = null; }
    },

    /** Paint the scene for the current screen. keepClock: carry on where the animation was. */
    build(keepClock) {
      if (!this.on) return;
      const s = Math.min(root.devicePixelRatio || 1, 1.5);
      const cw = root.innerWidth, ch = root.innerHeight;
      this.size = { w: cw, h: ch };
      for (const c of [this.cv, this.base]) {
        c.width = Math.round(cw * s);
        c.height = Math.round(ch * s);
        c.style.width = cw + 'px';
        c.style.height = ch + 'px';
      }
      const sc = SCENES[this.id], staged = this.staged;
      this.lay = staged ? layout() : {};
      this.st = sc.build(this.cv.width, this.cv.height, s, mulberry(sc.seed), this.lay, this.g);
      const bg = this.base.getContext('2d');
      bg.drawImage(this.st.base, 0, 0);
      this.fade = null;
      if (staged) {
        // the Timer's scene scrolls away with the time: both layers fade out
        // over the bottom 110px, into the page colour, so the stats below stay calm
        const H = this.cv.height, fh = Math.round(110 * s);
        const fade = (g) => {
          const lg = g.createLinearGradient(0, H - fh, 0, H);
          lg.addColorStop(0, 'rgba(0,0,0,0)');
          lg.addColorStop(1, 'rgba(0,0,0,1)');
          return lg;
        };
        this.fade = { y: H - fh, h: fh, grad: fade(this.g) };
        bg.globalCompositeOperation = 'destination-out';
        bg.fillStyle = fade(bg);
        bg.fillRect(0, H - fh, this.cv.width, fh);
        bg.globalCompositeOperation = 'source-over';
      }
      this.st.base = null; // painted; let it go
      const now = performance.now();
      if (!keepClock || this.t0 == null || this.t0id !== this.id) { this.t0 = now; this.t0id = this.id; }
      this.lastLay = now;
      this.paint(3 + (now - this.t0) / 1000);
      this.loop();
    },

    /** Re-measure the timer layout; scenes placed around the time are rebuilt if it moved. */
    relayout() {
      if (!this.on || !this.st || !this.staged || !SCENES[this.id].usesLayout) return;
      const a = layout(), b = this.lay || {};
      if (a.y == null) return;
      const moved = (k) => Math.abs((a[k] || 0) - (b[k] || 0)) > 3;
      if (moved('x') || moved('y') || moved('r') || moved('skyTop')) this.build(true);
    },

    paint(t) {
      const g = this.g, f = this.fade;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, this.cv.width, this.cv.height);
      SCENES[this.id].draw(g, this.st, t);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      if (f) {
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = f.grad;
        g.fillRect(0, f.y, this.cv.width, f.h);
      }
      g.globalCompositeOperation = 'source-over';
    },

    loop() {
      const want = this.on && this.st && this.motion && !document.hidden && !reduceMotion();
      if (want && !this.raf) {
        this.last = 0;
        this.raf = requestAnimationFrame((n) => this.frame(n));
      } else if (!want) this.stop();
    },
    stop() { cancelAnimationFrame(this.raf); this.raf = 0; },
    frame(now) {
      this.raf = requestAnimationFrame((n) => this.frame(n));
      if (now - this.last < 31) return; // ~30 fps is plenty for slow drift and saves battery
      this.last = now;
      // about once a second, check nothing moved the time (fonts loading, a panel opening);
      // never mid-solve, when a rebuild could stutter
      if (now - this.lastLay > 1000 && !document.body.classList.contains('timing')) {
        this.lastLay = now;
        this.relayout();
        if (!this.raf) return;
      }
      this.paint(3 + (now - this.t0) / 1000);
    },

    /** Small still preview of a scene, rendered once at a virtual 640×400 screen. */
    thumb(id) {
      if (!SCENES[id]) return '';
      if (this.thumbs[id]) return this.thumbs[id];
      const W = 640, H = 400, big = mk(W, H), g = big.getContext('2d'), sc = SCENES[id];
      const st = sc.build(W, H, 1, mulberry(sc.seed), id === 'blackhole' ? { x: W / 2, y: H * 0.48, r: H * 0.15 } : {}, g);
      g.drawImage(st.base, 0, 0);
      sc.draw(g, st, 3);
      const small = mk(320, 200);
      small.getContext('2d').drawImage(big, 0, 0, 320, 200);
      return (this.thumbs[id] = small.toDataURL('image/jpeg', 0.88));
    },

    pickerHTML() {
      return `<div class="bg-picker">${LIST.map((id) => `
        <button type="button" class="bg-opt" data-bg="${id}" aria-pressed="false">
          <span class="bg-thumb${id === 'none' ? ' bg-thumb-none' : ''}"></span>
          <span class="bg-name">${NAMES[id]}</span>
        </button>`).join('')}</div>`;
    },
    fillPicker(el) {
      el.querySelectorAll('[data-bg]').forEach((b) => {
        const th = b.querySelector('.bg-thumb');
        if (b.dataset.bg !== 'none' && !th.style.backgroundImage) th.style.backgroundImage = `url(${this.thumb(b.dataset.bg)})`;
        const on = b.dataset.bg === this.id;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    },
    bindPicker(el) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-bg]');
        if (b) this.set(b.dataset.bg);
      });
    },

    /** Quick picker opened from the Timer page: background and font. */
    openPicker() {
      const TF = root.TimerFont;
      const node = document.createElement('div');
      node.className = 'bg-modal';
      node.innerHTML = `
        <h2>Timer look</h2>
        <h3>Background</h3>
        <p class="muted">Space backgrounds give the site a dark, see-through look.</p>
        ${this.pickerHTML()}
        <label class="set-row">
          <span class="set-text"><span class="set-name">Every page</span><span class="set-desc">Show it behind every tab, not just the Timer.</span></span>
          <span class="switch"><input type="checkbox" data-all${this.all ? ' checked' : ''}><span class="track"></span></span>
        </label>
        <label class="set-row">
          <span class="set-text"><span class="set-name">Animate</span><span class="set-desc">Every background moves. Turn off for a still picture and to save battery.</span></span>
          <span class="switch"><input type="checkbox" data-motion${this.motion ? ' checked' : ''}><span class="track"></span></span>
        </label>
        <h3>Font</h3>
        ${TF.pickerHTML()}`;
      root.UI.Modal.open(node, { narrow: true, label: 'Timer background and font' });
      const picker = node.querySelector('.bg-picker'), fonts = node.querySelector('.font-picker');
      this.bindPicker(picker);
      this.fillPicker(picker);
      TF.bindPicker(fonts);
      TF.fillPicker(fonts);
      const sync = () => this.fillPicker(picker), syncFont = () => TF.fillPicker(fonts);
      document.addEventListener('bgchange', sync);
      document.addEventListener('fontchange', syncFont);
      const prev = root.UI.Modal.onClose;
      root.UI.Modal.onClose = () => {
        document.removeEventListener('bgchange', sync);
        document.removeEventListener('fontchange', syncFont);
        if (prev) prev();
      };
      node.querySelector('[data-motion]').addEventListener('change', (e) => this.setMotion(e.target.checked));
      node.querySelector('[data-all]').addEventListener('change', (e) => this.setAll(e.target.checked));
    },
  };

  root.Backdrop = Backdrop;
})(window);
