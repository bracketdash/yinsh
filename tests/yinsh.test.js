"use strict";
/* Node tests for yinsh.js, the YINSH rules: npm test. */
const G = require("../yinsh.js");
const { check, eq, section, done } = require("./check.js").suite();

const seeded = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
/** A board from pieces at [q, r]: { W: [[0, 0]], w: [...] }. */
const board = (pieces) => {
  const b = Array(G.SIZE).fill(".");
  for (const [c, list] of Object.entries(pieces)) for (const [q, r] of list) b[G.indexOf(q, r)] = c;
  return b.join("");
};
const along = (r, from, n) => Array.from({ length: n }, (_, k) => [from + k, r]);
const names = (list) => list.map((i) => `${G.POINTS[i].q},${G.POINTS[i].r}`).sort().join(" ");

/** Where rings can go, the slow and plain way: step out one point at a time. */
function plainMoves(b, player) {
  const out = [], at = (q, r) => { const i = G.indexOf(q, r); return i < 0 ? "#" : b[i]; };
  G.POINTS.forEach(({ q, r }, from) => {
    if (b[from] !== "WB"[player - 1]) return;
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) {
      let k = 1;
      for (; at(q + x * k, r + y * k) === "."; k++) out.push(`${from},${G.indexOf(q + x * k, r + y * k)}`);
      const start = k;
      while ("wb".includes(at(q + x * k, r + y * k))) k++;
      if (k > start && at(q + x * k, r + y * k) === ".") out.push(`${from},${G.indexOf(q + x * k, r + y * k)}`);
    }
  });
  return out.sort().join(" ");
}

section("The board", () => {
  eq("85 points", G.SIZE, 85);
  const lines = G.LINES.map((l) => l.length).sort((a, b) => a - b);
  eq("the same lines three ways", [lines.length, lines.reduce((a, b) => a + b)], [33, 255]);
  eq("each way", [4, 7, 8, 9, 10].map((n) => lines.filter((x) => x === n).length), [6, 6, 6, 9, 6]);
});

section("Starting", () => {
  let state = G.initialState(), player = 1;
  for (let k = 0; k < 10; k++) ({ state, player } = G.getNextState(state, player, { at: k * 7 }));
  eq("ten rings, then White moves", [state.ph, player, G.count(state.b, "W"), G.count(state.b, "B")], ["move", 1, 5, 5]);
});

section("Moving", () => {
  const b = board({ W: [[-4, 0]], w: [[-2, 0]], b: [[-1, 0]] });
  check("up to the markers, and to the first point past them", ["-3,0", "0,0"].every((x) => names(G.goesTo(b, G.indexOf(-4, 0))).split(" ").includes(x)) && !names(G.goesTo(b, G.indexOf(-4, 0))).split(" ").includes("1,0"));
  check("not over a ring", !G.goesTo(board({ W: [[-4, 0]], B: [[-2, 0]] }), G.indexOf(-4, 0)).includes(G.indexOf(-1, 0)));
  const x = G.after(b, 1, { from: G.indexOf(-4, 0), to: G.indexOf(0, 0) });
  eq("markers flip, but not the one put down", x, board({ w: [[-4, 0], [-1, 0]], b: [[-2, 0]], W: [[0, 0]] }));
});

section("Rows", () => {
  const rings = { W: [[-4, 4], [-3, 4], [-2, 4], [-4, 0], [0, 4]], B: [[-1, -4], [0, -4], [1, -4], [2, -4], [3, -4]] };
  const four = { b: board({ ...rings, w: along(0, -3, 4) }), o: [0, 0], ph: "move", m: 2, w: "" };
  const made = G.getNextState(four, 1, { from: G.indexOf(-4, 0), to: G.indexOf(-4, 1) });
  eq("five in a row have to come off", [made.state.ph, made.player, G.allMoves(made.state, 1).length], ["row", 1, 5]);
  const off = G.getNextState(made.state, 1, G.allMoves(made.state, 1)[0]);
  eq("with a ring, and then it's Black's turn", [off.state.o, off.player, off.state.ph, G.markersOn(off.state.b), G.count(off.state.b, "W")], [[1, 0], 2, "move", 0, 4]);
  eq("six give a choice", G.rowsOf(board({ w: along(0, -3, 6) }), 1).length, 2);
  // One move, a row for both: White's comes off, then Black's, and then it's Black's turn.
  const two = G.getNextState({ ...four, b: board({ ...rings, w: along(0, -3, 4), b: along(2, -4, 5) }) }, 1, { from: G.indexOf(-4, 0), to: G.indexOf(-4, 1) });
  const order = [two.player];
  let now = two;
  for (; now.state.ph === "row"; order.push(now.player)) now = G.getNextState(now.state, now.player, G.allMoves(now.state, now.player)[0]);
  eq("a row for both: whoever moved goes first", [order, now.state.o], [[1, 2, 2], [1, 1]]);
  const full = { b: board({ ...rings, b: along(0, -3, 5) }), o: [0, 0], ph: "move", m: 2, w: "" };
  const after = G.getNextState(full, 1, { from: G.indexOf(0, 4), to: G.indexOf(0, 3) });
  eq("the other side's row is theirs to take", [after.state.ph, after.player], ["row", 2]);
  const then = G.getNextState(after.state, 2, G.allMoves(after.state, 2)[0]);
  eq("and then it's still their turn", [then.state.ph, then.player, then.state.o], ["move", 2, [0, 1]]);
  const third = G.getNextState({ ...made.state, o: [2, 0], b: made.state.b.replace("W", ".").replace("W", ".") }, 1, { ...G.allMoves(made.state, 1)[4] });
  eq("the third ring wins", third.state.w, "w");
});

section("Running out", () => {
  const order = [...Array(G.SIZE).keys()], b = Array(G.SIZE).fill(".");
  order.slice(0, 50).forEach((i) => (b[i] = (G.POINTS[i].q + 2 * G.POINTS[i].r + 30) % 3 ? "w" : "b"));
  [60, 62, 64, 66, 84].forEach((i) => (b[i] = "W"));
  [61, 63, 65, 67].forEach((i) => (b[i] = "B"));
  const text = b.join("");
  if (!G.rowsOf(text, 1).length && !G.rowsOf(text, 2).length) {
    const next = G.getNextState({ b: text, o: [0, 1], ph: "move", m: 2, w: "" }, 1, { from: 84, to: 83 });
    eq("the last marker ends it, for whoever has more rings off", next.state.w, "b");
  } else check("the board has no rows", false);
  eq("with no way to move, you pass", G.allMoves({ b: board({ W: [[-4, 0]] }).replace(/\./g, "B"), o: [4, 0], ph: "move", m: 2, w: "" }, 1), [{ pass: true }]);
});

section("Random games", () => {
  const rng = seeded(5), bad = { moves: 0, last: 0, shown: 0, valid: 0, rows: 0 };
  let steps = 0, ends = 0, rows = 0;
  for (let g = 0; g < 40; g++) {
    let state = G.initialState(), player = 1;
    for (let k = 0; k < 130 && !state.w; k++) {
      const all = G.allMoves(state, player), shown = G.getMoves(state, player);
      if (state.ph === "move" && !all[0].pass && all.map((m) => `${m.from},${m.to}`).sort().join(" ") !== plainMoves(state.b, player)) bad.moves++;
      if (!shown.length || shown.some((m) => !all.some((x) => G.sameMove(x, m)))) bad.shown++;
      if (state.ph === "row") rows++;
      const move = pick(rng() < 0.8 ? shown.slice(0, 5) : all, rng), before = { state, player }, now = G.getNextState(state, player, move);
      if (!G.sameMove(G.lastMove([before, now]), move)) bad.last++;
      ({ state, player } = now);
      steps++;
      if (!G.isValid(JSON.parse(JSON.stringify(state)))) bad.valid++;
      for (const p of [1, 2]) {
        const s = G.symbolOf(p), plain = G.LINES.some((line) => line.map((i) => state.b[i]).join("").includes(s.repeat(5)));
        if (plain !== G.rowsOf(state.b, p).length > 0) bad.rows++;
      }
    }
    if (state.w) ends++;
  }
  check(`played enough (${steps} moves, ${rows} rows, ${ends} finished)`, steps > 1500 && ends > 20 && rows > 60);
  eq("every move matches a plain second version of the rules", bad, { moves: 0, last: 0, shown: 0, valid: 0, rows: 0 });
});

section("Boards set by hand, and saves", () => {
  eq("nonsense isn't valid", [null, {}, { ...G.initialState(), b: "w" }, { ...G.initialState(), ph: "x" }, { ...G.initialState(), o: [4, 0] }].map(G.isValid), Array(5).fill(false));
  const rings = { W: [[-4, 4], [-3, 4], [-2, 4]], B: [[-1, -4], [0, -4], [1, -4], [2, -4], [3, -4]] };
  const b = board({ ...rings, w: [[0, 0]] });
  eq("missing rings were taken off", [G.problemWith(b), G.stateFor(b).o, G.isValid(G.stateFor(b))], ["", [2, 0], true]);
  eq("what's wrong", [board({ ...rings, W: [], w: [[0, 0]] }), board({ ...rings, W: along(4, -4, 5).concat([[0, 0]]) }), board({ ...rings, w: along(0, -3, 5) })].map(G.problemWith), ["rings", "many", "row"]);
});

section("Whose turn, with rings still going down", () => {
  const board = (w, b) => "W".repeat(w) + "B".repeat(b) + ".".repeat(G.SIZE - w - b);
  eq("the side with fewer", [[1, 0], [4, 5], [5, 4], [0, 1]].map(([w, b]) => [1, 2].map((p) => G.turnFor(board(w, b), p))), [[2, 2], [1, 1], [2, 2], [1, 1]]);
  eq("either, when they have the same", [1, 2].map((p) => G.turnFor(board(3, 3), p)), [1, 2]);
  eq("either, once there are markers", [1, 2].map((p) => G.turnFor(board(5, 4).slice(0, -1) + "w", p)), [1, 2]);
});

/* ---------- MinnieMax on its own: the app's search, with no page ---------- */
const MinnieMax = require("minnie-max");
const timer = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => (ms ? timer(fn, ms, ...args) : setImmediate(fn, ...args));
const search = (state, player, movesAhead) =>
  new MinnieMax({
    getMoves: (a) => G.getMoves(a.state, a.player),
    getNextState: (a) => G.getNextState(a.state, a.player, a.move),
    getStateScore: (a) => G.getStateScore(a.state, a.player, a.movesRemaining),
    isGameOver: (a) => G.isOver(a.state),
    getStateKey: (a) => G.keyOf(a.state) + a.player,
    maxMovesAhead: movesAhead, efforts: { medium: Infinity },
  }).getScoredMoves(state, player);

/** The value of a position, trying everything it's shown. */
function plain(state, player, me, depth) {
  if (G.isOver(state) || depth === 0) return G.getStateScore(state, me, depth) - G.getStateScore(state, G.other(me), depth);
  const values = G.getMoves(state, player).map((m) => G.getNextState(state, player, m)).map((s) => plain(s.state, s.player, me, depth - 1));
  return player === me ? Math.max(...values) : Math.min(...values);
}

section("MinnieMax", async () => {
  const rng = seeded(4);
  let wrong = 0, tried = 0;
  for (let g = 0; g < 16; g++) {
    let state = G.initialState(), player = 1;
    for (let k = 0; k < 8 + g * 3 && !state.w; k++) ({ state, player } = G.getNextState(state, player, pick(G.getMoves(state, player), rng)));
    if (state.w) continue;
    tried++;
    const mine = (await search(state, player, 2))[0].score, real = plain(state, player, player, 2);
    if (G.outcome(real) === "even" ? Math.abs(mine - real) > 1e-6 : G.outcome(mine) !== G.outcome(real)) wrong++;
  }
  check("played enough", tried > 8);
  eq(`scores ${tried} boards as a plain search does`, wrong, 0);
}).then(() => done());
