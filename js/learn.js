/*
 * learn.js — the Learn page: CFOP guide, interactive notation, 2-look sets.
 */
(function (root) {
  'use strict';
  const { $, $$, caseCard, bindCards, refreshStatusButtons } = root.UI;
  const { Cube, parseAlg } = root.CubeLib;

  const PAD = ['R', "R'", 'R2', 'L', "L'", 'U', "U'", 'U2', 'D', "D'", 'F', "F'", 'B', "B'",
    'M', "M'", 'E', 'S', 'r', "r'", 'u', 'f', 'x', "x'", 'y', "y'", 'z', "z'"];

  const LearnPage = {
    inited: false,
    heroRunning: false,

    init() {
      if (this.inited) return;
      this.inited = true;

      // card grids
      $$('[data-cases]').forEach((grid) => {
        const ids = grid.dataset.cases.split(',');
        grid.innerHTML = ids.map((id) => caseCard(root.ALGS.byId[id])).join('');
        bindCards(grid);
      });
      document.addEventListener('statuschange', () => refreshStatusButtons($('#view-learn')));

      // notation cube
      this.notation = new root.Cube3D($('#notationCube'));
      const pad = $('#movePad');
      pad.innerHTML = PAD.map((m) => `<button data-move="${m}" title="Turn ${m}">${m}</button>`).join('');
      this.queue = Promise.resolve();
      pad.addEventListener('click', (e) => {
        const b = e.target.closest('[data-move]');
        if (!b) return;
        const mv = parseAlg(b.dataset.move)[0];
        $('#lastMove').textContent = b.dataset.move;
        this.queue = this.queue.then(() => this.notation.animate(mv, 300));
      });
      $('#notationReset').addEventListener('click', () => {
        this.queue = Promise.resolve();
        this.notation.setCube(new Cube());
        $('#lastMove').textContent = '—';
      });

      $('#view-learn').addEventListener('click', (e) => {
        const a = e.target.closest('[data-scroll]');
        if (!a) return;
        e.preventDefault();
        const t = document.getElementById(a.dataset.scroll);
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      // hero cube loops a trigger that returns to solved
      this.hero = new root.Cube3D($('#heroCube'), { drag: true, fill: 0.56 });
    },

    async runHero() {
      if (this.heroRunning || (root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      this.heroRunning = true;
      const alg = parseAlg("R U R' U R U2 R' ".repeat(6));
      let i = 0;
      while (this.heroRunning) {
        await this.hero.animate(alg[i % alg.length], 420);
        await new Promise((r) => setTimeout(r, i % alg.length === alg.length - 1 ? 1400 : 120));
        i++;
        if (i % alg.length === 0) this.hero.setCube(new Cube());
      }
    },

    enter() {
      this.init();
      root.App.activeTimer = null;
      this.runHero();
    },
    leave() { this.heroRunning = false; },
  };

  root.LearnPage = LearnPage;
})(window);
