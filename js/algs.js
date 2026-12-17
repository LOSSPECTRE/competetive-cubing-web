/*
 * algs.js — CFOP algorithm sets for 3x3x3.
 *
 * Every diagram on the site is generated from the first algorithm of a case
 * (by running it backwards on a solved cube), so pictures always match algs.
 * tools/verify-algs.js checks every algorithm with the cube simulator.
 *
 * Primary OLL/PLL choices follow the Feliks Zemdegs / Andy Klise (cubeskills)
 * sheets and the commonly taught speedcubing algorithms.
 */
(function (root) {
  'use strict';

  const OLL = [
    // ---- Dot (no edges oriented)
    { n: 1, group: 'Dot', p: 108, algs: ["R U2 R2 F R F' U2 R' F R F'"] },
    { n: 2, group: 'Dot', algs: ["F R U R' U' F' f R U R' U' f'", "y r U r' U2 R U2 R' U2 r U' r'", "r U r' U2 r U2 R' U2 R U' r'"] },
    { n: 3, group: 'Dot', algs: ["f R U R' U' f' U' F R U R' U' F'", "r' R2 U R' U r U2 r' U M'"] },
    { n: 4, group: 'Dot', algs: ["f R U R' U' f' U F R U R' U' F'", "M U' r U2 r' U' R U' R' M'"] },
    { n: 17, group: 'Dot', algs: ["R U R' U R' F R F' U2 R' F R F'", "F R' F' R2 r' U R U' R' U' M'"] },
    { n: 18, group: 'Dot', algs: ["y R U2 R2 F R F' U2 M' U R U' r'", "r U R' U R U2 r2 U' R U' R' U2 r"] },
    { n: 19, group: 'Dot', algs: ["M U R U R' U' M' R' F R F'", "r' R U R U R' U' M' R' F R F'"] },
    { n: 20, group: 'Dot', p: 216, algs: ["M U R U R' U' M2 U R U' r'", "r U R' U' M2 U R U' R' U' M'"] },
    // ---- All edges oriented (OCLL)
    { n: 21, group: 'OCLL', nick: 'H', p: 108, algs: ["R U2 R' U' R U R' U' R U' R'", "y R U R' U R U' R' U R U2 R'"] },
    { n: 22, group: 'OCLL', nick: 'Pi', algs: ["R U2 R2 U' R2 U' R2 U2 R"] },
    { n: 23, group: 'OCLL', nick: 'Headlights', algs: ["R2 D R' U2 R D' R' U2 R'", "R2 D' R U2 R' D R U2 R"] },
    { n: 24, group: 'OCLL', nick: 'Chameleon', algs: ["r U R' U' r' F R F'", "y R U R D R' U' R D' R2"] },
    { n: 25, group: 'OCLL', nick: 'Bowtie', algs: ["y F' r U R' U' r' F R", "F' r U R' U' r' F R", "x R' U R D' R' U' R D x'"] },
    { n: 26, group: 'OCLL', nick: 'Antisune', algs: ["R U2 R' U' R U' R'", "y' R' U' R U' R' U2 R"] },
    { n: 27, group: 'OCLL', nick: 'Sune', algs: ["R U R' U R U2 R'", "y' R' U2 R U R' U R"] },
    // ---- Corners oriented, edges not
    { n: 28, group: 'Corners Oriented', algs: ["r U R' U' M U R U' R'", "r U R' U' r' R U R U' R'"] },
    { n: 57, group: 'Corners Oriented', p: 108, algs: ["R U R' U' M' U R U' r'"] },
    // ---- T shapes
    { n: 33, group: 'T-Shape', algs: ["R U R' U' R' F R F'"] },
    { n: 45, group: 'T-Shape', algs: ["F R U R' U' F'"] },
    // ---- Squares
    { n: 5, group: 'Square', algs: ["r' U2 R U R' U r"] },
    { n: 6, group: 'Square', algs: ["r U2 R' U' R U' r'"] },
    // ---- C shapes
    { n: 34, group: 'C-Shape', algs: ["R U R2 U' R' F R U R U' F'"] },
    { n: 46, group: 'C-Shape', algs: ["R' U' R' F R F' U R"] },
    // ---- W shapes
    { n: 36, group: 'W-Shape', algs: ["R' U' R U' R' U R U l U' R' U x", "L' U' L U' L' U L U L F' L' F"] },
    { n: 38, group: 'W-Shape', algs: ["R U R' U R U' R' U' R' F R F'"] },
    // ---- P shapes
    { n: 31, group: 'P-Shape', algs: ["R' U' F U R U' R' F' R"] },
    { n: 32, group: 'P-Shape', algs: ["S R U R' U' R' F R f'", "R U B' U' R' U R B R'", "L U F' U' L' U L F L'"] },
    { n: 43, group: 'P-Shape', algs: ["y R' U' F' U F R", "R' U' F' U F R", "f' L' U' L U f"] },
    { n: 44, group: 'P-Shape', algs: ["f R U R' U' f'", "F U R U' R' F'"] },
    // ---- I shapes (lines)
    { n: 51, group: 'I-Shape', algs: ["f R U R' U' R U R' U' f'", "y2 F U R U' R' U R U' R' F'"] },
    { n: 52, group: 'I-Shape', algs: ["R U R' U R U' y R U' R' F'", "R' U' R U' R' U y' R' U R B", "R U R' U R U' B U' B' R'"] },
    { n: 55, group: 'I-Shape', p: 108, algs: ["y R' F R U R U' R2 F' R2 U' R' U R U R'", "R' F R U R U' R2 F' R2 U' R' U R U R'"] },
    { n: 56, group: 'I-Shape', p: 108, algs: ["r' U' r U' R' U R U' R' U R r' U r"] },
    // ---- Fish
    { n: 9, group: 'Fish', algs: ["R U R' U' R' F R2 U R' U' F'", "R' U' R y r U' r' U r U r'"] },
    { n: 10, group: 'Fish', algs: ["R U R' U R' F R F' R U2 R'", "R U R' y R' F R U' R' F' R"] },
    { n: 35, group: 'Fish', algs: ["R U2 R2 F R F' R U2 R'"] },
    { n: 37, group: 'Fish', algs: ["F R U' R' U' R U R' F'", "F R' F' R U R U' R'"] },
    // ---- Knight move
    { n: 13, group: 'Knight Move', algs: ["F U R U' R2 F' R U R U' R'", "r U' r' U' r U r' y' R' U R"] },
    { n: 14, group: 'Knight Move', algs: ["R' F R U R' F' R F U' F'"] },
    { n: 15, group: 'Knight Move', algs: ["r' U' r R' U' R U r' U r", "l' U' l L' U' L U l' U l"] },
    { n: 16, group: 'Knight Move', algs: ["r U r' R U R' U' r U' r'"] },
    // ---- Awkward
    { n: 29, group: 'Awkward', algs: ["R U R' U' R U' R' F' U' F R U R'", "y R U R' U' R U' R' F' U' F R U R'", "M U R U R' U' R' F R F' M'"] },
    { n: 30, group: 'Awkward', algs: ["F U R U2 R' U' R U2 R' U' F'", "y' F U R U2 R' U' R U2 R' U' F'", "y' F R' F R2 U' R' U' R U R' F2"] },
    { n: 41, group: 'Awkward', algs: ["R U R' U R U2 R' F R U R' U' F'"] },
    { n: 42, group: 'Awkward', algs: ["R' U' R U' R' U2 R F R U R' U' F'", "y R' F R F' R' F R F' R U R' U' R U R'"] },
    // ---- L shapes
    { n: 47, group: 'L-Shape', algs: ["R' U' R' F R F' R' F R F' U R", "F' L' U' L U L' U' L U F"] },
    { n: 48, group: 'L-Shape', algs: ["F R U R' U' R U R' U' F'"] },
    { n: 49, group: 'L-Shape', algs: ["r U' r2 U r2 U r2 U' r"] },
    { n: 50, group: 'L-Shape', algs: ["r' U r2 U' r2 U' r2 U r'", "y' R U2 R' U' R U' R' F R U R' U' F'"] },
    { n: 53, group: 'L-Shape', algs: ["r' U' R U' R' U R U' R' U2 r", "l' U2 L U L' U' L U L' U l"] },
    { n: 54, group: 'L-Shape', algs: ["r U R' U R U' R' U R U2 r'", "r U2 R' U' R U R' U' R U' r'"] },
    // ---- Lightning bolts
    { n: 7, group: 'Lightning Bolt', algs: ["r U R' U R U2 r'"] },
    { n: 8, group: 'Lightning Bolt', algs: ["r' U' R U' R' U2 r", "l' U' L U' L' U2 l"] },
    { n: 11, group: 'Lightning Bolt', algs: ["r' R2 U R' U R U2 R' U M'", "r U R' U R' F R F' R U2 r'"] },
    { n: 12, group: 'Lightning Bolt', algs: ["M' R' U' R U' R' U2 R U' M", "F R U R' U' F' U F R U R' U' F'"] },
    { n: 39, group: 'Lightning Bolt', algs: ["L F' L' U' L U F U' L'"] },
    { n: 40, group: 'Lightning Bolt', algs: ["R' F R U R' U' F' U R"] },
  ].sort((a, b) => a.n - b.n).map((c) => ({
    id: 'oll-' + c.n,
    set: 'oll',
    name: 'OLL ' + c.n,
    nick: c.nick || '',
    group: c.group,
    prob: '1/' + (c.p || 54),
    algs: c.algs,
  }));

  const PLL = [
    // ---- Edges only
    { name: 'Ua', group: 'Edges only', p: 18, algs: ["M2 U M U2 M' U M2", "R U' R U R U R U' R' U' R2"] },
    { name: 'Ub', group: 'Edges only', p: 18, algs: ["M2 U' M U2 M' U' M2", "R2 U R U R' U' R' U' R' U R'"] },
    { name: 'H', group: 'Edges only', p: 72, algs: ["M2 U M2 U2 M2 U M2"] },
    { name: 'Z', group: 'Edges only', p: 36, algs: ["M' U M2 U M2 U M' U2 M2 (U')", "M2 U M2 U M' U2 M2 U2 M'"] },
    // ---- Corners only
    { name: 'Aa', group: 'Corners only', p: 18, algs: ["x R' U R' D2 R U' R' D2 R2 x'", "y x' R2 D2 R' U' R D2 R' U R' x"] },
    { name: 'Ab', group: 'Corners only', p: 18, algs: ["x R2 D2 R U R' D2 R U' R x'", "y x' R U' R D2 R' U R D2 R2 x"] },
    { name: 'E', group: 'Corners only', p: 36, algs: ["x' R U' R' D R U R' D' R U R' D R U' R' D' x"] },
    // ---- Adjacent corner swap
    { name: 'T', group: 'Adjacent swap', p: 18, algs: ["R U R' U' R' F R2 U' R' U' R U R' F'"] },
    { name: 'F', group: 'Adjacent swap', p: 18, algs: ["R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R"] },
    { name: 'Ja', group: 'Adjacent swap', p: 18, algs: ["x R2 F R F' R U2 r' U r U2 x'", "R' U L' U2 R U' R' U2 R L"] },
    { name: 'Jb', group: 'Adjacent swap', p: 18, algs: ["R U R' F' R U R' U' R' F R2 U' R' (U')"] },
    { name: 'Ra', group: 'Adjacent swap', p: 18, algs: ["R U' R' U' R U R D R' U' R D' R' U2 R' (U')", "R U R' F' R U2 R' U2 R' F R U R U2 R'"] },
    { name: 'Rb', group: 'Adjacent swap', p: 18, algs: ["R2 F R U R U' R' F' R U2 R' U2 R (U)", "R' U2 R U2 R' F R U R' U' R' F' R2"] },
    // ---- Diagonal corner swap
    { name: 'V', group: 'Diagonal swap', p: 18, algs: ["R' U R' U' y R' F' R2 U' R' U R' F R F"] },
    { name: 'Y', group: 'Diagonal swap', p: 18, algs: ["F R U' R' U' R U R' F' R U R' U' R' F R F'"] },
    { name: 'Na', group: 'Diagonal swap', p: 72, algs: ["R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", "z U R' D R2 U' R D' U R' D R2 U' R D' z'"] },
    { name: 'Nb', group: 'Diagonal swap', p: 72, algs: ["R' U R U' R' F' U' F R U R' F R' F' R U' R", "R' U L' U2 R U' L R' U L' U2 R U' L"] },
    // ---- G perms
    { name: 'Ga', group: 'G perms', p: 18, algs: ["R2 U R' U R' U' R U' R2 U' D R' U R D'", "R2 u R' U R' U' R u' R2 y' R' U R"] },
    { name: 'Gb', group: 'G perms', p: 18, algs: ["R' U' R U D' R2 U R' U R U' R U' R2 D", "F' U' F R2 u R' U R U' R u' R2"] },
    { name: 'Gc', group: 'G perms', p: 18, algs: ["R2 U' R U' R U R' U R2 U D' R U' R' D", "y2 R2 F2 R U2 R U2 R' F R U R' U' R' F R2"] },
    { name: 'Gd', group: 'G perms', p: 18, algs: ["R U R' U' D R2 U' R U' R' U R' U R2 D'", "R U R' y' R2 u' R U' R' U R' u R2"] },
  ].map((c) => ({
    id: 'pll-' + c.name,
    set: 'pll',
    name: c.name + ' Perm',
    short: c.name,
    group: c.group,
    prob: '1/' + c.p,
    algs: c.algs,
  }));

  // F2L for the front-right slot. Numbered by group on this site.
  const F2L_GROUPS = [
    ['Basic Inserts', [
      ["U R U' R'"],
      ["U' F' U F", "y' U' R' U R", "y U' L' U L"],
      ["F' U' F", "y' R' U' R", "y L' U' L"],
      ["R U R'"],
    ]],
    ['Both in Top · White Sideways', [
      ["U' R U' R' U R U R'"],
      ["U' R U R' U R U R'"],
      ["U' R U R' U2 R U' R'", "U' R U R' U' R U2 R'"],
      ["U' R U2 R' U2 R U' R'", "U' R U2 R' U' R U2 R'"],
      ["U' R U2 R' U F' U' F", "U' R U2 R' d R' U' R"],
      ["R U' R' U2 y' R' U' R", "R U' R' U d R' U' R", "U F R U R' U' F' U R U' R'"],
      ["U F' U2 F U F' U2 F", "d R' U2 R U2 R' U R", "y' U R' U2 R U2 R' U R"],
      ["U F' U' F U F' U2 F", "d R' U' R U2 R' U R"],
      ["U F' U' F U' F' U' F", "y' U R' U' R U' R' U' R"],
      ["U F' U F U' F' U' F", "y' U R' U R U' R' U' R"],
      ["R' U2 R2 U R2 U R", "U F' U2 F U' R U R'"],
      ["R U R' U2 R U' R' U R U' R'", "y' R' U R U2 y R U R'"],
    ]],
    ['Both in Top · White Up', [
      ["R U2 R' U' R U R'"],
      ["F' U2 F U F' U' F", "y' R' U2 R U R' U' R"],
      ["U2 R U R' U R U' R'", "R U' R' U2 R U R'"],
      ["U2 F' U' F U' F' U F", "F' L' U2 L F", "y' U2 R' U' R U' R' U R"],
      ["U R U2 R' U R U' R'"],
      ["U' F' U2 F U' F' U F", "y' U' R' U2 R U' R' U R"],
      ["R U R' U2 R U R' U' R U R'", "U R U' R' U' R U' R' U R U' R'"],
      ["F U R U' R' F' R U' R'", "y' U' R' U R U R' U R U' R' U R"],
    ]],
    ['Corner in Slot · Edge in Top', [
      ["R U R' U' R U R'"],
      ["R U' R' U R U' R'"],
      ["F' U F U' F' U F", "y' R' U R U' R' U R"],
      ["F' U' F U F' U' F", "R' F R F' U R U' R'", "y' R' U' R U R' U' R"],
      ["U' F' U F U R U' R'", "R' F' R U R U' R' F"],
      ["U R U' R' U' F' U F", "U R U' R' F R' F' R"],
    ]],
    ['Edge in Slot · Corner in Top', [
      ["R U' R' d R' U R", "U' R' F R F' R U' R'", "R U' R' U y' R' U R"],
      ["R U R' U' R U R' U' R U R'", "U R U' R' U R U' R' U R U' R'"],
      ["U R U R' U2 R U R'", "U F' U F U F' U2 F"],
      ["U' R U' R' U2 R U' R'", "U' R U' R' U' R U2 R'"],
      ["U F' U' F U' R U R'", "U F' U' F d' F U F'"],
      ["U' R U R' d R' U' R", "U' R U R' U y' R' U' R"],
    ]],
    ['Both in Slot', [
      ["R U' R' U' R U R' U2 R U' R'", "R U R' U' R U2 R' U' R U R'"],
      ["R U' R' U R U2 R' U R U' R'", "R U R' U2 R U' R' U R U R'"],
      ["R U R' U' R U' R' U2 y' R' U' R", "R U R' U' R U' R' U d R' U' R"],
      ["R U' R' F R U R' U' F' R U' R'", "F' U F U2 R U R' U R U' R'", "R U' R' d R' U' R U' R' U' R"],
      ["R U' R' d R' U2 R U2 R' U R", "R U' R' d R' U2 R U R' U2 R"],
    ]],
  ];

  const F2L = [];
  F2L_GROUPS.forEach(([group, cases]) => {
    cases.forEach((algs) => {
      const n = F2L.length + 1;
      F2L.push({ id: 'f2l-' + n, set: 'f2l', name: 'F2L ' + n, nick: '', group, prob: '', algs });
    });
  });

  // 2-look OLL, step 1: orient the edges (corners ignored).
  const EO = [
    { id: 'eo-dot', set: 'eo', name: 'Dot', nick: 'No edges', group: '2-Look OLL · Edges', prob: '', algs: ["F R U R' U' F' f R U R' U' f'"] },
    { id: 'eo-l', set: 'eo', name: 'L-Shape', nick: 'Hold L at back-left', group: '2-Look OLL · Edges', prob: '', algs: ["f R U R' U' f'"] },
    { id: 'eo-line', set: 'eo', name: 'Line', nick: 'Hold line horizontal', group: '2-Look OLL · Edges', prob: '', algs: ["F R U R' U' F'"] },
  ];

  const TWO_LOOK = new Set(['oll-21', 'oll-22', 'oll-23', 'oll-24', 'oll-25', 'oll-26', 'oll-27',
    'pll-T', 'pll-Y', 'pll-Ua', 'pll-Ub', 'pll-H', 'pll-Z']);
  [OLL, PLL].forEach((list) => list.forEach((c) => { c.twoLook = TWO_LOOK.has(c.id); }));
  EO.forEach((c) => { c.twoLook = true; });

  const byId = {};
  [F2L, OLL, PLL, EO].forEach((list) => list.forEach((c) => { byId[c.id] = c; }));

  const SETS = {
    f2l: { key: 'f2l', title: 'F2L', full: 'First Two Layers', cases: F2L },
    oll: { key: 'oll', title: 'OLL', full: 'Orientation of the Last Layer', cases: OLL },
    pll: { key: 'pll', title: 'PLL', full: 'Permutation of the Last Layer', cases: PLL },
    '2lo': { key: '2lo', title: '2-Look OLL', full: 'Edges first, then corners', cases: EO.concat(OLL.filter((c) => c.twoLook)) },
    '2lp': { key: '2lp', title: '2-Look PLL', full: 'Corners first, then edges', cases: ['pll-T', 'pll-Y', 'pll-Ua', 'pll-Ub', 'pll-H', 'pll-Z'].map((id) => byId[id]) },
  };

  const api = { OLL, PLL, F2L, EO, SETS, byId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ALGS = api;
})(typeof window !== 'undefined' ? window : globalThis);
