# YINSH Trainer

1. Go here: https://bracketdash.github.io/yinsh/
2. See the best move: an outlined ring to move, and a faint one where it should go. At the start, it's a faint ring where the next one should go down.
3. To put a ring down, tap a point. To move one, tap the ring, then one of the dots. The marker it leaves behind and the ones it flips are done for you.
4. When a side has a row of five, tap the row (tap again to pick a different five, when there's a choice), then the ring to take off. The circles above the board count the rings each side has taken off.
5. The last move is in yellow. Rings slide, and markers turn over as a ring goes by; the arrow at the top right switches between normal and fast. (If your device is set to reduce motion, they just change.)
6. To match a game already in progress, tap Edit board, pick a piece and tap the points it's on, then Done. Rings missing from the board count as taken off. Undo moves at any time, and switch whose turn it is once the rings are down (on a phone, with the arrow beside whose turn it is).
7. Or play against MinnieMax: the control bar has a row for each player, P1 (white) and P2 (black). Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. The best move always shows on your turns (*Highlight best move*, under the rows, stays on): this is for finding good moves, not a replacement for the real game. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds.

MinnieMax tries every move, ranks the boards they make, and looks further into the best 16, usually about four moves ahead (taking off a row counts as one). Since it skips the rest, it says a side *should* win unless it can win with this very move.

Where it stops looking, it counts the rings each side has taken off, how close they are to rows of five, how many markers show their color, and how far their rings can go.

It plays the full game, to three rings, with 51 markers. The same position three times is a draw.

## Built with

[MinnieMax](https://bracketdash.github.io/minnie-max/) does the thinking and draws the control bar, and [Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `yinsh.js` (the rules and scoring) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/yinsh.test.js` plays random games and checks every move and row against a second, plainer version of the rules, along with flips, rows for either side, the end of the game, saves and boards set by hand, and checks MinnieMax's search against a plain one. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
