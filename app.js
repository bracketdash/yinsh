const Y = window.Yinsh;
const STORAGE_KEY = "yinsh";
const COLOR = { w: "white", b: "black" };
const DOWN = Math.sqrt(3) / 2; // from one row of points to the next, when points are 1 apart

const $ = (id) => document.getElementById(id);
const boardEl = $("board"), statusEl = $("status"), hintEl = $("hint"), tallyEl = $("tally"), paletteEl = $("palette");
const undoEl = $("undo"), passEl = $("pass"), turnEl = $("switch-turn"), editEl = $("edit"), clearEl = $("clear");

let scores = null; // every move with its score, best first, for the board shown
let picked = -1;   // the ring being moved
let row = -1;      // the row being taken off, as a number in Y.ROWS
let brush = "W";   // the piece a tap puts down while editing, or "." to clear
let cells = [];

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state, player: player === 2 ? 2 : 1 };
};
/** What the board shows: the game, or the board being edited. */
/** The board to draw: the one being edited, or the game's. */
function shown(minnie) {
  if (!minnie.editing) return current(minnie);
  const { b } = minnie.editing.state, player = Y.turnFor(b, minnie.editing.player);
  return { state: Y.stateFor(b, player), player };
}

/** Is the board being edited still the way it was? Then Done just goes back to the game, even one that's over. */
const asItWas = (minnie) => JSON.stringify(minnie.editing.state) === JSON.stringify(current(minnie).state);

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const isRing = (c) => c === "W" || c === "B";
const isMarker = (c) => c === "w" || c === "b";
const colorOf = (c) => COLOR[c.toLowerCase()];
const nameOf = (c) => (c === "." ? "empty" : `${colorOf(c)} ${isRing(c) ? "ring" : "marker"}`);

/* ---------- the board ---------- */

/** Where a point is, in points across and down. */
const placeOf = (i) => ({ x: Y.POINTS[i].q + Y.POINTS[i].r / 2 + 5, y: (Y.POINTS[i].r + 5) * DOWN + 0.53 });

function build() {
  const lines = Y.LINES.map((line) => {
    const a = placeOf(line[0]), b = placeOf(line[line.length - 1]);
    return `M${a.x.toFixed(3)} ${a.y.toFixed(3)}L${b.x.toFixed(3)} ${b.y.toFixed(3)}`;
  });
  boardEl.innerHTML = `<svg viewBox="0 0 10 9.72" aria-hidden="true"><path d="${lines.join("")}" /></svg>`;
  cells = Y.POINTS.map((_, i) => {
    const el = document.createElement("button"), { x, y } = placeOf(i);
    el.type = "button";
    el.dataset.i = i;
    el.style.left = `calc(var(--u) * ${(x - 0.5).toFixed(3)})`;
    el.style.top = `calc(var(--u) * ${(y - 0.5).toFixed(3)})`;
    el.innerHTML = '<span class="marker" hidden></span><span class="ring" hidden></span>';
    boardEl.append(el);
    return el;
  });
  paletteEl.innerHTML = [..."WwBb."].map((c) => `<button type="button" class="ps-plain" data-piece="${c}" aria-label="${c === "." ? "Clear a point" : nameOf(c)}">${c === "." ? '<svg viewBox="0 0 24 24" aria-hidden="true" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>' : `<span class="${isRing(c) ? "ring" : "marker"} ${colorOf(c)}"></span>`}</button>`).join("");
}

/** Which way an arrow key goes from a point: to the nearest one that can be used, more that way than sideways. */
const AIM = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function towards(i, { key }) {
  const aim = AIM[key];
  if (!aim) return undefined;
  const from = placeOf(i);
  let best = i, least = Infinity;
  cells.forEach((el, j) => {
    if (j === i || el.disabled) return;
    const at = placeOf(j), x = at.x - from.x, y = at.y - from.y, ahead = x * aim[0] + y * aim[1], aside = Math.abs(x * aim[1]) + Math.abs(y * aim[0]);
    if (ahead < 0.1 || aside > ahead * 1.8) return;
    if (ahead + aside * 1.5 < least) { least = ahead + aside * 1.5; best = j; }
  });
  return best;
}
const keys = Playset.grid.keys(boardEl, { cells: () => cells, cols: 10, to: towards });

/* ---------- drawing ---------- */

function render(minnie) {
  const { state, player } = shown(minnie), editing = !!minnie.editing, s = Y.symbolOf(player), ringType = Y.ringOf(player), { b } = state;
  const drawn = !editing && minnie.isDrawByRepetition(); // the same position came up a third time
  const over = !editing && (Y.isOver(state) || drawn), aiTurn = minnie.isAiTurn(); // MinnieMax is choosing its own move
  const moves = editing || over || aiTurn ? [] : Y.allMoves(state, player), stuck = moves.length === 1 && !!moves[0].pass;
  const best = moves.length && scores ? scores[0].move : null;
  const rows = moves.length && state.ph === "row" ? Y.rowsOf(b, player) : [];
  if (rows.length === 1) row = rows[0]; // there's nothing to choose
  if (!rows.includes(row)) row = -1;
  const inRows = new Set(rows.flatMap((k) => Y.ROWS[k])), chosen = new Set(row >= 0 ? Y.ROWS[row] : []);
  const targets = new Set(picked >= 0 ? moves.filter((m) => m.from === picked).map((m) => m.to) : []), movable = new Set(moves.map((m) => m.from));
  const last = editing || picked >= 0 ? null : Y.lastMove(minnie.history);
  const lastAt = !last || last.pass ? [] : last.row !== undefined ? [...Y.ROWS[last.row], last.ring] : last.at !== undefined ? [last.at] : [last.from, last.to];
  const bestTo = best ? best.at ?? best.to ?? -1 : -1, bestRing = best ? best.from ?? best.ring ?? -1 : -1, bestRow = new Set(best && best.row !== undefined ? Y.ROWS[best.row] : []);

  cells.forEach((el, i) => {
    const c = b[i], [marker, ring] = el.children, ghost = bestTo === i;
    marker.className = `marker ${isMarker(c) ? colorOf(c) : ""}${bestRow.has(i) ? " is-suggested" : ""}`;
    marker.hidden = !isMarker(c);
    ring.className = `ring ${isRing(c) ? colorOf(c) : ghost ? `${COLOR[s]} faint` : ""}${ghost || bestRing === i ? " is-suggested" : ""}`;
    ring.hidden = !isRing(c) && !ghost;
    const target = targets.has(i), isLast = lastAt.includes(i), takes = row >= 0 && c === ringType;
    el.className = `ps-plain point${isLast ? " last" : ""}${i === picked || chosen.has(i) ? " is-picked" : ""}${target ? " target" : ""}`;
    el.disabled = !(editing || target || takes || inRows.has(i) || movable.has(i) || (moves.length && state.ph === "put" && c === "."));
    let label = `Row ${Y.POINTS[i].r + 6}, ${cells.slice(0, i).filter((_, j) => Y.POINTS[j].r === Y.POINTS[i].r).length + 1}: ${nameOf(c)}`;
    if (editing) label += ", tap to change";
    else if (target) label += ", move here";
    else if (chosen.has(i)) label += ", coming off";
    else if (takes) label += ", take this ring off";
    if (bestTo === i) label += state.ph === "put" ? ", best move: put a ring here" : ", best move: to here";
    if (bestRing === i) label += state.ph === "row" ? ", best move: take this ring off" : ", best move: this ring";
    if (bestRow.has(i)) label += ", best move: take this marker off";
    if (isLast) label += ", last move";
    el.setAttribute("aria-label", label);
  });
  boardEl.classList.toggle("editing", editing);

  // The rings each side has taken off, and how many markers are left.
  tallyEl.innerHTML = [1, 2].map((p) => {
    const off = state.o[p - 1], color = COLOR[Y.symbolOf(p)];
    return `<span role="img" aria-label="${Y.NAMES[Y.symbolOf(p)]} has taken off ${plural(off, "ring")} of ${Y.GOAL}">${Array.from({ length: Y.GOAL }, (_, k) => (k < off ? `<i class="is-off"><b class="ring ${color}"></b></i>` : "<i></i>")).join("")}</span>`;
  }).join(`<span>${plural(Math.max(0, Y.MARKERS - Y.markersOn(b)), "marker")} left</span>`);

  statusEl.classList.toggle("is-over", over);
  if (drawn) statusEl.textContent = "A draw: the same position came up three times.";
  else if (over) statusEl.textContent = state.w === "d" ? "A draw" : `${Y.NAMES[state.w]} wins!`;
  else statusEl.innerHTML = `<span class="ps-dot dot-${COLOR[s]}"></span>${Y.NAMES[s]} ${state.ph === "row" ? "has a row" : "to move"}`;
  hintEl.textContent = hintText(minnie, state, player, { over, drawn, aiTurn, stuck });
  undoEl.disabled = !minnie.canUndo();
  passEl.hidden = !stuck;
  turnEl.textContent = `${Y.NAMES[Y.symbolOf(Y.other(player))]}'s turn instead`;
  turnEl.disabled = aiTurn || over || state.ph === "row" || state.ph === "put" && (!editing || Y.turnFor(b, 1) === Y.turnFor(b, 2));
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = editing ? !asItWas(minnie) && !!Y.problemWith(b) : aiTurn;
  editEl.classList.toggle("ps-btn--primary", editing);
  clearEl.hidden = !editing;
  paletteEl.hidden = !editing;
  paletteEl.querySelectorAll("button").forEach((el) => el.setAttribute("aria-pressed", String(el.dataset.piece === brush)));
  keys.keep();
}

function hintText(minnie, state, player, { over, drawn, aiTurn, stuck }) {
  const me = Y.NAMES[Y.symbolOf(player)], them = Y.NAMES[Y.symbolOf(Y.other(player))];
  if (minnie.editing) {
    const wrong = !asItWas(minnie) && Y.problemWith(state.b);
    if (wrong === "many") return "Each side has at most 5 rings.";
    if (wrong === "rings") return Y.markersOn(state.b) ? "Put down each side's rings: 3 to 5 each. Any that are missing count as taken off." : "Rings go down in turn, so one side can't be more than one ahead.";
    if (wrong === "row") return "Five in a row come off, so take those markers and a ring away first.";
    if (wrong === "full") return "That's all the markers, so the game would be over.";
    return "Pick a piece, then tap the points it's on. Tap Done when the board matches yours.";
  }
  if (drawn) return "Undo a move, edit the board or start a new game.";
  if (over) return state.o.includes(Y.GOAL) ? "Three rings off." : `The markers have run out. White took off ${plural(state.o[0], "ring")} and Black ${plural(state.o[1], "ring")}.`;
  if (aiTurn) return `MinnieMax is choosing ${me}'s move…`;
  if (picked >= 0) return "Tap where to move it, or another ring.";
  if (stuck) return `${me} has no ring that can move, so tap Pass.`;
  if (!scores) return "Thinking…";
  const { move, depth } = scores[0];
  let what = "move the outlined ring to the faint one";
  if (move.at !== undefined) what = "put a ring at the faint one";
  else if (move.row !== undefined) what = "take off the outlined row and ring";
  else {
    const flips = Y.between(move.from, move.to).filter((i) => isMarker(state.b[i])).length;
    if (flips) what += `, flipping ${flips}`;
  }
  const how = state.ph === "row" ? (row < 0 ? " Tap the row you're taking off." : " Tap the ring you're taking off.") : "";
  // MinnieMax isn't shown every move, so a win further off than this one is only likely. A row is a move of its own.
  const { outcome, moves } = MinnieMax.readScore(scores[0], Y.WIN);
  if (outcome === "win") return moves <= 1 ? `Best move: ${what}. That wins!${how}` : `Best move: ${what}. ${me} should win from here.${how}`;
  if (outcome === "lose") return `Best try: ${what}. ${them} should win from here.${how}`;
  return `Best move, looking ${plural(depth, "move")} ahead: ${what}.${how}`;
}

/* ---------- showing a move happen ---------- */

/** How many times normal speed to play: the switch in the header (speed.js, shared by all the apps). */
const rate = () => window.AnimationSpeed?.rate() ?? 1;
let seen = null; // the last step drawn, so only a new move is animated
let moving = []; // the animations running now

function run(el, frames, options) {
  const a = el.animate(frames, { fill: "backwards", ...options });
  a.playbackRate = rate();
  moving.push(a);
  return a;
}

/** Stop what's playing: the board is up to date already, so it's just drawn as it is. */
function stopMoving() {
  moving.forEach((a) => a.cancel());
  moving = [];
  boardEl.querySelectorAll(".ghost").forEach((el) => el.remove());
}

/** A piece that's just come off, fading out where it was. */
function leave(i, c, delay) {
  const el = document.createElement("span");
  el.className = "point ghost";
  el.setAttribute("aria-hidden", "true");
  el.style.left = cells[i].style.left;
  el.style.top = cells[i].style.top;
  el.innerHTML = `<span class="${isRing(c) ? "ring" : "marker"} ${colorOf(c)}"></span>`;
  boardEl.append(el);
  const a = run(el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: isRing(c) ? "scale(1.4)" : "scale(0.4)" }], { delay, duration: 260, easing: "ease-in", fill: "both" });
  a.onfinish = a.oncancel = () => el.remove();
}

/**
 * Show the last move: a ring slides along its line, and each marker it goes over turns over as it passes.
 * A row goes one marker at a time, and then the ring. The board underneath is already up to date.
 */
function animate(minnie, before) {
  const move = Y.lastMove(minnie.history), was = before.state.b;
  if (!move || move.pass) return; // the board was edited, or the turn handed over
  let time = 220;
  if (move.at !== undefined) run(cells[move.at].children[1], [{ transform: "scale(1.5)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: time, easing: "ease-in" });
  else if (move.row !== undefined) {
    Y.ROWS[move.row].forEach((i, k) => leave(i, was[i], k * 70));
    leave(move.ring, was[move.ring], 430);
    time = 690;
  } else {
    const from = cells[move.from], to = cells[move.to], over = Y.between(move.from, move.to), each = Math.max(70, 130 - over.length * 7);
    time = Math.max(240, each * (over.length + 1));
    run(to.children[1], [{ transform: `translate(${from.offsetLeft - to.offsetLeft}px, ${from.offsetTop - to.offsetTop}px)` }, { transform: "none" }], { duration: time, easing: "linear" });
    run(to, [{ zIndex: 3 }, { zIndex: 3 }], { duration: time });
    run(from.children[0], [{ transform: "scale(0)" }, { transform: "none" }], { duration: 160 });
    over.forEach((i, k) => {
      if (!isMarker(was[i])) return;
      // It shows its old side until the ring is over it.
      const el = document.createElement("span"), at = ((k + 1) / (over.length + 1)) * time;
      el.className = "point ghost";
      el.setAttribute("aria-hidden", "true");
      el.style.left = cells[i].style.left;
      el.style.top = cells[i].style.top;
      el.innerHTML = `<span class="marker ${colorOf(was[i])}"></span>`;
      boardEl.append(el);
      const a = run(el, [{ transform: "none", offset: 0 }, { transform: "scaleX(0)", offset: 1 }], { delay: at, duration: 120, fill: "both", easing: "ease-in" });
      a.onfinish = a.oncancel = () => el.remove();
      run(cells[i].children[0], [{ transform: "scaleX(0)" }, { transform: "none" }], { delay: at + 120, duration: 120, easing: "ease-out" });
    });
    time += 200;
  }
  minnie.minMoveTime = (time + 400) / rate(); // MinnieMax's next move waits for this one to play out
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  picked = row = -1;
  render(minnie);
  minnie.getSuggestions().then((moves) => {
    if (!moves) return; // nothing to show, or the board has changed since
    scores = moves;
    render(minnie);
  });
}

/** Something changed: draw it, think about it, and show how it happened if it's a new step. */
function changed(minnie) {
  const { history } = minnie, now = history[history.length - 1], before = history[history.length - 2];
  const isNew = !!before && before === seen && now !== seen;
  if (now !== seen) stopMoving();
  seen = now;
  think(minnie);
  if (isNew && !matchMedia("(prefers-reduced-motion: reduce)").matches) animate(minnie, before);
}

/* ---------- moves and tools ---------- */

function play(minnie, move) {
  if (minnie.editing || minnie.isAiTurn() || minnie.isDrawByRepetition()) return false;
  const { state, player } = current(minnie);
  if (!Y.isLegal(state, player, move)) return false;
  const next = Y.getNextState(state, player, move);
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
  return true;
}

function tap(minnie, i) {
  if (minnie.editing) {
    const { b } = minnie.editing.state;
    minnie.editing.state.b = b.slice(0, i) + (b[i] === brush ? "." : brush) + b.slice(i + 1);
    return render(minnie);
  }
  const { state, player } = current(minnie);
  if (state.ph === "put") return play(minnie, { at: i });
  if (state.ph === "row") {
    if (state.b[i] === Y.ringOf(player)) return row >= 0 && play(minnie, { row, ring: i });
    // The five this marker is in the middle of, or the next ones it's in when it's tapped again.
    const with1 = Y.rowsOf(state.b, player).filter((k) => Y.ROWS[k].includes(i)).sort((x, y) => Math.abs(Y.ROWS[x].indexOf(i) - 2) - Math.abs(Y.ROWS[y].indexOf(i) - 2));
    if (with1.length) row = with1[(with1.indexOf(row) + 1) % with1.length];
    return render(minnie);
  }
  if (picked >= 0 && play(minnie, { from: picked, to: i })) return;
  picked = picked !== i && state.b[i] === Y.ringOf(player) && Y.goesTo(state.b, i).length ? i : -1;
  render(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { state, player } = shown(minnie);
  if (!Y.problemWith(state.b)) minnie.stopEditing(state, player);
  else if (asItWas(minnie)) minnie.cancelEditing();
}

build();

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  forceHighlight: "This trainer is for finding good moves. It isn't a replacement for YINSH, so the best move always shows. To play without it, get the real game.",
  initialState: Y.initialState(),
  getMoves: ({ state, player }) => Y.getMoves(state, player),
  getNextState: ({ state, player, move }) => Y.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => Y.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => Y.isOver(state),
  getStateKey: ({ state, player }) => Y.keyOf(state) + player,
  isValidState: ({ state }) => Y.isValid(state),
  onChange: ({ minnie }) => changed(minnie),
  onReady: ({ minnie }) => {
    seen = minnie.getState();
    boardEl.addEventListener("click", (e) => {
      const el = e.target.closest("button.point");
      if (el) tap(minnie, +el.dataset.i);
    });
    paletteEl.addEventListener("click", (e) => {
      const el = e.target.closest("button");
      if (el) { brush = el.dataset.piece; render(minnie); }
    });
    undoEl.addEventListener("click", () => minnie.undo());
    passEl.addEventListener("click", () => play(minnie, { pass: true }));
    turnEl.addEventListener("click", () => {
      if (minnie.editing) return minnie.switchTurn();
      const { state, player } = current(minnie);
      minnie.switchTurn({ ...state, m: player }); // as if this side had just moved
    });
    editEl.addEventListener("click", () => {
      stopMoving();
      if (minnie.editing) return stopEditing(minnie);
      picked = row = -1;
      minnie.startEditing();
    });
    clearEl.addEventListener("click", () => {
      if (!minnie.editing) return;
      minnie.editing.state.b = ".".repeat(Y.SIZE);
      render(minnie);
    });
    window.YinshApp = {
      minnie, play,
      get scores() { return scores; },
      get editing() { return !!minnie.editing; },
    };
  },
});
