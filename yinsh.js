/* YINSH rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A state is { b, o, ph, m, w }:
 *   b   the 85 points, a character each, row by row from the top: "W" or "B" a ring, "w" or "b" a
 *       marker showing white or black, "." empty
 *   o   how many rings each side has taken off for a row, [white, black]. Three wins.
 *   ph  what the player does next: "put" a ring down, "move" one, or take a "row" off
 *   m   who moved a ring last, 1 or 2. When a move makes rows, it's them who goes next once the rows are off.
 *   w   "" while the game is on, "w" or "b" for who has won, or "d" for a draw
 * Player 1 is white and goes first.
 *
 * A move is { at } to put a ring down, { from, to } to move one (leaving a marker behind), { row, ring }
 * to take off five markers (a number in ROWS) and one of your rings, or { pass: true } when no ring can move.
 */
(function (root) {
  "use strict";

  const WIN = 100000, RINGS = 5, MARKERS = 51, GOAL = 3;
  const NAMES = { w: "White", b: "Black" };

  /* The points: a hexagon with six to a side, without its corners. Each is { q, r }: r is the row, and
     q goes along it. The three lines through a point go along q, along r, and along both. */
  const POINTS = [], INDEX = new Map();
  for (let r = -5; r <= 5; r++) for (let q = -5; q <= 5; q++) {
    const s = -q - r;
    if (Math.abs(s) > 5 || [q, r, s].filter((x) => Math.abs(x) === 5).length > 1) continue;
    INDEX.set(q + "," + r, POINTS.length);
    POINTS.push({ q, r });
  }
  const SIZE = POINTS.length;
  const indexOf = (q, r) => INDEX.get(q + "," + r) ?? -1;
  const WAYS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  /* RAYS[point][way] is the points from there to the edge. */
  const RAYS = POINTS.map(({ q, r }) => WAYS.map(([dq, dr]) => {
    const out = [];
    for (let k = 1; ; k++) { const i = indexOf(q + dq * k, r + dr * k); if (i < 0) return out; out.push(i); }
  }));
  const LINES = [];
  POINTS.forEach((_, i) => { for (let d = 0; d < 3; d++) if (!RAYS[i][d + 3].length) LINES.push([i, ...RAYS[i][d]]); });
  /** Every five points in a line. */
  const ROWS = LINES.flatMap((line) => line.slice(0, -4).map((_, k) => line.slice(k, k + 5)));

  const other = (player) => (player === 1 ? 2 : 1);
  const symbolOf = (player) => (player === 1 ? "w" : "b");
  const ringOf = (player) => (player === 1 ? "W" : "B");
  const count = (b, c) => { let n = 0; for (let i = 0; i < b.length; i++) if (b[i] === c) n++; return n; };
  const markersOn = (b) => count(b, "w") + count(b, "b");

  const initialState = () => ({ b: ".".repeat(SIZE), o: [0, 0], ph: "put", m: 2, w: "" });
  const isOver = (state) => state.w !== "";

  /** Where a ring can go: any way over empty points, and over one unbroken run of markers to the first empty one after it. */
  function goesTo(b, from) {
    const out = [];
    for (const ray of RAYS[from]) {
      let jumped = false;
      for (const i of ray) {
        const c = b[i];
        if (c === ".") { out.push(i); if (jumped) break; } else if (c === "w" || c === "b") jumped = true;
        else break;
      }
    }
    return out;
  }

  /** The points between two on a line. */
  function between(from, to) {
    for (const ray of RAYS[from]) { const k = ray.indexOf(to); if (k >= 0) return ray.slice(0, k); }
    return [];
  }

  /** The rows of five a side has, as numbers in ROWS. */
  function rowsOf(b, player) {
    const s = symbolOf(player), out = [];
    for (let k = 0; k < ROWS.length; k++) {
      const row = ROWS[k];
      if (b[row[2]] === s && b[row[0]] === s && b[row[4]] === s && b[row[1]] === s && b[row[3]] === s) out.push(k);
    }
    return out;
  }

  const placesOf = (b, c) => { const out = []; for (let i = 0; i < b.length; i++) if (b[i] === c) out.push(i); return out; };

  /** Every legal move. */
  function allMoves(state, player) {
    if (state.w) return [];
    const { b, ph } = state, rings = placesOf(b, ringOf(player));
    if (ph === "put") return placesOf(b, ".").map((at) => ({ at }));
    if (ph === "row") return rowsOf(b, player).flatMap((row) => rings.map((ring) => ({ row, ring })));
    const out = rings.flatMap((from) => goesTo(b, from).map((to) => ({ from, to })));
    return out.length ? out : [{ pass: true }];
  }

  const sameMove = (a, b) => !!a && !!b && ["at", "from", "to", "row", "ring", "pass"].every((k) => a[k] === b[k]);
  const isLegal = (state, player, move) => allMoves(state, player).some((m) => sameMove(m, move));

  /** The points after a move. */
  function after(b, player, move) {
    if (move.pass) return b;
    const x = b.split("");
    if (move.at !== undefined) x[move.at] = ringOf(player);
    else if (move.row !== undefined) {
      for (const i of ROWS[move.row]) x[i] = ".";
      x[move.ring] = ".";
    } else {
      x[move.from] = symbolOf(player);
      for (const i of between(move.from, move.to)) x[i] = x[i] === "w" ? "b" : x[i] === "b" ? "w" : x[i];
      x[move.to] = ringOf(player);
    }
    return x.join("");
  }

  /** What comes next on a board, when `m` was the last to move a ring: their rows come off first, then the other side's. */
  function settle(b, o, m) {
    if (rowsOf(b, m).length) return { state: { b, o, ph: "row", m, w: "" }, player: m };
    const next = other(m);
    if (rowsOf(b, next).length) return { state: { b, o, ph: "row", m, w: "" }, player: next };
    // With no markers left to put down, whoever has more rings off wins.
    const w = markersOn(b) < MARKERS ? "" : o[0] === o[1] ? "d" : o[0] > o[1] ? "w" : "b";
    return { state: { b, o, ph: "move", m, w }, player: next };
  }

  function getNextState(state, player, move) {
    const b = after(state.b, player, move), { o } = state, next = other(player);
    if (state.ph === "put") {
      const done = count(b, "W") + count(b, "B") === RINGS * 2;
      return { state: { b, o, ph: done ? "move" : "put", m: player, w: "" }, player: next };
    }
    if (state.ph === "row") {
      const now = o.slice();
      now[player - 1]++;
      if (now[player - 1] === GOAL) return { state: { b, o: now, ph: "move", m: state.m, w: symbolOf(player) }, player: next };
      return settle(b, now, state.m);
    }
    return settle(b, o, player);
  }

  /* ---------- scoring for MinnieMax ---------- */

  // What things are worth: a ring off, markers of yours among five in a line, and places your rings can go.
  // Found by playing thousands of games.
  const WEIGHTS = { off: 130, row: [0, 0.2, 1, 4, 13, 75], blocked: 0.6, reach: 0.3, marker: 1, wide: 16 };

  // Every five in a line, for each point, to count them quickly.
  const flat = ROWS.flat();

  /** What a board is worth to each side, [white, black]. */
  function worthOf(b) {
    const W = WEIGHTS, out = [0, 0];
    for (let k = 0; k < flat.length; k += 5) {
      let w = 0, x = 0, rings = 0;
      for (let j = k; j < k + 5; j++) {
        const c = b[flat[j]];
        if (c === "w") w++; else if (c === "b") x++; else if (c !== ".") rings++;
      }
      if (!w && !x) continue;
      const f = rings > 1 ? W.blocked * W.blocked : rings ? W.blocked : 1;
      out[0] += W.row[w] * f;
      out[1] += W.row[x] * f;
    }
    for (let i = 0; i < SIZE; i++) {
      const c = b[i];
      if (c === "w") out[0] += W.marker;
      else if (c === "b") out[1] += W.marker;
      else if (c !== ".") {
        let n = 0;
        for (const ray of RAYS[i]) for (let j = 0; j < ray.length; j++) { const y = b[ray[j]]; if (y === ".") n++; else if (y === "W" || y === "B") break; }
        out[c === "W" ? 0 : 1] += W.reach * n;
      }
    }
    return out;
  }

  let lastB = "", lastWorth = null; // both sides' scores are asked for, one after the other
  function getStateScore(state, player, movesRemaining = 0) {
    if (state.w) return state.w === symbolOf(player) ? WIN + movesRemaining : 0;
    if (state.b !== lastB) { lastB = state.b; lastWorth = worthOf(state.b); }
    return lastWorth[player - 1] + WEIGHTS.off * state.o[player - 1];
  }

  /** The moves MinnieMax looks at: the most promising, the best first, which helps it see further. */
  function getMoves(state, player) {
    const all = allMoves(state, player);
    if (all.length < 2) return all;
    const them = other(player), list = [];
    for (const move of all) {
      const next = getNextState(state, player, move).state;
      if (next.w === symbolOf(player)) return [move];
      list.push({ move, rank: getStateScore(next, player) - getStateScore(next, them) });
    }
    return list.sort((x, y) => y.rank - x.rank).slice(0, WEIGHTS.wide).map(({ move }) => move);
  }

  const outcome = (score) => (score >= WIN / 2 ? "win" : score <= -WIN / 2 ? "lose" : "even");
  const keyOf = (state) => state.b + state.o.join("") + state.ph + state.m;

  /** The move that led to the last step of a game, or null: a new game, an edited board, or the turn handed over. */
  function lastMove(history) {
    const [before, now] = history.length > 1 ? history.slice(-2) : [];
    if (!before) return null;
    return allMoves(before.state, before.player).find((m) => {
      if (!m.pass && after(before.state.b, before.player, m) !== now.state.b) return false;
      const next = getNextState(before.state, before.player, m);
      return next.player === now.player && keyOf(next.state) === keyOf(now.state);
    }) || null;
  }

  /** What's wrong with a board set up by hand: "" when nothing is, or "rings", "many", "row" or "full". */
  function problemWith(b) {
    const w = count(b, "W"), x = count(b, "B"), markers = markersOn(b);
    if (w > RINGS || x > RINGS) return "many";
    if (markers && (w < RINGS - GOAL + 1 || x < RINGS - GOAL + 1)) return "rings";
    if (!markers && (w < RINGS || x < RINGS) && Math.abs(w - x) > 1) return "rings";
    if (rowsOf(b, 1).length || rowsOf(b, 2).length) return "row";
    return markers >= MARKERS ? "full" : "";
  }

  /** Who goes next on a board set up by hand: `player`, unless rings are still going down and the other side has fewer. */
  function turnFor(b, player) {
    const w = count(b, "W"), x = count(b, "B");
    return markersOn(b) || w === x ? player : w < x ? 1 : 2;
  }

  /** A board set up by hand, with `player` to go. With markers down, missing rings are the ones taken off for rows. */
  function stateFor(b, player = 1) {
    const w = count(b, "W"), x = count(b, "B"), putting = !markersOn(b) && w + x < RINGS * 2;
    return { b, o: putting ? [0, 0] : [Math.max(0, RINGS - w), Math.max(0, RINGS - x)], ph: putting ? "put" : "move", m: other(player), w: "" };
  }

  function isValid(state) {
    if (!state || typeof state.b !== "string" || state.b.length !== SIZE || /[^WBwb.]/.test(state.b)) return false;
    const { b, o, ph, m, w } = state;
    if (!Array.isArray(o) || o.length !== 2 || !o.every((n) => Number.isInteger(n) && n >= 0 && n <= GOAL)) return false;
    if (!["put", "move", "row"].includes(ph) || ![1, 2].includes(m) || !["", "w", "b", "d"].includes(w)) return false;
    return ph === "put" ? !markersOn(b) && count(b, "W") + count(b, "B") < RINGS * 2 && Math.max(count(b, "W"), count(b, "B")) <= RINGS : count(b, "W") + o[0] === RINGS && count(b, "B") + o[1] === RINGS;
  }

  const api = {
    WIN, RINGS, MARKERS, GOAL, WEIGHTS, NAMES, POINTS, SIZE, RAYS, LINES, ROWS, other, symbolOf, ringOf, indexOf, count, markersOn, initialState, isOver, goesTo, between, rowsOf, placesOf, allMoves,
    sameMove, isLegal, after, getNextState, worthOf, getStateScore, getMoves, outcome, keyOf, lastMove, problemWith, turnFor, stateFor, isValid,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Yinsh = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
