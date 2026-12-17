/*
 * library.js — Algorithms page and the case detail view (3D player).
 */
(function (root) {
  'use strict';
  const { $, $$, esc, Modal, Status, STATUS_LABELS, caseCard, caseDiagram, bindCards, refreshStatusButtons, moveCount, copyText, Store } = root.UI;
  const { caseState, setupScramble, algToString, AUF } = root.CubeLib;
  const ALGS = root.ALGS;

  /* ---------- align an alternative algorithm to the primary's diagram ---------- */
  function ollDone(c) { const n = c.clone().normalize(); return n.isF2LSolved() && n.face('U').every((f) => f === 'U'); }

  function alignAlg(cs, setup, alg) {
    const wrap = (pre, a, post) => [pre ? `(${pre})` : '', a, post ? `(${post})` : ''].filter(Boolean).join(' ');
    for (const pre of AUF) {
      if (cs.set === 'pll') {
        for (const post of AUF) if (setup.clone().apply(pre + ' ' + alg + ' ' + post).isSolved()) return wrap(pre, alg, post);
      } else {
        const c = setup.clone().apply(pre + ' ' + alg);
        if (cs.set === 'f2l' ? c.isF2LSolved() : ollDone(c)) return wrap(pre, alg, '');
      }
    }
    return alg;
  }

  /* ---------- case detail modal ---------- */
  const CaseView = {
    open(cs) {
      if (!cs) return;
      const setup = caseState(cs.algs[0]);
      const algs = cs.algs.map((a, i) => (i === 0 ? a : alignAlg(cs, setup, a)));
      const set = ALGS.SETS[cs.set] || { title: '2-Look OLL' };
      const st = Status.get(cs.id);
      const node = document.createElement('div');
      node.className = 'case-modal';
      node.innerHTML = `
        <div class="cm-left"><div class="cm-player"></div></div>
        <div class="cm-right">
          <div class="cm-head">
            <div class="cm-diag">${caseDiagram(cs)}</div>
            <div>
              <div class="label">${esc(set.title)} · ${esc(cs.group)}</div>
              <h2>${esc(cs.name)}</h2>
              <p class="muted">${[cs.nick, cs.prob ? 'Probability ' + cs.prob : ''].filter(Boolean).map(esc).join(' · ')}</p>
            </div>
          </div>
          <div>
            <div class="label">Algorithms · click one to play it</div>
            <ol class="alg-list">
              ${algs.map((a, i) => `<li class="alg-row${i === 0 ? ' on' : ''}" data-i="${i}" tabindex="0">
                <code>${esc(a)}</code><span class="alg-len">${moveCount(a)} moves</span>
                <button class="btn sm" data-copy="${i}" aria-label="Copy algorithm">Copy</button></li>`).join('')}
            </ol>
          </div>
          <div class="setup-box">
            <div class="label">Setup from solved (yellow top, green front)</div>
            <code>${esc(algToString(setupScramble(cs.algs[0])))}</code>
          </div>
          <div>
            <div class="label" style="margin-bottom:6px">Your progress</div>
            <div class="seg status-seg" role="group" aria-label="Learning status">
              ${STATUS_LABELS.map((l, i) => `<button data-st="${i}" class="${i === st ? 'on' : ''}">${l}</button>`).join('')}
            </div>
          </div>
          <div class="cm-actions">
            <button class="btn primary" data-train>Practice in trainer</button>
            <span class="muted" style="font-size:13px">Keys: <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Space</kbd> play</span>
          </div>
        </div>`;
      const player = new root.AlgPlayer(node.querySelector('.cm-player'));
      Modal.open(node, {
        label: cs.name,
        onClose: () => player.destroy(),
        onKey: (e) => {
          if (e.target.closest('input, select, textarea')) return;
          if (e.key === 'ArrowRight') { e.preventDefault(); player.forward(); }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); player.back(); }
          else if (e.code === 'Space' && !e.target.closest('button, .alg-row')) { e.preventDefault(); player.toggle(); }
        },
      });
      player.load(algs[0], setup);

      const select = (i) => {
        node.querySelectorAll('.alg-row').forEach((r) => r.classList.toggle('on', +r.dataset.i === i));
        player.load(algs[i], setup);
      };
      node.addEventListener('click', (e) => {
        const cp = e.target.closest('[data-copy]');
        if (cp) { e.stopPropagation(); copyText(algs[+cp.dataset.copy].replace(/[()]/g, '')); return; }
        const row = e.target.closest('.alg-row');
        if (row) { select(+row.dataset.i); return; }
        const sb = e.target.closest('[data-st]');
        if (sb) {
          Status.set(cs.id, +sb.dataset.st);
          node.querySelectorAll('[data-st]').forEach((b) => b.classList.toggle('on', b === sb));
          return;
        }
        if (e.target.closest('[data-train]')) {
          Modal.close(true);
          root.TrainerPage.trainCase(cs);
        }
      });
      node.addEventListener('keydown', (e) => {
        const row = e.target.closest('.alg-row');
        if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(+row.dataset.i); }
      });
    },
  };

  /* ---------- algorithms page ---------- */
  const LibraryPage = {
    inited: false,
    set: Store.get('libSet', 'pll'),
    filter: 'all',
    query: '',

    init() {
      if (this.inited) return;
      this.inited = true;
      $('#libSets').addEventListener('click', (e) => {
        const b = e.target.closest('[data-set]');
        if (b) location.hash = '#/algs/' + b.dataset.set;
      });
      $('#libFilter').addEventListener('click', (e) => {
        const b = e.target.closest('[data-filter]');
        if (!b) return;
        this.filter = b.dataset.filter;
        this.render();
      });
      $('#libSearch').addEventListener('input', (e) => { this.query = e.target.value.trim().toLowerCase(); this.render(); });
      bindCards($('#libGrid'));
      document.addEventListener('statuschange', () => {
        if (!$('#view-algs').classList.contains('on')) return;
        if (this.filter !== 'all') this.render();
        else { refreshStatusButtons($('#libGrid')); this.renderProgress(); }
      });
    },

    enter(sub) {
      this.init();
      if (sub && ALGS.SETS[sub] && ['f2l', 'oll', 'pll'].includes(sub)) this.set = sub;
      Store.set('libSet', this.set);
      root.App.activeTimer = null;
      this.render();
    },
    leave() {},

    renderProgress() {
      const cases = ALGS.SETS[this.set].cases;
      const learned = cases.filter((c) => Status.get(c.id) === 2).length;
      const learning = cases.filter((c) => Status.get(c.id) === 1).length;
      const pct = (n) => (n / cases.length) * 100;
      $('#libProgress').innerHTML = `
        <span><b>${learned}</b> of ${cases.length} learned</span>
        <div class="progress-bar" role="img" aria-label="${learned} learned, ${learning} learning, ${cases.length - learned - learning} not started">
          ${learned ? `<i class="p-learned" style="width:${pct(learned)}%"></i>` : ''}${learning ? `<i class="p-learning" style="width:${pct(learning)}%"></i>` : ''}
        </div>
        <span><i class="legend-dot" style="background:var(--ready)"></i>Learned</span>
        <span><i class="legend-dot" style="background:var(--learning)"></i>Learning (${learning})</span>
        <span class="muted">Click the circle on a card to change its status</span>`;
    },

    render() {
      $$('#libSets [data-set]').forEach((b) => b.classList.toggle('on', b.dataset.set === this.set));
      $$('#libFilter [data-filter]').forEach((b) => b.classList.toggle('on', b.dataset.filter === this.filter));
      const set = ALGS.SETS[this.set];
      $('#libIntro').textContent = {
        f2l: 'All 41 cases for pairing a corner and edge into the front-right slot, grouped by where the two pieces are (numbering is this site\'s own). Learn F2L intuitively first, then use these to fill gaps and find better solutions.',
        oll: 'All 57 cases for orienting the last layer so the whole top is yellow. Cases marked 2-look are the 7 corner cases beginners learn first.',
        pll: 'All 21 cases for permuting the last layer. Cases marked 2-look are the 6 algorithms used in 2-look PLL.',
      }[this.set];
      this.renderProgress();

      const q = this.query;
      const want = { all: null, todo: 0, learning: 1, learned: 2 }[this.filter];
      const cases = set.cases.filter((c) => {
        if (want != null && Status.get(c.id) !== want) return false;
        if (!q) return true;
        const hay = [c.name, c.nick, c.group, c.short || '', c.algs.join(' '), c.twoLook ? '2-look 2look' : ''].join(' ').toLowerCase();
        return q.split(/\s+/).every((t) => hay.includes(t) || hay.replace(/\s+/g, '').includes(t));
      });
      if (!cases.length) {
        $('#libGrid').innerHTML = '<div class="lib-empty">No cases match. Try a different search or filter.</div>';
        return;
      }
      const groups = [];
      for (const c of cases) {
        let g = groups.find((x) => x.name === c.group);
        if (!g) groups.push((g = { name: c.group, cases: [] }));
        g.cases.push(c);
      }
      $('#libGrid').innerHTML = groups.map((g) => `
        <div class="group-title"><h3>${esc(g.name)}</h3><span>${g.cases.length} case${g.cases.length === 1 ? '' : 's'}</span></div>
        <div class="case-grid">${g.cases.map(caseCard).join('')}</div>`).join('');
    },
  };

  root.CaseView = CaseView;
  root.LibraryPage = LibraryPage;
  root.alignAlg = alignAlg;
})(window);
