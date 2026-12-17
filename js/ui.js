/*
 * ui.js — shared helpers: storage, formatting, stats, modal, toast, case cards.
 */
(function (root) {
  'use strict';

  /* ---------- storage (never throws) ---------- */
  const PREFIX = 'cubelab:';
  const Store = {
    get(k, fallback) {
      try {
        const v = root.localStorage.getItem(PREFIX + k);
        return v == null ? fallback : JSON.parse(v);
      } catch (_) { return fallback; }
    },
    set(k, v) {
      try { root.localStorage.setItem(PREFIX + k, JSON.stringify(v)); return true; } catch (_) { return false; }
    },
    remove(k) {
      try { root.localStorage.removeItem(PREFIX + k); } catch (_) { /* ignore */ }
    },
  };

  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- time formatting ---------- */
  function fmtCs(cs) {
    const m = Math.floor(cs / 6000), s = Math.floor((cs % 6000) / 100), c = cs % 100;
    return (m ? m + ':' + String(s).padStart(2, '0') : String(s)) + '.' + String(c).padStart(2, '0');
  }
  /** Singles are truncated to hundredths (like stackmat timers). */
  function fmtTime(ms) {
    if (ms == null) return '–';
    if (!isFinite(ms)) return 'DNF';
    return fmtCs(Math.floor(ms / 10));
  }
  /** Averages are rounded to hundredths. */
  function fmtAvg(ms) {
    if (ms == null) return '–';
    if (!isFinite(ms)) return 'DNF';
    return fmtCs(Math.round(ms / 10));
  }

  /* ---------- solve statistics (WCA-style) ---------- */
  // solve: { t: ms, p: 0 | 1 (+2) | 2 (DNF), s: scramble, d: timestamp }
  const Stats = {
    eff: (s) => (s.p === 2 ? Infinity : s.t + (s.p === 1 ? 2000 : 0)),
    fmtSolve(s) {
      if (s.p === 2) return 'DNF';
      return fmtTime(s.t + (s.p === 1 ? 2000 : 0)) + (s.p === 1 ? '+' : '');
    },
    /** Trimmed average: drop ceil(5%) best and worst (ao5/ao12 drop one each). */
    avg(times) {
      const n = times.length;
      if (!n) return null;
      const trim = Math.ceil(n * 0.05);
      const sorted = times.slice().sort((a, b) => a - b);
      const mid = sorted.slice(trim, n - trim);
      if (mid.some((t) => !isFinite(t))) return Infinity;
      return mid.reduce((a, b) => a + b, 0) / mid.length;
    },
    mean(times) {
      if (!times.length) return null;
      if (times.some((t) => !isFinite(t))) return Infinity;
      return times.reduce((a, b) => a + b, 0) / times.length;
    },
    /** Average of n ending at index i (inclusive); null when not enough solves. */
    avgAt(effs, n, i) {
      if (i + 1 < n) return null;
      const w = effs.slice(i + 1 - n, i + 1);
      return n === 3 ? Stats.mean(w) : Stats.avg(w);
    },
    rolling(effs, n) {
      return effs.map((_, i) => Stats.avgAt(effs, n, i));
    },
    best(arr) {
      let b = null;
      for (const v of arr) if (v != null && (b === null || v < b)) b = v;
      return b;
    },
  };

  /* ---------- toast ---------- */
  let toastTimer = null;
  /** toast(msg) or toast(msg, { action: 'Undo', onAction() {} }) */
  function toast(msg, opts) {
    opts = opts || {};
    const el = $('#toast');
    if (!el) return;
    const hide = () => el.classList.remove('show', 'has-action');
    el.innerHTML = '';
    const text = document.createElement('span');
    text.textContent = msg;
    el.appendChild(text);
    if (opts.action) {
      const b = document.createElement('button');
      b.className = 'toast-act';
      b.textContent = opts.action;
      b.addEventListener('click', () => { clearTimeout(toastTimer); hide(); opts.onAction(); });
      el.appendChild(b);
    }
    el.classList.toggle('has-action', !!opts.action);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hide, opts.action ? 6000 : 1800);
  }

  function copyText(text) {
    const done = () => toast('Copied to clipboard');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallback());
    } else fallback();
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (_) { toast('Could not copy'); }
      ta.remove();
    }
  }

  /* ---------- modal ---------- */
  const Modal = {
    onClose: null,
    onKey: null,
    isOpen() { const m = $('#modal'); return !!m && !m.hidden; },
    open(content, opts) {
      opts = opts || {};
      this.close(true);
      const m = $('#modal');
      const dialog = $('.modal-dialog', m);
      const body = $('.modal-body', m);
      dialog.classList.toggle('narrow', !!opts.narrow);
      dialog.setAttribute('aria-label', opts.label || 'Dialog');
      body.innerHTML = '';
      if (typeof content === 'string') body.innerHTML = content;
      else body.appendChild(content);
      m.hidden = false;
      document.body.style.overflow = 'hidden';
      this.onClose = opts.onClose || null;
      this.onKey = opts.onKey || null;
      this.lastFocus = document.activeElement;
      dialog.scrollTop = 0;
      dialog.focus();
      return body;
    },
    close(silent) {
      const m = $('#modal');
      if (!m || m.hidden) return;
      m.hidden = true;
      document.body.style.overflow = '';
      const cb = this.onClose;
      this.onClose = null;
      this.onKey = null;
      $('.modal-body', m).innerHTML = '';
      if (cb) cb();
      if (!silent && this.lastFocus && this.lastFocus.focus) this.lastFocus.focus();
    },
    init() {
      const m = $('#modal');
      m.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) this.close(); });
    },
  };

  /* ---------- learning status ---------- */
  const STATUS_LABELS = ['Not started', 'Learning', 'Learned'];
  const Status = {
    map: Store.get('status', {}),
    get(id) { return this.map[id] || 0; },
    set(id, v) {
      if (v) this.map[id] = v; else delete this.map[id];
      Store.set('status', this.map);
      document.dispatchEvent(new CustomEvent('statuschange', { detail: { id, v } }));
    },
    cycle(id) { this.set(id, (this.get(id) + 1) % 3); return this.get(id); },
    reset() {
      this.map = {};
      Store.set('status', this.map);
      document.dispatchEvent(new CustomEvent('statuschange', { detail: {} }));
    },
  };

  /* ---------- case cards ---------- */
  const svgCache = {};
  function caseDiagram(cs) {
    if (!svgCache[cs.id]) svgCache[cs.id] = root.Diagrams.caseSVG(cs);
    return svgCache[cs.id];
  }
  const STATUS_ICONS =
    '<svg class="i-learning" viewBox="0 0 16 16"><path d="M8 4v4.5l2.5 1.5"/></svg>' +
    '<svg class="i-learned" viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-6.5"/></svg>';

  function caseCard(cs) {
    const st = Status.get(cs.id);
    const title = cs.name;
    return `<div class="case-card" role="button" tabindex="0" data-case="${esc(cs.id)}" aria-label="${esc(title)}">
      <button class="status-btn s${st}" data-status="${esc(cs.id)}" title="${STATUS_LABELS[st]} — click to change" aria-label="Status: ${STATUS_LABELS[st]}">${STATUS_ICONS}</button>
      <div class="case-diag">${caseDiagram(cs)}</div>
      <div class="case-title">${esc(title)}${cs.nick ? `<small>${esc(cs.nick)}</small>` : ''}${cs.twoLook && cs.set !== 'eo' ? ' <span class="tag">2-look</span>' : ''}</div>
      <div class="case-alg">${esc(cs.algs[0])}</div>
    </div>`;
  }

  function refreshStatusButtons(scope) {
    $$('[data-status]', scope).forEach((b) => {
      const st = Status.get(b.dataset.status);
      b.className = 'status-btn s' + st;
      b.title = STATUS_LABELS[st] + ' — click to change';
      b.setAttribute('aria-label', 'Status: ' + STATUS_LABELS[st]);
    });
  }

  /** Wire up a container of case cards: open modal on click, cycle status on dot. */
  function bindCards(container) {
    container.addEventListener('click', (e) => {
      const sb = e.target.closest('[data-status]');
      if (sb) {
        e.stopPropagation();
        const v = Status.cycle(sb.dataset.status);
        toast(STATUS_LABELS[v]);
        return;
      }
      const card = e.target.closest('[data-case]');
      if (card) root.CaseView.open(root.ALGS.byId[card.dataset.case]);
    });
    container.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.case-card')) {
        e.preventDefault();
        root.CaseView.open(root.ALGS.byId[e.target.dataset.case]);
      }
    });
  }

  /** Count moves, ignoring whole-cube rotations and bracketed AUF notes. */
  function moveCount(alg) {
    return root.CubeLib.parseAlg(alg).filter((m) => !'xyz'.includes(m.f)).length;
  }

  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  root.UI = {
    Store, $, $$, esc, fmtTime, fmtAvg, Stats, toast, copyText, Modal, Status, STATUS_LABELS,
    caseCard, caseDiagram, bindCards, refreshStatusButtons, moveCount, download,
  };
})(window);
