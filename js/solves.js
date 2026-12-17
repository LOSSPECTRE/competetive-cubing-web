/*
 * solves.js — the Solves page (browse, penalise and delete solves) and the
 * solve detail dialog shared with the Timer page.
 */
(function (root) {
  'use strict';
  const { $, esc, Store, fmtTime, fmtAvg, Stats, copyText, Modal } = root.UI;
  const { Cube } = root.CubeLib;
  const Sessions = root.Sessions;

  const PAGE = 200; // rows rendered at a time
  const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>';

  const fmtDate = (d) => (d ? new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

  /* ---------- solve detail dialog ---------- */
  const SolveView = {
    open(i) {
      const sv = Sessions.current.solves[i];
      if (!sv) return;
      const idx = () => Sessions.current.solves.indexOf(sv);
      const date = sv.d ? new Date(sv.d).toLocaleString() : '';
      const body = Modal.open(`
        <div class="solve-detail">
          <div>
            <div class="label">Solve #${i + 1}${date ? ' · ' + esc(date) : ''}</div>
            <div class="sd-time">${Stats.fmtSolve(sv)}</div>
          </div>
          <div class="seg" role="group" aria-label="Penalty">
            <button data-pen="0" class="${sv.p === 0 ? 'on' : ''}">No penalty</button>
            <button data-pen="1" class="${sv.p === 1 ? 'on' : ''}">+2</button>
            <button data-pen="2" class="${sv.p === 2 ? 'on' : ''}">DNF</button>
          </div>
          <div>
            <div class="label">Scramble</div>
            <div class="sd-scramble">${esc(sv.s || '—')}</div>
          </div>
          ${sv.s ? `<div class="sd-net">${root.Diagrams.netSVG(new Cube().apply(sv.s), 'wca')}</div>` : ''}
          <div class="cm-actions">
            <button class="btn" data-copy${sv.s ? '' : ' disabled'}>Copy scramble</button>
            <button class="btn danger" data-delete>Delete solve</button>
          </div>
        </div>`, { narrow: true, label: 'Solve details' });
      body.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.pen != null) {
          Sessions.setPenalty(idx(), +b.dataset.pen);
          body.querySelectorAll('[data-pen]').forEach((x) => x.classList.toggle('on', x === b));
          body.querySelector('.sd-time').textContent = Stats.fmtSolve(sv);
        } else if (b.dataset.copy != null) copyText(sv.s);
        else if (b.dataset.delete != null) {
          Modal.close();
          Sessions.removeWithUndo([idx()]);
        }
      });
    },
  };

  /* ---------- Solves page ---------- */
  const SORTS = {
    new: (a, b) => b.i - a.i,
    old: (a, b) => a.i - b.i,
    fast: (a, b) => a.e - b.e || a.i - b.i,
    slow: (a, b) => b.e - a.e || b.i - a.i,
  };

  const SolvesPage = {
    inited: false,
    sort: Store.get('svSort', 'new'),
    limit: PAGE,
    selected: new Set(), // solve objects, so selection survives re-sorting

    init() {
      if (this.inited) return;
      this.inited = true;
      if (!SORTS[this.sort]) this.sort = 'new';
      $('#svSort').value = this.sort;

      $('#svSession').addEventListener('change', (e) => {
        this.selected.clear();
        this.limit = PAGE;
        Sessions.select(e.target.value);
      });
      $('#svSort').addEventListener('change', (e) => {
        this.sort = e.target.value;
        Store.set('svSort', this.sort);
        this.limit = PAGE;
        this.render();
      });
      $('#svAll').addEventListener('change', (e) => {
        const solves = Sessions.current.solves;
        this.selected = new Set(e.target.checked ? solves : []);
        this.render();
      });
      $('#svClearSel').addEventListener('click', () => { this.selected.clear(); this.render(); });
      $('#svDeleteSel').addEventListener('click', () => {
        const solves = Sessions.current.solves;
        const idx = solves.map((s, i) => (this.selected.has(s) ? i : -1)).filter((i) => i >= 0);
        if (!idx.length) return;
        if (idx.length > 1 && !confirm(`Delete ${idx.length === solves.length ? 'all ' : ''}${idx.length} solves? You can undo this straight after.`)) return;
        this.selected.clear();
        Sessions.removeWithUndo(idx);
      });
      $('#svMore').addEventListener('click', (e) => {
        if (!e.target.closest('button')) return;
        this.limit += PAGE;
        this.render();
      });

      const body = $('#svBody');
      body.addEventListener('change', (e) => {
        const cb = e.target.closest('[data-sel]');
        if (!cb) return;
        const sv = Sessions.current.solves[+cb.closest('tr').dataset.i];
        if (cb.checked) this.selected.add(sv); else this.selected.delete(sv);
        cb.closest('tr').classList.toggle('sel', cb.checked);
        this.renderSelection();
      });
      body.addEventListener('click', (e) => {
        const tr = e.target.closest('tr[data-i]');
        if (!tr || e.target.closest('.sv-check')) return;
        const i = +tr.dataset.i;
        const pen = e.target.closest('[data-pen]');
        if (pen) {
          const p = +pen.dataset.pen;
          Sessions.setPenalty(i, Sessions.current.solves[i].p === p ? 0 : p);
        } else if (e.target.closest('[data-del]')) {
          Sessions.removeWithUndo([i]);
        } else SolveView.open(i);
      });

      document.addEventListener('sessionschange', () => {
        const solves = new Set(Sessions.current.solves);
        for (const s of this.selected) if (!solves.has(s)) this.selected.delete(s);
        if ($('#view-solves').classList.contains('on')) this.render();
      });
    },

    enter() {
      this.init();
      root.App.activeTimer = null;
      this.render();
    },
    leave() { this.selected.clear(); },

    renderSelection() {
      const total = Sessions.current.solves.length;
      const n = this.selected.size;
      const all = $('#svAll');
      all.checked = total > 0 && n === total;
      all.indeterminate = n > 0 && n < total;
      all.disabled = !total;
      $('#svSelBar').classList.toggle('has-sel', n > 0);
      $('#svSelCount').textContent = !n ? 'Tick solves to delete several at once' : n === 1 ? '1 solve selected' : `${n} solves selected`;
      $('#svClearSel').disabled = !n;
      $('#svDeleteSel').disabled = !n;
      $('#svDeleteSel').textContent = n > 1 ? `Delete ${n} solves` : 'Delete selected';
    },

    render() {
      const sess = Sessions.current;
      const solves = sess.solves;
      const effs = solves.map(Stats.eff);

      $('#svSession').innerHTML = Sessions.data.list.map((s) =>
        `<option value="${esc(s.id)}"${s.id === sess.id ? ' selected' : ''}>${esc(s.name)} (${s.solves.length})</option>`).join('');

      // summary
      const finite = effs.filter(isFinite);
      const dnf = solves.length - finite.length;
      const best = Stats.best(effs);
      $('#svCount').textContent = String(solves.length);
      $('#svCountNote').textContent = dnf ? `${dnf} DNF` : '';
      $('#svBest').textContent = fmtTime(best);
      $('#svBestAo5').textContent = fmtAvg(Stats.best(Stats.rolling(effs, 5)));
      $('#svMean').textContent = finite.length ? fmtAvg(finite.reduce((a, b) => a + b, 0) / finite.length) : '–';

      this.renderSelection();
      $('#svSort').disabled = solves.length < 2;

      if (!solves.length) {
        $('#svBody').innerHTML = `<tr><td colspan="8" class="solves-empty">No solves in “${esc(sess.name)}” yet. <a href="#/timer">Go to the timer</a> to add some.</td></tr>`;
        $('#svMore').innerHTML = '';
        return;
      }

      const r5 = Stats.rolling(effs, 5), r12 = Stats.rolling(effs, 12);
      const order = solves.map((s, i) => ({ i, e: effs[i] })).sort(SORTS[this.sort]);
      const shown = order.slice(0, this.limit);
      $('#svBody').innerHTML = shown.map(({ i }) => {
        const sv = solves[i];
        const sel = this.selected.has(sv);
        const n = i + 1;
        return `<tr data-i="${i}"${sel ? ' class="sel"' : ''}>
          <td class="sv-check"><label class="sv-hit"><input type="checkbox" data-sel aria-label="Select solve ${n}"${sel ? ' checked' : ''}></label></td>
          <td class="sv-num">${n}</td>
          <td class="sv-time"><button class="sv-open${effs[i] === best && isFinite(best) ? ' best' : ''}" title="Open solve ${n}">${Stats.fmtSolve(sv)}</button></td>
          <td>${fmtAvg(r5[i])}</td>
          <td class="sv-ao12">${fmtAvg(r12[i])}</td>
          <td class="sv-scr"><code title="${esc(sv.s || '')}">${esc(sv.s || '—')}</code></td>
          <td class="sv-date">${esc(fmtDate(sv.d))}</td>
          <td class="sv-acts">
            <button class="pen-btn${sv.p === 1 ? ' on' : ''}" data-pen="1" aria-pressed="${sv.p === 1}" aria-label="+2 penalty on solve ${n}">+2</button>
            <button class="pen-btn${sv.p === 2 ? ' on' : ''}" data-pen="2" aria-pressed="${sv.p === 2}" aria-label="DNF solve ${n}">DNF</button>
            <button class="icon-btn sm" data-del title="Delete solve ${n}" aria-label="Delete solve ${n}">${TRASH}</button>
          </td>
        </tr>`;
      }).join('');
      const left = order.length - shown.length;
      $('#svMore').innerHTML = left > 0
        ? `<button class="btn sm">Show ${Math.min(PAGE, left)} more</button><span class="muted">${shown.length} of ${order.length} shown</span>`
        : '';
    },
  };

  root.SolveView = SolveView;
  root.SolvesPage = SolvesPage;
})(window);
