# SOS Grid Game

Two players share one device or meet in a private online room. Choose 5×5, 7×7, 10×10 or 15×15. Choose S or O each turn and place it in any empty cell. Every new horizontal, vertical or diagonal SOS scores one point. Overlaps count. Scoring keeps the turn. When the grid fills, the higher score wins or equal scores draw.

## Play

Choose Play Locally for pass-and-play with undo and restart. For remote play choose Play Online → Create Room, enter a name and size, then copy the code or invitation link. Your friend opens the link or chooses Join Room and types the code. No account required. Refresh in the same tab to reconnect. Both players must agree to a reset or rematch. Leaving closes the room. Use the header to change theme, mute clicks or read the rules.

## Architecture and files

- index.html, main.jsx and style.css — Vite, React hooks, responsive CSS, SVG scoring lines, Lucide icons, locally bundled fonts and canvas-confetti.
- game.js — pure shared rules. Each move checks only triples containing the new square, preventing duplicate awards.
- network.js — Socket.IO acknowledgments and tab-scoped session storage.
- server.js — one Node 24 process serves the compiled client through Express and handles Socket.IO on the same port. Only the server accepts online moves. Per-seat socket binding, hashed random reconnect secrets and monotonic board revisions prevent impersonation and stale updates. Synchronous SQLite snapshots persist across process restarts on the same disk. Inactive rooms expire after 24 hours. Cleanup runs every minute.
- game.test.js and browser.py — Node unit/integration tests and a Playwright smoke test.
- render.yaml — single-service deployment blueprint.

## Run locally

Install Node 24. From this directory run:

    npm ci
    npm run build
    npm start

Open http://localhost:3000 in two independent browser profiles. Rebuild after UI edits. Optional environment variables are PORT (3000) and DB_PATH (rooms.sqlite). Set them in your shell or copy .env.example to .env and run node --env-file=.env server.js. Keep the database outside dist. No external keys required.

## Verification

Run npm test for rules and real WebSocket clients against isolated in-memory databases. For browser checks start the built server, install Python Playwright with pip install playwright and python -m playwright install chromium, then run python browser.py. GAME_URL overrides the base URL and CHROMIUM selects a custom executable. The test creates and closes a private room.

## Render

Live URL pending GitHub authentication and deployment. Connect main to Render using the included Blueprint, or select a free Node web service with npm ci && npm run build, npm start and /health. Enable auto-deploy on commit. Use one instance. The client uses the same origin for WebSocket upgrades and polling. Verify /health and run the browser test against the assigned HTTPS origin. Free hosting may sleep and lose local SQLite data when the instance is replaced. Durable production rooms require persistent storage.
