# Tic-Tac-Toe

[Play the game](https://soumyamishra-7.github.io/Tic-Tac-Toe/)

A responsive, dependency-free classic game with a full-search AI, local multiplayer, and optional live peer-to-peer rooms. Built with HTML, CSS and JavaScript by Soumya Mishra.

## Features

- **AI opponent**: Easy (random legal moves), Medium (wins, blocks, and mixed optimal moves), Hard (full-depth minimax with alpha-beta pruning). Hard never loses with legal play, but a skilled player can draw.
- **Turn safety**: the board is locked during AI and remote turns. The move engine validates turns, occupancy, bounds, and terminal conditions. Pending AI timers are cancelled on reset, undo, and mode changes.
- **Local multiplayer**: two customizable player names on the same device.
- **Online multiplayer**: create a room, copy its invite, and have a friend join. Host validates guest moves against the current round and ply, and synchronizes the game and scores. No account required.
- **Share board**: copy a compact replay link to any current or finished game. Recipients can inspect the legal move history and start the same challenge. Player names are not included.
- **Quality of life**: X/O selection, undo, hints, keyboard shortcuts (1–9), winning-cell highlights, round scores, move history and persistent AI win/draw/loss totals.

## Run

Open `index.html`, or serve the folder locally:

```bash
python -m http.server 8000
```

Use localhost or HTTPS for clipboard and online features. No build step is required for GitHub Pages. AI and local multiplayer work without a backend.

### Online rooms

Select **Online multiplayer** and click **Create online room**. Copy the invite and keep your tab open. The other player can open the link or enter its 8-character code and click Join. The host plays X and the guest plays O; the host starts new rounds (the guest can request one).

Online play loads PeerJS 1.5.5 from jsDelivr on demand and uses its public signaling service to establish a WebRTC data channel. Rooms exist while the host stays connected; there is no account, central database, or durable room storage. Online connections may fail on restrictive networks or if the public service is unavailable. Recreate the room if the connection drops. AI, local mode and shareable replay links remain available. Invite links function as room access codes—share them only with intended players.

## Architecture

- `engine.js`: immutable legal move/replay functions, terminal state recognition, strategy engine, full-depth minimax.
- `script.js`: UI, cancellation-safe AI scheduling, mode setup, round management, local storage, replay URLs and online transport.
- `index.html`, `classic-arena-v3.css`: original navy, pink and green interface with responsive advanced controls.
- `tests/engine.test.cjs`: validates game rules and exhaustively tests Hard AI against every possible human response, as X and O.
- `tests/browser.test.cjs`: optional Playwright integration suite, including turn-lock, reset, history, replay and host/guest synchronization with a mocked signaling transport.

## Tests

```bash
node --test tests/engine.test.cjs
```

Optional browser integration tests (requires a browser installation):

```bash
npm install --no-save playwright
npx playwright install chromium
node --test tests/browser.test.cjs
```

The browser test mocks the public signaling transport and does not verify real internet connectivity.
