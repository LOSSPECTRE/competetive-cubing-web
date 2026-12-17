/*
 * diagrams.js — SVG case diagrams generated from cube states.
 *  llSVG   : top view of the last layer (OLL / PLL / edge-orientation)
 *  f2lSVG  : isometric view of U, F and R faces (last-layer pieces greyed)
 *  netSVG  : unfolded net (scramble preview)
 */
(function (root) {
  'use strict';
  const { key } = root.CubeLib;

  // home face -> colour class letter
  const SCHEMES = {
    alg: { U: 'y', D: 'w', F: 'g', B: 'b', R: 'o', L: 'r' }, // yellow top, green front
    wca: { U: 'w', D: 'y', F: 'g', B: 'b', R: 'r', L: 'o' }, // white top, green front
  };
  const cls = (face, scheme) => 'c-' + (face ? SCHEMES[scheme || 'alg'][face] : 'x');
  const eq3 = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const n2 = (v) => Math.round(v * 100) / 100;

  function arrow(a, b, both) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len, px = -uy, py = ux;
    const inset = 6.5, head = 5.2, half = 3.1;
    const s = [a[0] + ux * inset, a[1] + uy * inset];
    const e = [b[0] - ux * inset, b[1] - uy * inset];
    const ls = both ? [s[0] + ux * head * 0.8, s[1] + uy * head * 0.8] : s;
    const le = [e[0] - ux * head * 0.8, e[1] - uy * head * 0.8];
    const tri = (t, dir) => {
      const bx = t[0] - ux * head * dir, by = t[1] - uy * head * dir;
      return `<polygon class="diag-arrow-head" points="${n2(t[0])},${n2(t[1])} ${n2(bx + px * half)},${n2(by + py * half)} ${n2(bx - px * half)},${n2(by - py * half)}"/>`;
    };
    return `<line class="diag-arrow" x1="${n2(ls[0])}" y1="${n2(ls[1])}" x2="${n2(le[0])}" y2="${n2(le[1])}"/>` +
      tri(e, 1) + (both ? tri(s, -1) : '');
  }

  /** Top view of the last layer. mode: 'oll' | 'eo' | 'pll' */
  function llSVG(cube, opts) {
    opts = opts || {};
    const mode = opts.mode || 'pll';
    const st = cube.stickers();
    const color = (pos, n) => {
      const f = st[key(pos, n)];
      const corner = pos[0] !== 0 && pos[2] !== 0;
      if (mode === 'oll') return f === 'U' ? 'c-y' : 'c-x';
      if (mode === 'eo') return f === 'U' && !corner ? 'c-y' : 'c-x';
      return cls(f, 'alg');
    };
    const C = 24, O = 14, T = 8, G = 2.5;
    let s = `<svg class="diag diag-ll" viewBox="0 0 100 100" aria-hidden="true">`;
    s += `<rect class="diag-body" x="${O - 1.5}" y="${O - 1.5}" width="${3 * C + 3}" height="${3 * C + 3}" rx="5"/>`;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const pos = [c - 1, 1, r - 1];
        const k = r === 1 && c === 1 ? 'c-y' : color(pos, [0, 1, 0]);
        s += `<rect class="${k}" x="${O + c * C + 1.3}" y="${O + r * C + 1.3}" width="${C - 2.6}" height="${C - 2.6}" rx="3.2"/>`;
      }
    }
    for (let i = 0; i < 3; i++) {
      const a = O + i * C + 1.8, w = C - 3.6;
      s += `<rect class="${color([i - 1, 1, -1], [0, 0, -1])}" x="${a}" y="${O - G - T}" width="${w}" height="${T}" rx="2.2"/>`;
      s += `<rect class="${color([i - 1, 1, 1], [0, 0, 1])}" x="${a}" y="${O + 3 * C + G}" width="${w}" height="${T}" rx="2.2"/>`;
      s += `<rect class="${color([-1, 1, i - 1], [-1, 0, 0])}" x="${O - G - T}" y="${a}" width="${T}" height="${w}" rx="2.2"/>`;
      s += `<rect class="${color([1, 1, i - 1], [1, 0, 0])}" x="${O + 3 * C + G}" y="${a}" width="${T}" height="${w}" rx="2.2"/>`;
    }
    if (mode === 'pll' && opts.arrows !== false) {
      const centre = (p) => [O + (p[0] + 1) * C + C / 2, O + (p[2] + 1) * C + C / 2];
      const pieces = cube.cubies.filter((q) => q.pos[1] === 1 && !(q.pos[0] === 0 && q.pos[2] === 0));
      const done = new Set();
      for (const q of pieces) {
        if (eq3(q.pos, q.home) || q.home[1] !== 1) continue;
        const back = pieces.find((o) => eq3(o.pos, q.home));
        const swap = back && eq3(back.home, q.pos);
        if (swap) {
          const id = [q.pos.join(), q.home.join()].sort().join('|');
          if (done.has(id)) continue;
          done.add(id);
        }
        s += arrow(centre(q.pos), centre(q.home), swap);
      }
    }
    return s + '</svg>';
  }

  /** Isometric view of U, F, R. Last-layer pieces are greyed so the F2L pair stands out. */
  function f2lSVG(cube, opts) {
    opts = opts || {};
    const st = cube.stickers();
    const byPos = {};
    for (const q of cube.cubies) byPos[q.pos.join()] = q;
    const S = 15, K = 0.8660254;
    const P = (x, y, z) => n2((x - z) * K * S) + ',' + n2((x + z) * 0.5 * S - y * S);
    const poly = (pts, c) => `<polygon class="${c}" points="${pts.map((p) => P(p[0], p[1], p[2])).join(' ')}"/>`;
    const colorAt = (pos, n) => {
      const q = byPos[pos.join()];
      if (!opts.full && q.home[1] === 1) return 'c-x';
      return cls(st[key(pos, n)], 'alg');
    };
    const h = 1.5, e = 0.44;
    let s = `<svg class="diag diag-iso" viewBox="-47 -47 94 94" aria-hidden="true">`;
    s += poly([[-h, h, -h], [h, h, -h], [h, h, h], [-h, h, h]], 'diag-body');
    s += poly([[-h, h, h], [h, h, h], [h, -h, h], [-h, -h, h]], 'diag-body');
    s += poly([[h, h, h], [h, h, -h], [h, -h, -h], [h, -h, h]], 'diag-body');
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        // U face: x = a, z = b
        s += poly([[a - e, h, b - e], [a + e, h, b - e], [a + e, h, b + e], [a - e, h, b + e]], colorAt([a, 1, b], [0, 1, 0]));
        // F face: x = a, y = b
        s += poly([[a - e, b + e, h], [a + e, b + e, h], [a + e, b - e, h], [a - e, b - e, h]], colorAt([a, b, 1], [0, 0, 1]));
        // R face: y = a, z = b
        s += poly([[h, a + e, b + e], [h, a + e, b - e], [h, a - e, b - e], [h, a - e, b + e]], colorAt([1, a, b], [1, 0, 0]));
      }
    }
    return s + '</svg>';
  }

  /** Unfolded net: U on top, L F R B across, D below. */
  function netSVG(cube, scheme) {
    const st = cube.stickers();
    const Z = 10;
    const layout = { U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6] };
    let s = `<svg class="diag diag-net" viewBox="-1 -1 122 92" aria-hidden="true">`;
    for (const f in layout) {
      const [ox, oy] = layout[f];
      const cells = cube.face(f, st);
      s += `<rect class="diag-body" x="${ox * Z - 0.6}" y="${oy * Z - 0.6}" width="${3 * Z + 1.2}" height="${3 * Z + 1.2}" rx="2"/>`;
      cells.forEach((c, i) => {
        const r = Math.floor(i / 3), k = i % 3;
        s += `<rect class="${cls(c, scheme || 'wca')}" x="${(ox + k) * Z + 0.7}" y="${(oy + r) * Z + 0.7}" width="${Z - 1.4}" height="${Z - 1.4}" rx="1.6"/>`;
      });
    }
    return s + '</svg>';
  }

  /** Diagram for a case object from algs.js. */
  function caseSVG(cs, state) {
    state = state || root.CubeLib.caseState(cs.algs[0]);
    if (cs.set === 'f2l') return f2lSVG(state);
    if (cs.set === 'oll') return llSVG(state, { mode: 'oll' });
    if (cs.set === 'eo') return llSVG(state, { mode: 'eo' });
    return llSVG(state, { mode: 'pll' });
  }

  root.Diagrams = { SCHEMES, llSVG, f2lSVG, netSVG, caseSVG };
})(typeof window !== 'undefined' ? window : globalThis);
