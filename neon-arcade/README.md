# NEON//ARCADE

A LAN multiplayer arcade with 18 games, rooms, spectators, chat and AI opponents.
One small Node.js server, one HTML page, zero dependencies, works fully offline.

## Run it (no install, works offline)

The folder carries its own portable Node.js in `runtime/`, so target PCs need nothing installed.

**One-time prep (on any PC with internet):**
- Windows: double-click `get-runtime.bat`
- macOS / Linux: `./get-runtime.sh`

This downloads the official portable Node.js binaries from nodejs.org, checks their SHA-256 sums,
and drops them into `runtime/`. The Linux x64 runtime is already included.

**Then on any offline PC:** copy the whole folder over (USB, share, whatever) and run
- Windows: double-click `start.bat`
- macOS / Linux: `./start.sh`

Press Enter at the port prompt for the default **7500**. The console prints the addresses to share,
for example `http://10.10.10.10:7500`. Anyone on the same network opens that address in a browser
(players only need a browser, not Node).

The launchers use the bundled runtime first and fall back to a system-wide Node.js if one exists.
You can still run it directly: `node server.js`, `node server.js 8080`, or `PORT=8080 node server.js`.

If other machines cannot connect, allow the port through the host's firewall
(Windows usually asks the first time; accept for Private networks).
Bundled runtime is Node 22, which needs Windows 10/11 or Linux with glibc 2.28+.

## Playing

- Pick a callsign, then create a room or join one from the list. You can also watch games in progress.
- The room creator is the host. The host chooses the game, adds AI players (Easy, Medium, Hard),
  changes AI levels, removes players, starts, rematches, or goes back to setup.
- If a player leaves mid-game, a Medium AI takes their seat so the game continues.
- Each browser tab is a separate player, which is handy for testing on one machine.

## Games

| Game | Players | Type |
|---|---|---|
| Chess | 2 | Strategy |
| Texas Hold'em | 2–6 | Cards |
| UNO (stacking draws, UNO calls, catching) | 2–4 | Cards |
| Solitaire Race (same shuffle for all) | 1–4 | Cards |
| Scrabble | 1–4 | Word |
| Tetris Battle (garbage lines, last one standing) | 1–4 | Action |
| Light Cycles (Tron-style) | 1–4 | Action |
| Connect 4 | 2 | Strategy |
| Reversi | 2 | Strategy |
| Ultimate Tic-Tac-Toe | 2 | Brain |
| Dots & Boxes | 2–4 | Brain |
| Net Strike (Battleship) | 2 | Strategy |
| Minesweeper Race (same minefield for all) | 1–4 | Brain |
| Memory Matrix | 1–4 | Brain |
| Math Blitz | 1–4 | Brain |
| Logo Clues (guess the brand from logo descriptions) | 1–4 | Brain |
| Quick Draw (reaction duel) | 1–4 | Party |
| Codebreaker (Mastermind race) | 1–4 | Brain |

Player counts include AI seats: the host can fill any seat with an Easy, Medium or Hard AI.

## Files

- `server.js` – HTTP server, rooms, live updates (Server-Sent Events), AI scheduling
- `public/index.html` – the whole client (UI, styles, all game screens)
- `games/` – game rules and AI, one module per game
- `GET /health` returns room and client counts

## Scrabble dictionary

Scrabble checks words against `games/words.txt` (about 111,000 English words, built from the
SCOWL/hunspell en_US list; see `games/WORDLIST-LICENSE.txt`). To allow extra words, create
`games/custom-words.txt` with one word per line and restart the server.
On desktop you can tap a square and type your word; Enter plays it, Backspace takes a letter back.
