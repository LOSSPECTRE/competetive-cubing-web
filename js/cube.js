/*
 * cube.js — 3x3x3 cube model, notation parser and helpers.
 *
 * Coordinates: x → Right, y → Up, z → Front. Every cubie keeps its home
 * position and an orientation (images of the unit axes), so any move —
 * face turns, wide turns, slices and rotations — is just a rotation of the
 * cubies inside a layer. Works in the browser (window.CubeLib) and in Node.
 */
(function (root) {
  'use strict';

  // [axis, layers, quarter turns counter-clockwise about +axis]
  const MOVE_DEFS = {
    R: [0, [1], -1], L: [0, [-1], 1],
    U: [1, [1], -1], D: [1, [-1], 1],
    F: [2, [1], -1], B: [2, [-1], 1],
    M: [0, [0], 1], E: [1, [0], 1], S: [2, [0], -1],
    x: [0, [-1, 0, 1], -1], y: [1, [-1, 0, 1], -1], z: [2, [-1, 0, 1], -1],
    r: [0, [0, 1], -1], l: [0, [-1, 0], 1],
    u: [1, [0, 1], -1], d: [1, [-1, 0], 1],
    f: [2, [0, 1], -1], b: [2, [-1, 0], 1],
  };

  // axis,sign -> face letter
  const FACE_OF = { '0,1': 'R', '0,-1': 'L', '1,1': 'U', '1,-1': 'D', '2,1': 'F', '2,-1': 'B' };
  const NORMAL_OF = { R: [1, 0, 0], L: [-1, 0, 0], U: [0, 1, 0], D: [0, -1, 0], F: [0, 0, 1], B: [0, 0, -1] };
  const AXIS_OF_FACE = { R: 0, L: 0, U: 1, D: 1, F: 2, B: 2 };

  function rotVec(v, axis, q) {
    q = ((q % 4) + 4) % 4;
    let x = v[0], y = v[1], z = v[2], t;
    for (let i = 0; i < q; i++) {
      if (axis === 0) { t = y; y = -z; z = t; }
      else if (axis === 1) { t = x; x = z; z = -t; }
      else { t = x; x = -y; y = t; }
    }
    return [x, y, z];
  }

  const eq3 = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const key = (p, n) => p[0] + ',' + p[1] + ',' + p[2] + '|' + n[0] + ',' + n[1] + ',' + n[2];
  const normN = (n) => { n = ((n % 4) + 4) % 4; return n === 3 ? -1 : n; };

  /* ---------- notation ---------- */

  function parseAlg(input) {
    if (Array.isArray(input)) return input.map((m) => ({ f: m.f, n: m.n }));
    const s = String(input || '')
      .replace(/[’‘`´]/g, "'")
      .replace(/[()[\]{}]/g, ' ');
    const out = [];
    const re = /([RLUDFBMESxyzrludfb])(w?)(\d*)('?)(\d*)/g;
    let m;
    while ((m = re.exec(s))) {
      let f = m[1];
      if (m[2] && 'RLUDFB'.includes(f)) f = f.toLowerCase();
      let n = parseInt(m[3] || m[5] || '1', 10);
      if (m[4]) n = -n;
      n = normN(n);
      if (n !== 0) out.push({ f, n });
    }
    return out;
  }

  const moveStr = (m) => m.f + (m.n === 2 ? '2' : m.n === -1 ? "'" : '');
  const algToString = (moves) => parseAlg(moves).map(moveStr).join(' ');
  const invertAlg = (alg) => parseAlg(alg).reverse().map((m) => ({ f: m.f, n: m.n === 2 ? 2 : -m.n }));

  /* ---------- cube state ---------- */

  const identity = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

  class Cube {
    constructor() {
      this.cubies = [];
      for (let x = -1; x <= 1; x++)
        for (let y = -1; y <= 1; y++)
          for (let z = -1; z <= 1; z++)
            this.cubies.push({ id: this.cubies.length, home: [x, y, z], pos: [x, y, z], ori: identity() });
    }

    clone() {
      const c = Object.create(Cube.prototype);
      c.cubies = this.cubies.map((q) => ({ id: q.id, home: q.home, pos: q.pos.slice(), ori: q.ori.map((v) => v.slice()) }));
      return c;
    }

    move(m) {
      const def = MOVE_DEFS[m.f];
      const a = def[0], layers = def[1], q = def[2] * m.n;
      for (const c of this.cubies) {
        if (layers.includes(c.pos[a])) {
          c.pos = rotVec(c.pos, a, q);
          c.ori = c.ori.map((v) => rotVec(v, a, q));
        }
      }
      return this;
    }

    apply(alg) {
      for (const m of parseAlg(alg)) this.move(m);
      return this;
    }

    /** Map "x,y,z|nx,ny,nz" -> face letter of the sticker's home face. */
    stickers() {
      const map = {};
      for (const c of this.cubies) {
        for (let i = 0; i < 3; i++) {
          const s = c.home[i];
          if (s === 0) continue;
          map[key(c.pos, c.ori[i].map((v) => v * s))] = FACE_OF[i + ',' + s];
        }
      }
      return map;
    }

    /** Rotate the whole cube so the U centre is on top and the F centre in front. */
    normalize() {
      const uc = this.cubies.find((c) => eq3(c.home, [0, 1, 0]));
      const fc = this.cubies.find((c) => eq3(c.home, [0, 0, 1]));
      for (const seq of ORIENTATIONS) {
        let up = uc.pos, fp = fc.pos;
        for (const m of seq) {
          const d = MOVE_DEFS[m.f];
          up = rotVec(up, d[0], d[2] * m.n);
          fp = rotVec(fp, d[0], d[2] * m.n);
        }
        if (eq3(up, [0, 1, 0]) && eq3(fp, [0, 0, 1])) {
          for (const m of seq) this.move(m);
          return this;
        }
      }
      return this;
    }

    /** True when every sticker in positions matching `filter(pos)` shows its own face colour. */
    solvedWhere(filter) {
      const c = this.clone().normalize();
      const st = c.stickers();
      for (const k in st) {
        const [p, n] = k.split('|').map((s) => s.split(',').map(Number));
        if (filter && !filter(p)) continue;
        const i = n.findIndex((v) => v !== 0);
        if (FACE_OF[i + ',' + n[i]] !== st[k]) return false;
      }
      return true;
    }

    isSolved() { return this.solvedWhere(null); }
    isF2LSolved() { return this.solvedWhere((p) => p[1] <= 0); }

    /** Facelets of one face as a 3x3 grid (row-major) of face letters. */
    face(f, st) {
      st = st || this.stickers();
      const out = [];
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) out.push(st[key(FACE_GRID[f](r, c), NORMAL_OF[f])]);
      return out;
    }

    sticker(pos, normal, st) {
      return (st || this.stickers())[key(pos, normal)];
    }

    /** Signature of all 54 stickers (after normalising orientation). */
    signature() {
      const c = this.clone().normalize();
      const st = c.stickers();
      return ['U', 'R', 'F', 'D', 'L', 'B'].map((f) => c.face(f, st).join('')).join('');
    }
  }

  // Grid coordinates for each face, as seen in the standard unfolded net.
  const FACE_GRID = {
    U: (r, c) => [c - 1, 1, r - 1],
    D: (r, c) => [c - 1, -1, 1 - r],
    F: (r, c) => [c - 1, 1 - r, 1],
    B: (r, c) => [1 - c, 1 - r, -1],
    R: (r, c) => [1, 1 - r, 1 - c],
    L: (r, c) => [-1, 1 - r, c - 1],
  };

  const ORIENTATIONS = (() => {
    const ups = ['', 'x', 'x2', "x'", 'z', "z'"];
    const ys = ['', 'y', 'y2', "y'"];
    const list = [];
    for (const u of ups) for (const y of ys) list.push(parseAlg(u + ' ' + y));
    return list;
  })();

  /* ---------- algorithm transforms ---------- */

  /** Merge consecutive turns of the same face (also across an opposite-face turn). */
  function simplify(alg) {
    const st = [];
    for (const m of parseAlg(alg)) {
      let merged = false;
      for (let k = st.length - 1; k >= 0 && k >= st.length - 2; k--) {
        const t = st[k];
        const at = AXIS_OF_FACE[t.f], am = AXIS_OF_FACE[m.f];
        if (at === undefined || am === undefined || at !== am) break;
        if (t.f === m.f) {
          const n = normN(t.n + m.n);
          if (n === 0) st.splice(k, 1);
          else t.n = n;
          merged = true;
          break;
        }
      }
      if (!merged) st.push({ f: m.f, n: m.n });
    }
    return st;
  }

  /**
   * Rewrite any algorithm (rotations, wide and slice moves) as outer face
   * turns only. The result reaches the same state up to a whole-cube rotation.
   */
  function toFaceTurns(alg) {
    let G = identity(); // columns: images of the unit axes under all rotations so far
    const out = [];
    const emit = (a, layer, q) => {
      const w = [G[0][a], G[1][a], G[2][a]];
      const j = w.findIndex((v) => v !== 0), s = w[j];
      const face = FACE_OF[j + ',' + layer * s];
      const n = normN(q * s * MOVE_DEFS[face][2]);
      if (n) out.push({ f: face, n });
    };
    for (const m of parseAlg(alg)) {
      const def = MOVE_DEFS[m.f];
      const a = def[0], layers = def[1], q = def[2] * m.n;
      if (layers.includes(0)) {
        for (const L of [-1, 1]) if (!layers.includes(L)) emit(a, L, -q);
        G = G.map((v) => rotVec(v, a, q));
      } else {
        for (const L of layers) emit(a, L, q);
      }
    }
    return simplify(out);
  }

  /** WCA-style random-move scramble (no repeated face, no three turns on one axis). */
  function randomScramble(len, rng) {
    len = len || 25;
    rng = rng || Math.random;
    const faces = ['U', 'D', 'R', 'L', 'F', 'B'];
    const out = [];
    while (out.length < len) {
      const f = faces[Math.floor(rng() * 6)];
      const last = out[out.length - 1], prev = out[out.length - 2];
      if (last && last.f === f) continue;
      if (last && prev && AXIS_OF_FACE[last.f] === AXIS_OF_FACE[f] && AXIS_OF_FACE[prev.f] === AXIS_OF_FACE[f]) continue;
      out.push({ f, n: [1, 2, -1][Math.floor(rng() * 3)] });
    }
    return out;
  }

  /** Whole-cube rotation (as moves) equal to how far `alg` displaces the centres. */
  function netRotation(alg) {
    const c = new Cube().apply(alg);
    const uc = c.cubies.find((q) => eq3(q.home, [0, 1, 0]));
    const fc = c.cubies.find((q) => eq3(q.home, [0, 0, 1]));
    for (const seq of ORIENTATIONS) {
      let up = [0, 1, 0], fp = [0, 0, 1];
      for (const m of seq) {
        const d = MOVE_DEFS[m.f];
        up = rotVec(up, d[0], d[2] * m.n);
        fp = rotVec(fp, d[0], d[2] * m.n);
      }
      if (eq3(up, uc.pos) && eq3(fp, fc.pos)) return seq;
    }
    return [];
  }

  /**
   * Moves that set up the case `alg` solves, from a solved cube held in the
   * standard orientation: rotation(alg) + inverse(alg). Holding the cube
   * normally and doing `alg` then solves it.
   */
  function setupMoves(alg) {
    return netRotation(alg).concat(invertAlg(alg));
  }

  /** The case `alg` solves, as a cube state in standard orientation. */
  function caseState(alg) {
    return new Cube().apply(setupMoves(alg)).normalize();
  }

  /** Rotation-free scramble (outer face turns) that produces the case `alg` solves. */
  function setupScramble(alg) {
    return toFaceTurns(setupMoves(alg));
  }

  const AUF = ['', 'U', 'U2', "U'"];

  const api = {
    Cube, MOVE_DEFS, FACE_OF, NORMAL_OF, FACE_GRID, AUF,
    parseAlg, moveStr, algToString, invertAlg, simplify, toFaceTurns,
    randomScramble, caseState, setupMoves, setupScramble, netRotation, rotVec, key,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CubeLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
