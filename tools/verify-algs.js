#!/usr/bin/env node
/*
 * Verifies every algorithm in js/algs.js with the cube simulator:
 *  - OLL: keeps F2L solved; all algs of a case solve the same orientation case;
 *         the 57 cases are distinct.
 *  - PLL: keeps F2L and orientation; all algs of a case solve the same case
 *         (up to AUF); the 21 cases are distinct; the primary alg's diagram
 *         is "aligned" (pieces that do not move sit at home).
 *  - F2L: keeps the cross and the other three slots; all algs of a case solve
 *         the same pair; the 41 cases are distinct and complete.
 * Run: node tools/verify-algs.js
 */
'use strict';
const path = require('path');
const C = require(path.join(__dirname, '../js/cube.js'));
const A = require(path.join(__dirname, '../js/algs.js'));
const { Cube, AUF } = C;

let errors = 0;
const fail = (msg) => { errors++; console.log('  ✗ ' + msg); };

const setupOf = (alg) => C.caseState(alg);

// ---------- OLL ----------
function ollKey(cube) {
  // Yellow mask of the last layer (top + side stickers), canonical over U turns.
  let best = null;
  for (const auf of AUF) {
    const c = cube.clone().apply(auf).normalize();
    const st = c.stickers();
    let s = '';
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
      s += c.sticker([x, 1, z], [0, 1, 0], st) === 'U' ? 'Y' : '.';
      if (x !== 0) s += c.sticker([x, 1, z], [x, 0, 0], st) === 'U' ? 'Y' : '.';
      if (z !== 0) s += c.sticker([x, 1, z], [0, 0, z], st) === 'U' ? 'Y' : '.';
    }
    if (best === null || s < best) best = s;
  }
  return best;
}

function orientedCounts(cube) {
  const c = cube.clone().normalize();
  const st = c.stickers();
  let e = 0, k = 0;
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) {
    if (x === 0 && z === 0) continue;
    const up = c.sticker([x, 1, z], [0, 1, 0], st) === 'U';
    if (x === 0 || z === 0) e += up; else k += up;
  }
  return { e, k };
}

const EDGE_GROUPS = { Dot: 0, OCLL: 4 };

console.log('OLL');
const ollKeys = new Map();
for (const cs of A.OLL) {
  let key0 = null;
  cs.algs.forEach((alg, i) => {
    const s = setupOf(alg);
    if (!s.isF2LSolved()) return fail(`${cs.name} alg ${i + 1} breaks F2L: ${alg}`);
    const k = ollKey(s);
    if (i === 0) {
      key0 = k;
      const { e, k: kk } = orientedCounts(s);
      const want = EDGE_GROUPS[cs.group];
      if (want !== undefined && e !== want) fail(`${cs.name}: group ${cs.group} expects ${want} oriented edges, got ${e}`);
      if (want === undefined && e !== 2) fail(`${cs.name}: expected 2 oriented edges, got ${e}`);
      if (cs.group === 'Corners Oriented' && kk !== 4) fail(`${cs.name}: expected 4 oriented corners`);
      if (cs.group === 'OCLL' && kk === 4) fail(`${cs.name}: is a skip`);
    } else if (k !== key0) fail(`${cs.name} alg ${i + 1} solves a different case: ${alg}`);
  });
  if (key0) {
    if (ollKeys.has(key0)) fail(`${cs.name} duplicates ${ollKeys.get(key0)}`);
    ollKeys.set(key0, cs.name);
  }
}
console.log(`  ${A.OLL.length} cases, ${ollKeys.size} distinct`);

// ---------- PLL ----------
function pllKey(alg) {
  let best = null;
  for (const m of AUF) for (const k of AUF) {
    const sig = setupOf(m + ' ' + alg + ' ' + k).signature();
    if (best === null || sig < best) best = sig;
  }
  return best;
}
const isLLPiece = (h) => h[1] === 1 && !(h[0] === 0 && h[2] === 0);
function displaced(cube) {
  return cube.cubies.filter((c) => isLLPiece(c.home) && (c.pos[0] !== c.home[0] || c.pos[1] !== c.home[1] || c.pos[2] !== c.home[2])).length;
}

console.log('PLL');
const pllKeys = new Map();
for (const cs of A.PLL) {
  let key0 = null;
  cs.algs.forEach((alg, i) => {
    const s = setupOf(alg);
    if (!s.isF2LSolved()) return fail(`${cs.name} alg ${i + 1} breaks F2L: ${alg}`);
    if (s.face('U').some((f) => f !== 'U')) return fail(`${cs.name} alg ${i + 1} changes orientation: ${alg}`);
    const k = pllKey(alg);
    if (i === 0) {
      key0 = k;
      // Alignment: is there a trailing AUF that leaves fewer pieces displaced?
      const counts = AUF.map((a) => displaced(setupOf(alg + ' ' + a)));
      const min = Math.min(...counts);
      if (counts[0] !== min) fail(`${cs.name}: append "${AUF[counts.indexOf(min)]}" to align diagram (displaced ${counts[0]} → ${min})`);
    } else if (k !== key0) fail(`${cs.name} alg ${i + 1} solves a different case: ${alg}`);
  });
  if (key0) {
    if (pllKeys.has(key0)) fail(`${cs.name} duplicates ${pllKeys.get(key0)}`);
    pllKeys.set(key0, cs.name);
  }
}
console.log(`  ${A.PLL.length} cases, ${pllKeys.size} distinct`);

// ---------- F2L ----------
const CORNER = [1, -1, 1], EDGE = [1, 0, 1];
const isSlotPos = (p) => (p[0] === 1 && p[2] === 1 && p[1] <= 0);
function f2lKey(cube) {
  let best = null;
  for (const auf of AUF) {
    const c = cube.clone().apply(auf).normalize();
    const parts = c.cubies
      .filter((q) => C.key(q.home, [0, 0, 0]) === C.key(CORNER, [0, 0, 0]) || C.key(q.home, [0, 0, 0]) === C.key(EDGE, [0, 0, 0]))
      .map((q) => q.pos.join(',') + ':' + q.ori.map((v) => v.join(',')).join(';'));
    const s = parts.join(' ');
    if (best === null || s < best) best = s;
  }
  return best;
}
function f2lValid(cube) {
  // cross + the other three slots intact, FR slot not already solved
  return cube.solvedWhere((p) => p[1] <= 0 && !isSlotPos(p)) && !cube.isF2LSolved();
}

console.log('F2L');
const f2lKeys = new Map();
for (const cs of A.F2L) {
  let key0 = null;
  cs.algs.forEach((alg, i) => {
    const s = setupOf(alg);
    if (!f2lValid(s)) return fail(`${cs.name} alg ${i + 1} is not a valid FR-slot F2L alg: ${alg}`);
    const k = f2lKey(s);
    if (i === 0) key0 = k;
    else if (k !== key0) fail(`${cs.name} alg ${i + 1} solves a different case: ${alg}`);
  });
  if (key0) {
    if (f2lKeys.has(key0)) fail(`${cs.name} duplicates ${f2lKeys.get(key0)}`);
    f2lKeys.set(key0, cs.name);
  }
}
console.log(`  ${A.F2L.length} cases, ${f2lKeys.size} distinct`);
if (A.F2L.length !== 41) fail(`F2L should have 41 cases, has ${A.F2L.length}`);
if (A.OLL.length !== 57) fail(`OLL should have 57 cases, has ${A.OLL.length}`);
if (A.PLL.length !== 21) fail(`PLL should have 21 cases, has ${A.PLL.length}`);

console.log(errors ? `\n${errors} problem(s) found` : '\nAll algorithms verified ✓');
process.exit(errors ? 1 : 0);
