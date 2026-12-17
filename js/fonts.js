/*
 * fonts.js — the font of the big time on the Timer and Trainer pages.
 *
 * The fonts are bundled in fonts/ (licences in fonts/LICENSES.txt), so the
 * site keeps working offline. Each font's size, weight and spacing live in
 * css/style.css as --tf-* tokens under :root[data-tfont="…"] and .tf-….
 * Every write to a time display goes through TimerFont.render(), which:
 *   - puts each digit in a fixed-width cell for fonts whose digits differ
 *     in width, so a running time doesn't wobble;
 *   - sets data-ghost ("88.88") for the LCD font, drawn faintly behind the
 *     digits like the unlit segments of a real timer display.
 */
(function (root) {
  'use strict';
  const { Store, esc } = root.UI;

  const FONTS = {
    classic: { name: 'Classic' },
    light: { name: 'Light' },
    mono: { name: 'Mono' },
    digital: { name: 'Digital', ghost: true },
    rounded: { name: 'Rounded' },
    tall: { name: 'Tall', cells: true },
    future: { name: 'Future', cells: true },
    pixel: { name: 'Pixel' },
  };
  const LIST = Object.keys(FONTS);
  const SAMPLE = '23.45'; // no leading 1: in Digital its unlit half would read like an extra digit

  function writeTo(el, text, f) {
    if (f.cells) el.innerHTML = esc(text).replace(/\d/g, '<span class="tf-d">$&</span>');
    else el.textContent = text;
    if (f.ghost) el.dataset.ghost = text.replace(/\d/g, '8');
    else if ('ghost' in el.dataset) delete el.dataset.ghost;
  }

  const TimerFont = {
    id: 'classic',
    list: LIST,

    init() {
      const id = root.TimerSettings.font;
      this.apply(FONTS[id] ? id : 'classic');
    },

    apply(id) {
      this.id = id;
      const html = document.documentElement;
      if (id === 'classic') html.removeAttribute('data-tfont');
      else html.setAttribute('data-tfont', id);
      // redraw what the time displays show now, in the new style
      document.querySelectorAll('.time-display').forEach((el) => this.render(el, el.textContent, true));
    },

    set(id) {
      if (!FONTS[id] || id === this.id) return;
      root.TimerSettings.font = id;
      Store.set('settings', root.TimerSettings);
      this.apply(id);
      document.dispatchEvent(new CustomEvent('fontchange'));
      // the black hole and the moon are placed around the time
      if (root.Backdrop) root.Backdrop.relayout();
    },

    /** Write text into a time display (skips the DOM if nothing changed). */
    render(el, text, force) {
      if (!force && el._tfText === text && el._tfId === this.id) return;
      el._tfText = text;
      el._tfId = this.id;
      writeTo(el, text, FONTS[this.id]);
    },

    pickerHTML() {
      return `<div class="font-picker">${LIST.map((id) => `
        <button type="button" class="font-opt" data-font="${id}" aria-pressed="false">
          <span class="font-sample tf-${id}" aria-hidden="true"></span>
          <span class="font-name">${FONTS[id].name}</span>
        </button>`).join('')}</div>`;
    },
    fillPicker(el) {
      el.querySelectorAll('[data-font]').forEach((b) => {
        const s = b.querySelector('.font-sample');
        if (!s.textContent) writeTo(s, SAMPLE, FONTS[b.dataset.font]);
        const on = b.dataset.font === this.id;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    },
    bindPicker(el) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-font]');
        if (b) this.set(b.dataset.font);
      });
    },
  };

  root.TimerFont = TimerFont;
})(window);
