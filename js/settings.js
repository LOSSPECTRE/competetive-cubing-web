/*
 * settings.js — the Settings page: timer options, theme, and data tools.
 */
(function (root) {
  'use strict';
  const { $, $$, Store, Status, toast, download } = root.UI;
  const Settings = root.TimerSettings;
  const Sessions = root.Sessions;

  const save = () => Store.set('settings', Settings);
  const SWITCHES = [['#setInspection', 'inspection'], ['#setHideUI', 'hideUI'], ['#setHideTime', 'hideTime'], ['#setShowNet', 'showNet']];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const SettingsPage = {
    inited: false,

    init() {
      if (this.inited) return;
      this.inited = true;

      // timer
      for (const [id, key] of SWITCHES) {
        const el = $(id);
        el.addEventListener('change', () => { Settings[key] = el.checked; save(); toast('Saved'); });
      }
      $('#setHold').addEventListener('change', (e) => { Settings.holdMs = +e.target.value; save(); toast('Saved'); });

      // appearance
      $('#setTheme').addEventListener('click', (e) => {
        const b = e.target.closest('[data-theme-opt]');
        if (b) root.App.setTheme(b.dataset.themeOpt === 'system' ? null : b.dataset.themeOpt);
      });
      document.addEventListener('themechange', () => this.syncTheme());
      const fonts = $('#setFontPicker');
      fonts.innerHTML = root.TimerFont.pickerHTML();
      root.TimerFont.bindPicker(fonts);
      document.addEventListener('fontchange', () => root.TimerFont.fillPicker(fonts));
      const picker = $('#setBgPicker');
      picker.innerHTML = root.Backdrop.pickerHTML();
      root.Backdrop.bindPicker(picker);
      $('#setBgMotion').addEventListener('change', (e) => root.Backdrop.setMotion(e.target.checked));
      $('#setBgAll').addEventListener('change', (e) => root.Backdrop.setAll(e.target.checked));
      document.addEventListener('bgchange', () => this.syncBackground());

      // data
      $('#exportBtn').addEventListener('click', () => {
        download('cubelab-sessions.json', JSON.stringify(Sessions.data, null, 1));
      });
      $('#importFile').addEventListener('change', (e) => this.importFile(e.target));
      $('#resetStatus').addEventListener('click', () => {
        if (!confirm('Mark every algorithm as not started again?')) return;
        Status.reset();
        this.renderData();
        toast('Algorithm progress reset');
      });
      $('#resetTrainer').addEventListener('click', () => {
        if (!confirm('Clear all trainer times, for every set?')) return;
        root.TrainerPage.resetStats();
        this.renderData();
        toast('Trainer times cleared');
      });
      document.addEventListener('sessionschange', () => { if ($('#view-settings').classList.contains('on')) this.renderData(); });
    },

    enter() {
      this.init();
      root.App.activeTimer = null;
      for (const [id, key] of SWITCHES) $(id).checked = !!Settings[key];
      $('#setHold').value = String(Settings.holdMs);
      this.syncTheme();
      root.TimerFont.fillPicker($('#setFontPicker'));
      this.syncBackground();
      this.renderData();
    },
    leave() {},

    syncTheme() {
      const t = Store.get('theme', null) || 'system';
      $$('#setTheme [data-theme-opt]').forEach((b) => {
        const on = b.dataset.themeOpt === t;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    },

    syncBackground() {
      if (!$('#view-settings').classList.contains('on')) return;
      root.Backdrop.fillPicker($('#setBgPicker'));
      $('#setBgMotion').checked = root.Backdrop.motion;
      $('#setBgAll').checked = root.Backdrop.all;
    },

    renderData() {
      const list = Sessions.data.list;
      const solves = list.reduce((n, s) => n + s.solves.length, 0);
      $('#setDataInfo').textContent = `You have ${plural(solves, 'solve', 'solves')} in ${plural(list.length, 'session', 'sessions')}.`;
      const marks = Object.values(Status.map);
      const learned = marks.filter((v) => v === 2).length, learning = marks.filter((v) => v === 1).length;
      $('#setStatusInfo').textContent = marks.length
        ? `${learned} learned and ${learning} learning, shown on the Algorithms page.`
        : 'No algorithms are marked as learning or learned yet.';
      $('#resetStatus').disabled = !marks.length;
      const times = Object.values(root.TrainerPage.stats).reduce((n, l) => n + l.length, 0);
      $('#setTrainerInfo').textContent = times
        ? `${plural(times, 'timed case', 'timed cases')} from the Trainer.`
        : 'No trainer times yet.';
      $('#resetTrainer').disabled = !times;
    },

    importFile(input) {
      const f = input.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const d = JSON.parse(rd.result);
          if (!d || !Array.isArray(d.list)) throw new Error('bad');
          let added = 0, count = 0;
          for (const s of d.list) {
            if (!s || !Array.isArray(s.solves)) continue;
            const solves = s.solves.filter((x) => x && typeof x.t === 'number').map((x) => ({ t: x.t, p: [0, 1, 2].includes(x.p) ? x.p : 0, s: String(x.s || ''), d: +x.d || 0 }));
            Sessions.data.list.push({ id: 's' + Date.now() + '-' + added, name: String(s.name || 'Imported').slice(0, 60), solves });
            added++;
            count += solves.length;
          }
          if (!added) throw new Error('empty');
          Sessions.changed();
          toast(`Imported ${plural(added, 'session', 'sessions')} (${plural(count, 'solve', 'solves')})`);
        } catch (_) { toast('That file is not a CubeLab export'); }
        input.value = '';
      };
      rd.readAsText(f);
    },
  };

  root.SettingsPage = SettingsPage;
})(window);
