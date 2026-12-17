/*
 * app.js — router, global keyboard/touch handling, theme.
 */
(function (root) {
  'use strict';
  const { $, $$, Store, Modal } = root.UI;

  const TITLES = { timer: 'Timer', solves: 'Solves', learn: 'Learn CFOP', algs: 'Algorithms', trainer: 'Trainer', settings: 'Settings' };
  const ACTIVE = ['pre-inspect', 'inspect', 'holding', 'ready', 'running'];
  const isEditable = (el) => !!(el && el.closest && el.closest('input, textarea, select, [contenteditable="true"]'));

  const App = {
    activeTimer: null,
    current: null,
    views: null,

    init() {
      this.views = {
        timer: root.TimerPage, solves: root.SolvesPage, learn: root.LearnPage,
        algs: root.LibraryPage, trainer: root.TrainerPage, settings: root.SettingsPage,
      };
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      Modal.init();
      root.TimerFont.init();
      root.Backdrop.init();
      this.initTheme();
      this.initKeys();
      this.initOverlay();
      window.addEventListener('hashchange', () => this.route());
      this.route();
    },

    route() {
      const parts = location.hash.replace(/^#\/?/, '').split('/');
      let name = parts[0] || 'timer';
      if (!this.views[name]) name = 'timer';
      if (Modal.isOpen()) Modal.close(true);
      if (this.current && this.current !== name) this.views[this.current].leave();
      $$('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + name));
      $$('.nav a').forEach((a) => {
        a.classList.toggle('on', a.dataset.route === name);
        if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      this.current = name;
      this.activeTimer = null;
      this.views[name].enter(parts[1]);
      root.Backdrop.setPage(name);
      document.title = `${TITLES[name]} · CubeLab`;
      window.scrollTo(0, 0);
    },

    /** Called by timer engines whenever their state changes. */
    timerState(st, hideUI) {
      const t = this.activeTimer;
      const active = ACTIVE.includes(st);
      $('#tapOverlay').hidden = !active;
      const inspecting = t && t.inspStart;
      const focus = hideUI && (st === 'running' || st === 'inspect' || ((st === 'holding' || st === 'ready') && inspecting));
      document.body.classList.toggle('timing', !!focus);
    },

    bindTouch(zone, getTimer) {
      const skip = (e) => e.target.closest('button, a, input, select, label');
      zone.addEventListener('touchstart', (e) => {
        if (skip(e) || Modal.isOpen()) return;
        e.preventDefault();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        getTimer().press(e.timeStamp);
      }, { passive: false });
      zone.addEventListener('touchend', (e) => {
        if (skip(e) || Modal.isOpen()) return;
        e.preventDefault();
        getTimer().release(e.timeStamp);
      }, { passive: false });
    },

    initOverlay() {
      const ov = $('#tapOverlay');
      const t = () => this.activeTimer;
      ov.addEventListener('touchstart', (e) => { e.preventDefault(); if (t()) t().press(e.timeStamp); }, { passive: false });
      ov.addEventListener('touchend', (e) => { e.preventDefault(); if (t()) t().release(e.timeStamp); }, { passive: false });
      ov.addEventListener('mousedown', (e) => { e.preventDefault(); if (t() && t().state === 'running') t().press(e.timeStamp); });
      ov.addEventListener('mouseup', (e) => { if (t() && t().state === 'stopped') t().release(e.timeStamp); });
    },

    initKeys() {
      document.addEventListener('keydown', (e) => {
        if (Modal.isOpen()) {
          if (e.key === 'Escape') { e.preventDefault(); Modal.close(); return; }
          if (Modal.onKey) Modal.onKey(e);
          return;
        }
        const t = this.activeTimer;
        if (!t || isEditable(e.target)) return;
        if (t.state === 'running') {
          if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
          e.preventDefault();
          t.press(e.timeStamp);
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
          if (!e.repeat) t.press(e.timeStamp);
        } else if (e.key === 'Escape') {
          t.cancel();
        }
      });
      document.addEventListener('keyup', (e) => {
        if (Modal.isOpen()) return;
        const t = this.activeTimer;
        if (!t || isEditable(e.target)) return;
        if (e.code === 'Space' || t.state === 'stopped') {
          if (e.code === 'Space') e.preventDefault();
          t.release(e.timeStamp);
        }
      });
      // after changing a control on a timer page, give Space back to the timer
      document.addEventListener('change', (e) => {
        if (this.activeTimer && e.target.matches('select, input[type="checkbox"]')) e.target.blur();
      });
      // lose focus/visibility mid-hold: drop back safely
      window.addEventListener('blur', () => { if (this.activeTimer) this.activeTimer.abortHold(); });
    },

    initTheme() {
      const btn = $('#themeToggle');
      const effective = () => document.documentElement.getAttribute('data-theme') ||
        (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const label = () => btn.setAttribute('aria-label', effective() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      this.applyTheme = (theme) => {
        if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme);
        else document.documentElement.removeAttribute('data-theme');
        label();
      };
      this.applyTheme(Store.get('theme', null));
      btn.addEventListener('click', () => this.setTheme(effective() === 'dark' ? 'light' : 'dark'));
      // "System" follows the OS live
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { label(); this.redrawChart(); });
    },

    /** theme: 'light' | 'dark' | null (follow the system) */
    setTheme(theme) {
      if (theme) Store.set('theme', theme); else Store.remove('theme');
      this.applyTheme(theme);
      document.dispatchEvent(new CustomEvent('themechange'));
      this.redrawChart();
    },

    redrawChart() { if (this.current === 'timer') root.TimerPage.renderChart(); },
  };

  root.App = App;
  document.addEventListener('DOMContentLoaded', () => App.init());
})(window);
