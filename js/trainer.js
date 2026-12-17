/*
 * trainer.js — practise algorithm sets with case setups and per-case times.
 */
(function (root) {
  'use strict';
  const { $, $$, esc, Store, Status, caseDiagram, fmtTime, fmtAvg, toast } = root.UI;
  const { parseAlg, setupScramble, simplify, algToString, AUF } = root.CubeLib;
  const ALGS = root.ALGS;

  const TrainerPage = {
    inited: false,
    set: Store.get('trSet', 'pll'),
    selected: Store.get('trSelected', {}), // set -> [ids]
    stats: Store.get('trStats', {}), // id -> [ms...]
    showCase: Store.get('trShow', false),
    current: null,
    last: null,

    init() {
      if (this.inited) return;
      this.inited = true;
      const zone = $('#trZone');
      this.timer = new root.TimerEngine({
        zone,
        display: $('#trTime'),
        inspection: () => false,
        onStop: (res) => this.finish(res),
        onState: (st) => root.App.timerState(st, false),
      });
      root.App.bindTouch(zone, () => this.timer);

      $('#trSets').addEventListener('click', (e) => {
        const b = e.target.closest('[data-set]');
        if (!b) return;
        this.set = b.dataset.set;
        Store.set('trSet', this.set);
        this.last = null;
        this.render();
        this.next();
      });
      $('#trPick').addEventListener('click', () => {
        const p = $('#trPicker');
        p.hidden = !p.hidden;
        $('#trPick').setAttribute('aria-expanded', String(!p.hidden));
        if (!p.hidden) this.renderPicker();
      });
      const show = $('#trShow');
      show.checked = this.showCase;
      show.addEventListener('change', () => { this.showCase = show.checked; Store.set('trShow', this.showCase); this.renderCurrent(); });
      $('#trNext').addEventListener('click', () => this.next());
      $('#trReset').addEventListener('click', () => {
        if (!confirm('Clear trainer times for this set?')) return;
        for (const c of this.cases()) delete this.stats[c.id];
        Store.set('trStats', this.stats);
        this.renderStats();
      });
      $('#trPicker').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const all = this.cases().map((c) => c.id);
        let sel = new Set(this.selectedIds());
        if (b.dataset.pick) {
          const id = b.dataset.pick;
          if (sel.has(id)) sel.delete(id); else sel.add(id);
        } else if (b.dataset.sel === 'all') sel = new Set(all);
        else if (b.dataset.sel === 'none') sel = new Set();
        else if (b.dataset.sel === 'learning') sel = new Set(all.filter((id) => Status.get(id) === 1));
        else if (b.dataset.sel === 'unlearned') sel = new Set(all.filter((id) => Status.get(id) !== 2));
        else if (b.dataset.sel === 'learned') sel = new Set(all.filter((id) => Status.get(id) === 2));
        this.selected[this.set] = Array.from(sel);
        Store.set('trSelected', this.selected);
        this.renderPicker();
        this.renderCount();
        if (this.current && !sel.has(this.current.id)) this.next();
        else if (!this.current) this.next();
      });
      $('#trStatsBody').addEventListener('click', (e) => {
        const tr = e.target.closest('tr[data-case]');
        if (tr) root.CaseView.open(ALGS.byId[tr.dataset.case]);
      });
      $('#trLast').addEventListener('click', (e) => {
        if (e.target.closest('[data-open]') && this.last) root.CaseView.open(this.last.cs);
      });
    },

    enter() {
      this.init();
      root.App.activeTimer = this.timer;
      this.render();
      if (!this.current || !this.selectedIds().includes(this.current.id)) this.next();
    },
    leave() { this.timer.cancel(); },

    /** Open the trainer on one case from the library. */
    trainCase(cs) {
      const key = cs.set === 'eo' ? '2lo' : cs.set;
      this.set = key;
      Store.set('trSet', key);
      this.selected[key] = [cs.id];
      Store.set('trSelected', this.selected);
      this.current = null;
      this.last = null;
      if (location.hash !== '#/trainer') location.hash = '#/trainer';
      else this.enter();
      toast(`Training ${cs.name} — select more cases with “Choose cases”`);
    },

    cases() { return ALGS.SETS[this.set].cases; },
    selectedIds() {
      const ids = this.cases().map((c) => c.id);
      const sel = this.selected[this.set];
      return sel ? sel.filter((id) => ids.includes(id)) : ids;
    },

    next() {
      const ids = this.selectedIds();
      if (!ids.length) {
        this.current = null;
        $('#trScramble').textContent = 'Choose at least one case to practise.';
        this.renderCurrent();
        return;
      }
      let pool = ids;
      if (ids.length > 1 && this.current) pool = ids.filter((id) => id !== this.current.id);
      const cs = ALGS.byId[pool[Math.floor(Math.random() * pool.length)]];
      const pre = AUF[Math.floor(Math.random() * 4)], post = AUF[Math.floor(Math.random() * 4)];
      const scr = simplify(parseAlg(pre).concat(setupScramble(cs.algs[0]), parseAlg(post)));
      this.current = { id: cs.id, cs, scramble: algToString(scr) };
      $('#trScramble').textContent = this.current.scramble;
      this.timer.showIdle('0.00');
      this.renderCurrent();
    },

    resetStats() {
      this.stats = {};
      Store.set('trStats', this.stats);
      if (this.inited) this.renderStats();
    },

    finish(res) {
      if (!this.current) return;
      const { cs } = this.current;
      const list = this.stats[cs.id] || (this.stats[cs.id] = []);
      list.push(res.t);
      if (list.length > 50) list.splice(0, list.length - 50);
      Store.set('trStats', this.stats);
      this.last = { cs, t: res.t };
      this.renderLast();
      this.renderStats();
      this.next();
    },

    render() {
      $$('#trSets [data-set]').forEach((b) => b.classList.toggle('on', b.dataset.set === this.set));
      this.renderCount();
      if (!$('#trPicker').hidden) this.renderPicker();
      this.renderLast();
      this.renderStats();
      this.renderCurrent();
    },

    renderCount() {
      $('#trCount').textContent = `${this.selectedIds().length}/${this.cases().length}`;
    },

    renderPicker() {
      const sel = new Set(this.selectedIds());
      $('#trPickGrid').innerHTML = this.cases().map((c) => `
        <button class="pick-tile${sel.has(c.id) ? ' on' : ''}" data-pick="${esc(c.id)}" aria-pressed="${sel.has(c.id)}">
          <span class="case-diag">${caseDiagram(c)}</span>${esc(c.short || c.name.replace('OLL ', '#').replace('F2L ', '#'))}
        </button>`).join('');
    },

    renderCurrent() {
      const box = $('#trCurrent');
      if (!this.current) { box.innerHTML = ''; return; }
      const cs = this.current.cs;
      if (this.showCase) {
        box.className = 'tr-current';
        box.innerHTML = `<div class="tr-diag">${caseDiagram(cs)}</div>
          <div><div class="label">Current case</div><h3>${esc(cs.name)}${cs.nick ? ` <small class="muted">${esc(cs.nick)}</small>` : ''}</h3>
          <p class="muted" style="font-size:13.5px">Recall the algorithm, then time it.</p></div>`;
      } else {
        box.className = 'tr-current hidden-case';
        box.innerHTML = '<p class="muted" style="font-size:14px">Case hidden — recognise it on your cube. It is revealed after you stop the timer.</p>';
      }
    },

    renderLast() {
      const el = $('#trLast');
      if (!this.last) { el.hidden = true; return; }
      el.hidden = false;
      const { cs, t } = this.last;
      el.innerHTML = `<div class="tr-diag">${caseDiagram(cs)}</div>
        <div><div class="label">Last case</div><b>${esc(cs.name)}</b>${cs.nick ? ` <span class="muted">${esc(cs.nick)}</span>` : ''}
        <code>${esc(cs.algs[0])}</code>
        <button class="btn sm" data-open style="margin-top:8px">Open case</button></div>
        <div class="tr-last-time">${fmtTime(t)}</div>`;
    },

    renderStats() {
      const rows = this.cases().map((c) => {
        const l = this.stats[c.id] || [];
        const recent = l.slice(-12);
        const mean = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null;
        return { c, n: l.length, mean, best: l.length ? Math.min.apply(null, l) : null };
      }).filter((r) => r.n);
      rows.sort((a, b) => b.mean - a.mean);
      $('#trStatsBody').innerHTML = rows.length
        ? rows.map((r) => `<tr data-case="${esc(r.c.id)}" title="Open ${esc(r.c.name)}"><td>${esc(r.c.name)}</td><td>${r.n}</td><td>${fmtAvg(r.mean)}</td><td>${fmtTime(r.best)}</td></tr>`).join('')
        : '<tr><td colspan="4" class="solves-empty">Solve a few cases — your slowest cases will rise to the top.</td></tr>';
    },
  };

  root.TrainerPage = TrainerPage;
})(window);
