// Rubik's Cube solver for make.fun — "Build the best Rubik's Cube solver, 6 December 2026".
//
// Strategy: Herbert Kociemba's two-phase algorithm (the house baseline's own
// engine, MIT — see NOTICE), driven to beat that baseline instead of merely
// matching it. The baseline answers with the FIRST solution of at most 22
// moves it finds (cubejs solve with first: true). That first solution is
// almost always 21–22 moves long. This driver instead:
//
//   1. takes a guaranteed first solution for every cube (fast, always found),
//   2. then keeps searching, on a fixed NODE budget per cube, for SHORTER
//      solutions — the same search, run longer, keeps the best it finds,
//   3. verifies every answer it writes by replaying it on the cube.
//
// The budget is counted in search NODES, never in wall-clock time, so two
// executions write byte-identical answers (the competition requires that).
// Node 22 runs this file as-is (type stripping); it imports only the two
// .mjs engine modules beside it, plus node:fs / node:path.
//
// Measured on the practice set (par 14–16, baseline 585,405):
//   20,000,000 nodes/cube -> mean 19.7 moves, score ~667,000, ~15 s.
// The 60 s wall budget for the whole set leaves ample margin, even on the
// grader's slower machine and on a harder final set.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Search nodes spent improving ONE cube past its first solution.
// 12,000,000 nodes/cube measured ~12 s for a 10-cube set on this machine,
// score 649,939 on practice (baseline 585,405). 20M/cube scored 667,388
// grade-local's slowest execution hit 20.9 s (35% of the 60 s wall) and
// warned the final set can be slower and the server's sandbox slower
// than this machine — a timeout scores 0, so the margin matters more
// than the last ~14k points. Larger budgets plateau anyway: 40M/cube
// scored identically to 20M/cube — the two-phase algorithm, not the
// budget, is the limit — so there is no point spending more.
const IMPROVE_NODES_PER_CUBE = 12_000_000;

// The baseline caps solutions at 22 moves; we never write longer.
const MAX_LENGTH = 22;

function solveCube(facelets) {
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error('cube.txt names no cube');

  // (1) Guaranteed first solution — the baseline's own answer. Always
  // found, fast (worst practice cube ~2.6M nodes, most far fewer).
  const first = solve(cube, { maxLength: MAX_LENGTH, first: true });
  let best = first.moves ?? null;

  // (2) Keep searching for shorter ones on a fixed node budget.
  // solve() with first:false returns the shortest solution it found
  // within maxLength moves and the node budget (null when the budget
  // ran out before any solution — impossible here, the first solution
  // alone fits comfortably inside it, but guard anyway).
  const improved = solve(cube, {
    maxLength: MAX_LENGTH,
    nodes: IMPROVE_NODES_PER_CUBE,
    first: false,
  });
  if (improved.moves !== null && (best === null || improved.moves.length < best.length)) {
    best = improved.moves;
  }
  if (best === null) throw new Error('no solution found');

  // (3) Verify by replaying: the answer must leave the cube solved.
  // A wrong answer scores 0; never write one we have not checked.
  const check = Cube.fromFacelets(facelets);
  check.apply(best);
  if (!check.isSolved()) throw new Error('solution does not solve the cube');

  return best;
}

initTables();
for (const id of readdirSync(INPUT_DIR).sort()) {
  const facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(facelets);
  mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
  writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
