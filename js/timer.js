/*
 * timer.js — stackmat-style timer engine and the Timer page.
 */
(function (root) {
  'use strict';
  const { Store, $, esc, fmtTime, fmtAvg, Stats, toast, copyText } = root.UI;
  const { Cube, randomScramble, algToString } = root.CubeLib;

  const DEFAULT_SETTINGS = { inspection: false, holdMs: 300, hideUI: true, hideTime: false, showNet: true, bg: 'none', bgMotion: true, bgAll: true, font: 'classic' };
  const Settings = Object.assign({}, DEFAULT_SETTINGS, Store.get('settings', {}));

  /** An event's timeStamp if it is usable (same clock as performance.now), else now. */
  function eventTime(ts) {
    const now = performance.now();
    return typeof ts === 'number' && ts > 0 && ts <= now && now - ts < 1000 ? ts : now;
  }

  /* ================================================================
     Timer engine
     states: idle → (pre-inspect → inspect) → holding → ready → running → stopped → idle
     ================================================================ */
  class TimerEngine {
    constructor(opts) {
      this.zone = opts.zone;
      this.display = opts.display;
      this.badge = opts.badge || null;
      this.useInspection = opts.inspection || (() => false);
      this.onStart = opts.onStart || (() => {});
      this.onStop = opts.onStop || (() => {});
      this.onState = opts.onState || (() => {});
      this.state = 'idle';
      this.inspStart = 0;
      this.penalty = 0;
      this.raf = 0;
      this.idleText = '0.00';
    }

    set(state) {
      this.state = state;
      this.zone.dataset.state = state;
      this.onState(state, this);
    }

    /** Every write to the big time goes through here, so the chosen font can style it. */
    show(text) {
      if (root.TimerFont) root.TimerFont.render(this.display, text);
      else this.display.textContent = text;
    }

    showIdle(text) {
      if (text != null) this.idleText = text;
      this.show(this.idleText);
      this.display.classList.remove('warn', 'late');
      if (this.badge) this.badge.textContent = '';
    }

    /** ts: the input event's timeStamp, so a busy frame can't delay the start or stop. */
    press(ts) {
      const now = eventTime(ts);
      if (this.state === 'idle') {
        if (this.useInspection()) this.set('pre-inspect');
        else this.beginHold();
      } else if (this.state === 'inspect') {
        this.beginHold();
      } else if (this.state === 'running') {
        this.stop(now);
      }
    }

    release(ts) {
      const now = eventTime(ts);
      if (this.state === 'pre-inspect') {
        this.inspStart = now;
        this.set('inspect');
        this.loop();
      } else if (this.state === 'holding') {
        clearTimeout(this.holdTimer);
        if (this.inspStart) this.set('inspect');
        else { this.set('idle'); this.showIdle(); }
      } else if (this.state === 'ready') {
        this.startSolve(now);
      } else if (this.state === 'stopped') {
        this.set('idle');
      }
    }

    beginHold() {
      clearTimeout(this.holdTimer);
      this.set('holding');
      if (!this.inspStart) { this.show('0.00'); this.display.classList.remove('warn', 'late'); }
      const ms = Settings.holdMs;
      if (ms <= 0) this.set('ready');
      else this.holdTimer = setTimeout(() => { if (this.state === 'holding') this.set('ready'); }, ms);
    }

    startSolve(now) {
      if (now == null) now = performance.now();
      this.penalty = 0;
      if (this.inspStart) {
        const e = (now - this.inspStart) / 1000;
        if (e > 17) this.penalty = 2;
        else if (e > 15) this.penalty = 1;
      }
      this.inspStart = 0;
      this.t0 = now;
      this.display.classList.remove('warn', 'late');
      if (this.badge) this.badge.textContent = this.penalty === 1 ? '+2 inspection' : this.penalty === 2 ? 'DNF inspection' : '';
      this.set('running');
      this.onStart();
      this.loop();
    }

    stop(now) {
      cancelAnimationFrame(this.raf);
      const ms = Math.max(0, Math.round(now - this.t0));
      this.set('stopped');
      const res = { t: ms, p: this.penalty };
      this.showIdle(res.p === 2 ? 'DNF' : fmtTime(ms + (res.p === 1 ? 2000 : 0)) + (res.p === 1 ? '+' : ''));
      this.onStop(res);
    }

    /** Window lost focus mid-hold: go back without starting. */
    abortHold() {
      if (this.state !== 'holding' && this.state !== 'ready') return;
      clearTimeout(this.holdTimer);
      if (this.inspStart) this.set('inspect');
      else { this.set('idle'); this.showIdle(); }
    }

    cancel() {
      if (['pre-inspect', 'inspect', 'holding', 'ready'].includes(this.state)) {
        clearTimeout(this.holdTimer);
        cancelAnimationFrame(this.raf);
        this.inspStart = 0;
        this.set('idle');
        this.showIdle();
      }
    }

    loop() {
      cancelAnimationFrame(this.raf);
      const tick = () => {
        const now = performance.now();
        if (this.state === 'running') {
          this.show(Settings.hideTime && this.zone.dataset.hideable !== 'no' ? 'solve' : fmtTime(now - this.t0));
        } else if (this.inspStart && ['inspect', 'holding', 'ready'].includes(this.state)) {
          const e = (now - this.inspStart) / 1000;
          this.show(e < 15 ? String(Math.max(1, Math.ceil(15 - e))) : e < 17 ? '+2' : 'DNF');
          this.display.classList.toggle('warn', e >= 8 && e < 12);
          this.display.classList.toggle('late', e >= 12);
          if (this.badge) this.badge.textContent = e >= 12 ? '12 seconds' : e >= 8 ? '8 seconds' : 'Inspection';
        } else return;
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }

    get busy() { return this.state !== 'idle' && this.state !== 'stopped'; }
  }

  /* ================================================================
     Sessions — shared by the Timer and Solves pages. Every change goes
     through changed(), which saves and fires a "sessionschange" event.
     ================================================================ */
  const Sessions = {
    data: null,
    load() {
      const d = Store.get('sessions', null);
      if (d && Array.isArray(d.list) && d.list.length) this.data = d;
      else this.data = { list: [{ id: 's' + Date.now(), name: 'Session 1', solves: [] }], current: null };
      if (!this.data.list.find((s) => s.id === this.data.current)) this.data.current = this.data.list[0].id;
    },
    save() {
      if (!Store.set('sessions', this.data)) toast('Could not save — browser storage is unavailable');
    },
    changed() {
      this.save();
      document.dispatchEvent(new CustomEvent('sessionschange'));
    },
    get current() { return this.data.list.find((s) => s.id === this.data.current); },
    select(id) {
      if (id === this.data.current || !this.data.list.some((s) => s.id === id)) return;
      this.data.current = id;
      this.changed();
    },
    add(solve) { this.current.solves.push(solve); this.changed(); },
    setPenalty(i, p) {
      const sv = this.current.solves[i];
      if (!sv || sv.p === p) return;
      sv.p = p;
      this.changed();
    },
    /** Remove solves (indices into the current session); returns what undo needs. */
    remove(indices) {
      const sess = this.current;
      const idx = Array.from(new Set(indices)).filter((i) => sess.solves[i]).sort((a, b) => a - b);
      const removed = idx.map((i) => ({ i, solve: sess.solves[i] }));
      for (let k = idx.length - 1; k >= 0; k--) sess.solves.splice(idx[k], 1);
      if (removed.length) this.changed();
      return { sess, removed };
    },
    restore(batch) {
      if (!this.data.list.includes(batch.sess)) return false;
      // ascending original positions put every solve back exactly where it was
      for (const r of batch.removed) batch.sess.solves.splice(Math.min(r.i, batch.sess.solves.length), 0, r.solve);
      this.changed();
      return true;
    },
    removeWithUndo(indices) {
      const batch = this.remove(indices);
      const n = batch.removed.length;
      if (!n) return;
      const what = n === 1 ? 'Solve' : n + ' solves';
      toast(`${what} deleted`, {
        action: 'Undo',
        onAction: () => { if (this.restore(batch)) toast(`${what} restored`); },
      });
    },
  };
  Sessions.load();

  /* ================================================================
     Chart: single / ao5 / ao12 over solve number
     ================================================================ */
  function niceStep(range, target) {
    const raw = range / target;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const m of [1, 2, 5, 10]) if (m * mag >= raw) return m * mag;
    return 10 * mag;
  }
  function fmtAxis(sec) {
    sec = parseFloat(sec.toFixed(2));
    if (sec >= 60) {
      const m = Math.floor(sec / 60), s = parseFloat((sec - m * 60).toFixed(2));
      return m + ':' + (s < 10 ? '0' : '') + s;
    }
    return String(sec);
  }

  function renderChart(box, solves) {
    const effs = solves.map(Stats.eff);
    const N = effs.length;
    if (N < 2) {
      box.innerHTML = '<div class="chart-empty">Your progress chart appears after a couple of solves.</div>';
      return;
    }
    const start = Math.max(0, N - 100);
    const ao5 = Stats.rolling(effs, 5), ao12 = Stats.rolling(effs, 12);
    const series = [
      { name: 'Single', cls: 's1', vals: effs },
      { name: 'ao5', cls: 's2', vals: ao5 },
      { name: 'ao12', cls: 's3', vals: ao12 },
    ];
    const ok = (v) => v != null && isFinite(v);
    let lo = Infinity, hi = -Infinity;
    for (const s of series) for (let i = start; i < N; i++) if (ok(s.vals[i])) { lo = Math.min(lo, s.vals[i]); hi = Math.max(hi, s.vals[i]); }
    if (!isFinite(lo)) { box.innerHTML = '<div class="chart-empty">No finished solves to plot yet.</div>'; return; }
    lo /= 1000; hi /= 1000;
    if (hi - lo < 1) { const c = (hi + lo) / 2; lo = c - 0.5; hi = c + 0.5; }
    const step = niceStep(hi - lo, 4);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;

    const W = Math.max(240, box.clientWidth), H = 180;
    const m = { l: 38, r: 10, t: 10, b: 24 };
    const span = Math.max(1, N - 1 - start);
    const x = (i) => m.l + ((i - start) / span) * (W - m.l - m.r);
    const y = (ms) => m.t + (1 - (ms / 1000 - lo) / (hi - lo)) * (H - m.t - m.b);

    let svg = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Solve times chart">`;
    for (let v = lo; v <= hi + 1e-9; v += step) {
      const yy = m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
      svg += `<line class="chart-grid" x1="${m.l}" x2="${W - m.r}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}"/>`;
      svg += `<text class="chart-axis" x="${m.l - 6}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end">${fmtAxis(v)}</text>`;
    }
    svg += `<text class="chart-axis" x="${m.l}" y="${H - 6}">#${start + 1}</text>`;
    svg += `<text class="chart-axis" x="${W - m.r}" y="${H - 6}" text-anchor="end">#${N}</text>`;
    for (const s of series) {
      let d = '', pen = false;
      for (let i = start; i < N; i++) {
        if (!ok(s.vals[i])) { pen = false; continue; }
        d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s.vals[i]).toFixed(1);
        pen = true;
      }
      if (d) svg += `<path class="chart-line ${s.cls}" d="${d}"/>`;
      const last = s.vals[N - 1];
      if (ok(last)) svg += `<circle class="chart-dot ${s.cls}" cx="${x(N - 1).toFixed(1)}" cy="${y(last).toFixed(1)}" r="4"/>`;
    }
    svg += `<g class="chart-hover" visibility="hidden"><line class="chart-cross" y1="${m.t}" y2="${H - m.b}"/>` +
      series.map((s) => `<circle class="chart-dot ${s.cls}" r="4"/>`).join('') + '</g>';
    svg += `<rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent" class="chart-hit"/>`;
    svg += '</svg>';
    box.innerHTML = svg + '<div class="chart-tip" hidden></div>';

    const svgEl = box.querySelector('svg');
    const hover = box.querySelector('.chart-hover');
    const tip = box.querySelector('.chart-tip');
    const dots = hover.querySelectorAll('circle');
    const cross = hover.querySelector('line');
    const show = (clientX) => {
      const r = svgEl.getBoundingClientRect();
      const px = ((clientX - r.left) / r.width) * W;
      const i = Math.max(start, Math.min(N - 1, Math.round(start + ((px - m.l) / (W - m.l - m.r)) * span)));
      const xx = x(i);
      cross.setAttribute('x1', xx); cross.setAttribute('x2', xx);
      series.forEach((s, k) => {
        const v = s.vals[i];
        dots[k].setAttribute('visibility', ok(v) ? 'visible' : 'hidden');
        if (ok(v)) { dots[k].setAttribute('cx', xx); dots[k].setAttribute('cy', y(v)); }
      });
      hover.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.innerHTML = `<div class="tip-title">Solve #${i + 1}</div>` + series.map((s, k) =>
        `<div class="tip-row"><i class="key k${k + 1}"></i><b>${s.vals[i] == null ? '–' : (k ? fmtAvg(s.vals[i]) : Stats.fmtSolve(solves[i]))}</b><span>${s.name}</span></div>`).join('');
      const tx = (xx / W) * r.width;
      const tw = tip.offsetWidth;
      tip.style.left = Math.min(r.width - tw, Math.max(0, tx + 12 + tw > r.width ? tx - tw - 12 : tx + 12)) + 'px';
      tip.style.top = '6px';
    };
    const hide = () => { hover.setAttribute('visibility', 'hidden'); tip.hidden = true; };
    svgEl.addEventListener('pointermove', (e) => show(e.clientX));
    svgEl.addEventListener('pointerleave', hide);
  }

  /* ================================================================
     Timer page
     ================================================================ */
  const RECENT = 5;

  const TimerPage = {
    inited: false,
    scramble: '',
    shown: null, // the solve whose time is on the display (null = "0.00")

    init() {
      if (this.inited) return;
      this.inited = true;
      const zone = $('#timerZone');
      this.timer = new TimerEngine({
        zone,
        display: $('#timeDisplay'),
        badge: $('#inspectBadge'),
        inspection: () => Settings.inspection,
        onStart: () => { $('#lastActions').classList.add('off'); },
        onStop: (res) => this.record(res),
        onState: (st) => root.App.timerState(st, Settings.hideUI),
      });
      root.App.bindTouch(zone, () => this.timer);

      $('#scrNext').addEventListener('click', () => this.newScramble());
      $('#scrCopy').addEventListener('click', () => copyText(this.scramble));
      $('#lastActions').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        const i = this.current().solves.length - 1;
        if (!b || i < 0) return;
        if (b.dataset.del != null) Sessions.removeWithUndo([i]);
        else Sessions.setPenalty(i, +b.dataset.pen);
      });
      $('#sessionSelect').addEventListener('change', (e) => Sessions.select(e.target.value));
      $('#sessionNew').addEventListener('click', () => {
        const name = prompt('Name for the new session:', 'Session ' + (Sessions.data.list.length + 1));
        if (name == null) return;
        const s = { id: 's' + Date.now(), name: name.trim() || 'Session', solves: [] };
        Sessions.data.list.push(s);
        Sessions.data.current = s.id;
        Sessions.changed();
      });
      $('#sessionRename').addEventListener('click', () => {
        const s = this.current();
        const name = prompt('Rename session:', s.name);
        if (name == null || !name.trim()) return;
        s.name = name.trim();
        Sessions.changed();
      });
      $('#sessionDelete').addEventListener('click', () => {
        const s = this.current();
        const msg = Sessions.data.list.length === 1
          ? `Clear all ${s.solves.length} solves in "${s.name}"?`
          : `Delete "${s.name}" and its ${s.solves.length} solves?`;
        if (!confirm(msg)) return;
        if (Sessions.data.list.length === 1) s.solves = [];
        else {
          Sessions.data.list = Sessions.data.list.filter((x) => x !== s);
          Sessions.data.current = Sessions.data.list[0].id;
        }
        Sessions.changed();
      });
      $('#recentStrip').addEventListener('click', (e) => {
        const b = e.target.closest('[data-i]');
        if (b) root.SolveView.open(+b.dataset.i);
      });
      $('#bgPick').addEventListener('click', () => root.Backdrop.openPicker());
      document.addEventListener('sessionschange', () => this.render());

      if (root.ResizeObserver) {
        let w = 0;
        new ResizeObserver(() => {
          const nw = $('#chart').clientWidth;
          if (nw && Math.abs(nw - w) > 4) { w = nw; this.renderChart(); }
        }).observe($('#chart'));
      }
      this.newScramble();
      this.render();
    },

    enter() {
      this.init();
      root.App.activeTimer = this.timer;
      this.updateHint(); // settings may have changed on the Settings page
      $('#scrNet').hidden = !Settings.showNet;
      this.renderChart();
    },
    leave() { this.timer.cancel(); },

    current() { return Sessions.current; },

    updateHint() {
      const touch = matchMedia('(pointer: coarse)').matches;
      const key = touch ? 'Touch and hold here' : 'Hold <kbd>Space</kbd>';
      const hold = Settings.holdMs > 0 ? ' until the time turns green, then release to start' : ', release to start';
      $('#timerHint').innerHTML = Settings.inspection
        ? `${touch ? 'Tap' : 'Press <kbd>Space</kbd>'} to start 15s inspection · ${key.toLowerCase()}${hold}`
        : key + hold + ` · ${touch ? 'tap' : 'any key'} to stop`;
    },

    newScramble() {
      this.scramble = algToString(randomScramble(25));
      $('#scramble').textContent = this.scramble;
      $('#scrNet').innerHTML = root.Diagrams.netSVG(new Cube().apply(this.scramble), 'wca');
      // a longer scramble can wrap onto another line and move the time down a little
      if (root.Backdrop) root.Backdrop.relayout();
    },

    record(res) {
      const solves = this.current().solves;
      const prev = solves.map(Stats.eff).filter(isFinite);
      const solve = { t: res.t, p: res.p, s: this.scramble, d: Date.now() };
      this.shown = solve;
      this.newScramble();
      Sessions.add(solve);
      if (res.p !== 2 && prev.length && Stats.eff(solve) < Math.min.apply(null, prev)) toast('New personal best single!');
    },

    /** Keep the big display and the +2/DNF buttons in step with the session. */
    syncDisplay(solves) {
      if (this.timer.busy) return;
      const last = solves[solves.length - 1];
      const showing = !!last && last === this.shown;
      this.timer.showIdle(showing ? Stats.fmtSolve(last) : '0.00');
      const la = $('#lastActions');
      la.classList.toggle('off', !showing); // keeps its space, so the time never jumps
      if (showing) la.querySelectorAll('[data-pen]').forEach((b) => b.classList.toggle('on', +b.dataset.pen === last.p));
    },

    render() {
      const sess = this.current();
      const solves = sess.solves;
      const effs = solves.map(Stats.eff);

      $('#sessionSelect').innerHTML = Sessions.data.list.map((s) =>
        `<option value="${esc(s.id)}"${s.id === sess.id ? ' selected' : ''}>${esc(s.name)} (${s.solves.length})</option>`).join('');
      this.syncDisplay(solves);

      // stats table
      const rows = [['Single', 1], ['mo3', 3], ['ao5', 5], ['ao12', 12], ['ao50', 50], ['ao100', 100]];
      $('#statsBody').innerHTML = rows.map(([label, n]) => {
        let cur, best;
        if (n === 1) {
          cur = effs.length ? effs[effs.length - 1] : null;
          best = Stats.best(effs);
        } else {
          const roll = Stats.rolling(effs, n);
          cur = roll.length ? roll[roll.length - 1] : null;
          best = Stats.best(roll);
        }
        const f = n === 1 ? fmtTime : fmtAvg;
        return `<tr><td>${label}</td><td>${f(cur)}</td><td>${f(best)}</td></tr>`;
      }).join('');
      const finite = effs.filter(isFinite);
      $('#statCount').textContent = solves.length + (solves.length !== finite.length ? ` (${solves.length - finite.length} DNF)` : '');
      $('#statMean').textContent = finite.length ? fmtAvg(finite.reduce((a, b) => a + b, 0) / finite.length) : '–';

      // quick stats
      $('#qsAo5').textContent = fmtAvg(Stats.avgAt(effs, 5, effs.length - 1));
      $('#qsAo12').textContent = fmtAvg(Stats.avgAt(effs, 12, effs.length - 1));
      $('#qsBest').textContent = fmtTime(Stats.best(effs));
      $('#qsCount').textContent = String(solves.length);

      // recent solves, newest first
      const best = Stats.best(effs);
      if (!solves.length) {
        $('#recentStrip').innerHTML = '<span class="recent-empty">Your times will appear here</span>';
      } else {
        let out = '';
        for (let i = solves.length - 1; i >= Math.max(0, solves.length - RECENT); i--) {
          out += `<button class="time-chip${effs[i] === best && isFinite(best) ? ' best' : ''}" data-i="${i}" title="Solve #${i + 1}">${Stats.fmtSolve(solves[i])}</button>`;
        }
        $('#recentStrip').innerHTML = out + `<a href="#/solves" class="panel-link" id="recentAll">${solves.length > RECENT ? `All ${solves.length} solves` : 'All solves'} →</a>`;
      }
      this.renderChart();
    },

    renderChart() {
      const box = $('#chart');
      if (!box || !box.offsetParent) return;
      renderChart(box, this.current().solves);
    },
  };

  root.TimerEngine = TimerEngine;
  root.TimerPage = TimerPage;
  root.TimerSettings = Settings;
  root.Sessions = Sessions;
})(window);
