/*
 * cube3d.js — CSS-3D Rubik's cube with animated turns, plus an algorithm player.
 * The model lives in cube.js (y up); CSS has y down, so matrices are
 * conjugated by diag(1,-1,1).
 */
(function (root) {
  'use strict';
  const { Cube, MOVE_DEFS, parseAlg, moveStr } = root.CubeLib;
  const { SCHEMES } = root.Diagrams;

  const S = 100; // cubie edge in local px; the scene is scaled to fit its box
  const FACE_TF = { U: 'rotateX(90deg)', D: 'rotateX(-90deg)', F: '', B: 'rotateY(180deg)', R: 'rotateY(90deg)', L: 'rotateY(-90deg)' };
  const DIRS = { U: [1, 1], D: [1, -1], R: [0, 1], L: [0, -1], F: [2, 1], B: [2, -1] };
  const reduceMotion = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  class Cube3D {
    constructor(el, opts) {
      opts = opts || {};
      this.el = el;
      this.scheme = SCHEMES[opts.scheme || 'alg'];
      this.rx = opts.rx != null ? opts.rx : -27;
      this.ry = opts.ry != null ? opts.ry : -38;
      this.fill = opts.fill || 0.54;
      el.classList.add('c3d');
      el.innerHTML = '';
      this.scene = document.createElement('div');
      this.scene.className = 'c3d-scene';
      el.appendChild(this.scene);
      this.cube = new Cube();
      this.nodes = this.cube.cubies.map((c) => {
        const node = document.createElement('div');
        node.className = 'c3d-cubie';
        const inner = c.home[0] === 0 && c.home[1] === 0 && c.home[2] === 0;
        if (!inner) {
          for (const f of ['U', 'D', 'F', 'B', 'R', 'L']) {
            const face = document.createElement('div');
            face.className = 'c3d-face';
            face.style.transform = `${FACE_TF[f]} translateZ(${S / 2}px)`;
            const [a, s] = DIRS[f];
            if (c.home[a] === s) {
              const st = document.createElement('div');
              st.className = 'c3d-sticker c-' + this.scheme[f];
              face.appendChild(st);
            }
            node.appendChild(face);
          }
        }
        this.scene.appendChild(node);
        return node;
      });
      this.pending = null;
      this.fit();
      if (root.ResizeObserver) {
        this.ro = new ResizeObserver(() => this.fit());
        this.ro.observe(el);
      }
      if (opts.drag !== false) this.enableDrag();
      this.render();
    }

    destroy() { if (this.ro) this.ro.disconnect(); if (this.pending) this.pending.cancel(); }

    fit() {
      const w = this.el.clientWidth || 260;
      this.k = (w * this.fill) / (3 * S);
      this.el.style.perspective = Math.round(w * 3.2) + 'px';
      this.updateView();
    }

    updateView() {
      this.scene.style.transform = `scale3d(${this.k},${this.k},${this.k}) rotateX(${this.rx}deg) rotateY(${this.ry}deg)`;
    }

    enableDrag() {
      let id = null, sx = 0, sy = 0, rx0 = 0, ry0 = 0;
      this.el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        id = e.pointerId; sx = e.clientX; sy = e.clientY; rx0 = this.rx; ry0 = this.ry;
        try { this.el.setPointerCapture(id); } catch (_) { /* ignore */ }
        this.el.classList.add('dragging');
      });
      this.el.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        this.ry = ry0 + (e.clientX - sx) * 0.5;
        this.rx = Math.max(-89, Math.min(89, rx0 - (e.clientY - sy) * 0.5));
        this.updateView();
      });
      const end = (e) => { if (e.pointerId === id) { id = null; this.el.classList.remove('dragging'); } };
      this.el.addEventListener('pointerup', end);
      this.el.addEventListener('pointercancel', end);
      this.el.addEventListener('dblclick', () => { this.rx = -27; this.ry = -38; this.updateView(); });
    }

    matrix(c) {
      const o = c.ori, sg = [1, -1, 1];
      const M = (r, k) => sg[r] * o[k][r] * sg[k] + 0; // +0 turns -0 into 0
      return `matrix3d(${M(0, 0)},${M(1, 0)},${M(2, 0)},0,${M(0, 1)},${M(1, 1)},${M(2, 1)},0,${M(0, 2)},${M(1, 2)},${M(2, 2)},0,${c.pos[0] * S},${-c.pos[1] * S + 0},${c.pos[2] * S},1)`;
    }

    render() {
      this.cube.cubies.forEach((c, i) => { this.nodes[i].style.transform = this.matrix(c); });
    }

    setCube(cube) {
      if (this.pending) this.pending.cancel();
      this.cube = cube.clone();
      this.render();
    }

    /** Animate one move. Resolves true when applied, false if cancelled. */
    animate(move, ms) {
      if (typeof move === 'string') move = parseAlg(move)[0];
      if (ms == null) ms = 260;
      if (this.pending) this.pending.finish();
      return new Promise((resolve) => {
        const def = MOVE_DEFS[move.f];
        const a = def[0], layers = def[1];
        const deg = def[2] * move.n * 90;
        const fn = ['rotateX', 'rotateY', 'rotateZ'][a];
        const ang = a === 1 ? deg : -deg;
        const dur = move.n === 2 ? ms * 1.45 : ms;
        const list = [];
        if (ms > 0 && !reduceMotion() && this.nodes[0].animate) {
          this.cube.cubies.forEach((c, i) => {
            if (!layers.includes(c.pos[a])) return;
            const base = this.matrix(c);
            list.push(this.nodes[i].animate(
              [{ transform: `${fn}(0deg) ${base}` }, { transform: `${fn}(${ang}deg) ${base}` }],
              { duration: dur, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }
            ));
          });
        }
        const p = {
          finish: () => {
            if (this.pending !== p) return;
            this.pending = null;
            this.cube.move(move);
            this.render();
            list.forEach((x) => x.cancel());
            resolve(true);
          },
          cancel: () => {
            if (this.pending !== p) return;
            this.pending = null;
            list.forEach((x) => x.cancel());
            resolve(false);
          },
        };
        this.pending = p;
        if (!list.length) p.finish();
        else list[0].onfinish = p.finish;
      });
    }
  }

  /* ---------------------------------------------------------------- */

  const SPEEDS = [
    { label: '0.5×', ms: 520 },
    { label: '1×', ms: 300 },
    { label: '2×', ms: 160 },
  ];

  const ICONS = {
    reset: '<svg viewBox="0 0 24 24"><path d="M6 5v14M19 6l-9 6 9 6z"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" class="fill"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
    fwd: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  };

  /** Step-through player for one algorithm on a Cube3D. */
  class AlgPlayer {
    constructor(container, opts) {
      opts = opts || {};
      this.root = container;
      this.root.classList.add('player');
      this.root.innerHTML = `
        <div class="player-cube"></div>
        <div class="player-moves" aria-label="Moves"></div>
        <div class="player-controls">
          <button class="icon-btn" data-act="reset" title="Back to start">${ICONS.reset}</button>
          <button class="icon-btn" data-act="back" title="Previous move (←)">${ICONS.back}</button>
          <button class="icon-btn play" data-act="play" title="Play / pause">${ICONS.play}</button>
          <button class="icon-btn" data-act="fwd" title="Next move (→)">${ICONS.fwd}</button>
          <div class="seg player-speed" role="group" aria-label="Speed">
            ${SPEEDS.map((s, i) => `<button data-speed="${i}" class="${i === 1 ? 'on' : ''}">${s.label}</button>`).join('')}
          </div>
        </div>
        <p class="player-hint">Drag the cube to look around · double-click to reset the view</p>`;
      this.c3d = new Cube3D(this.root.querySelector('.player-cube'), { scheme: opts.scheme });
      this.movesEl = this.root.querySelector('.player-moves');
      this.playBtn = this.root.querySelector('[data-act="play"]');
      this.speed = SPEEDS[1].ms;
      this.moves = [];
      this.index = 0;
      this.start = new Cube();
      this.playing = false;
      this.busy = false;
      this.root.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.speed) {
          this.speed = SPEEDS[+b.dataset.speed].ms;
          this.root.querySelectorAll('[data-speed]').forEach((x) => x.classList.toggle('on', x === b));
          return;
        }
        if (b.dataset.jump) { this.jump(+b.dataset.jump); return; }
        const act = b.dataset.act;
        if (act === 'reset') this.jump(0);
        else if (act === 'back') this.back();
        else if (act === 'fwd') this.forward();
        else if (act === 'play') this.toggle();
      });
    }

    load(alg, startCube) {
      this.pause();
      this.moves = parseAlg(alg);
      this.start = (startCube || new Cube()).clone();
      this.index = 0;
      this.c3d.setCube(this.start);
      this.busy = false;
      this.movesEl.innerHTML = this.moves.map((m, i) => `<button class="mv" data-jump="${i + 1}">${moveStr(m)}</button>`).join('');
      this.sync();
    }

    sync() {
      this.movesEl.querySelectorAll('.mv').forEach((b, i) => {
        b.classList.toggle('done', i < this.index);
        b.classList.toggle('next', i === this.index);
      });
      this.playBtn.innerHTML = this.playing ? ICONS.pause : ICONS.play;
      this.playBtn.classList.toggle('on', this.playing);
    }

    async forward() {
      if (this.busy || this.index >= this.moves.length) return false;
      this.busy = true;
      const ok = await this.c3d.animate(this.moves[this.index], this.speed);
      this.busy = false;
      if (!ok) return false;
      this.index++;
      this.sync();
      return true;
    }

    async back() {
      this.pause();
      if (this.busy || this.index <= 0) return;
      this.busy = true;
      const m = this.moves[this.index - 1];
      const ok = await this.c3d.animate({ f: m.f, n: m.n === 2 ? 2 : -m.n }, this.speed);
      this.busy = false;
      if (!ok) return;
      this.index--;
      this.sync();
    }

    jump(k) {
      this.pause();
      const c = this.start.clone();
      for (let i = 0; i < k; i++) c.move(this.moves[i]);
      this.c3d.setCube(c);
      this.busy = false;
      this.index = k;
      this.sync();
    }

    async toggle() {
      if (this.playing) { this.pause(); return; }
      if (this.index >= this.moves.length) this.jump(0);
      this.playing = true;
      this.sync();
      await new Promise((r) => setTimeout(r, 120));
      while (this.playing && this.index < this.moves.length) {
        const ok = await this.forward();
        if (!ok) break;
        await new Promise((r) => setTimeout(r, this.speed * 0.25));
      }
      this.playing = false;
      this.sync();
    }

    pause() {
      this.playing = false;
      this.sync();
    }

    destroy() { this.pause(); this.c3d.destroy(); }
  }

  root.Cube3D = Cube3D;
  root.AlgPlayer = AlgPlayer;
})(typeof window !== 'undefined' ? window : globalThis);
