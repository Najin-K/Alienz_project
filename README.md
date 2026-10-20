# Alienz

A mobile-first, browser-based social deduction game. Players join a room
from their phones and play together in the same physical space.

**Status:** Demo 1, the core game from lobby to win screen with the three
basic roles. The team's rulebook is the source of truth for every rule.

- **Roles:** one random player starts as the Head Alien; everyone else is
  a Civilian. Each human the Head abducts becomes a Regular Alien. Only
  the Head knows who the aliens are; Regular Aliens don't know the Head or
  each other.
- **Lobby:** create a room or join one with its 4-letter code. The host
  starts the game once 5 to 20 players are in.
- **Rounds** run Night → Dawn → Day → Vote on the rulebook timers (45 s,
  15 s, and 180 s; the vote has no timer).
- **Night:** on abduction nights the Head may abduct or skip (every other
  night at 5 to 6 players, starting with Night 1; one player per night at
  7 to 15; two at 16 to 20). Everyone else gets a "pick a player" button
  that looks the same and does nothing, so screens give nothing away.
- **Dawn:** each player reads their own news in private; an abducted
  player learns they are now a Regular Alien.
- **Vote:** everyone picks a name or Abstain. A name needs more than half
  of all players. On the Head, humans win; on anyone else, the app says
  they are not the Head Alien and they keep playing (nobody is
  eliminated). The vote closes 5 seconds after every connected player has
  voted, or when the host closes it.
- **Winning:** humans win when a vote catches the Head. After each vote,
  aliens win if they are the majority of all players, or if the round
  limit is reached with the Head still free.
- **Game Over** shows who won and why; the Head is named only when caught.
  The host's **Play again** brings everyone back to the lobby with the
  same room code.
- Your role is on every game screen behind a tap-to-reveal card, so
  people nearby can't glance at it.
- Disconnects never pause the game. A player whose phone drops still
  counts as a player and gets their seat back when they return.

## Stack

| Part      | Tech                                            |
|-----------|-------------------------------------------------|
| Server    | Node.js 22+, Express 5, Socket.IO 4             |
| Client    | React 19, Vite 8, plain CSS                     |
| State     | In memory on the server, behind a store module  |
| Hosting   | Docker Compose (server + nginx-served client)   |

## Project layout

```
.
├── .env.example        # every setting, with defaults
├── docker-compose.yml
├── shared/             # event names, phases, error codes, role text
│                       #   (used by both sides)
├── server/
│   ├── src/
│   │   ├── index.js    # Express + Socket.IO entry point
│   │   ├── config.js   # reads env vars
│   │   ├── game/       # pure game rules: constants, roles, setup,
│   │   │               #   engine, getPlayerView (no I/O, no timers)
│   │   ├── runner/     # gameRunner: timers, saving, per-player views
│   │   ├── lobby/      # create, join, leave, resume, room cleanup
│   │   ├── store/      # room storage contract + in-memory version
│   │   ├── sockets/    # thin socket event handlers
│   │   └── dev/        # dev-only test tools (NODE_ENV=development)
│   └── test/           # unit tests (npm test)
└── client/
    ├── nginx.conf.template   # Docker: serves the build, proxies the API
    └── src/
        ├── hooks/      # useSocket (connection), useLobby, useGame
        ├── screens/    # Home, Lobby, Night, Dawn, Day, Vote, GameOver
        ├── components/ # RoleCard, PlayerPicker, Countdown…
        └── styles/     # design tokens + global styles
```

## Requirements

- Node.js 22.12 or newer (`node -v`)
- Docker Desktop, only for the Docker setup

## Local development

1. Create your settings file (once):

   ```bash
   cp .env.example .env
   ```

2. Start the server (terminal 1):

   ```bash
   cd server
   npm install
   npm run dev
   ```

   `npm run dev` uses Node's built-in `--watch` to restart on changes and
   `--env-file-if-exists` to read `../.env`. There is no nodemon or dotenv.

3. Start the client (terminal 2):

   ```bash
   cd client
   npm install
   npm run dev
   ```

4. Open <http://localhost:5173>.

The Vite dev server forwards `/api` and `/socket.io` to the server, so the
browser only talks to one address. Check the server directly with
<http://localhost:3000/api/health>, which returns `{"status":"ok"}`.

Other client scripts: `npm run lint` (Oxlint), `npm run build`,
`npm run preview` (serves the build, with the same proxy).

Server tests: `cd server && npm test` (Node's built-in test runner, with
fake timers; no extra packages). Node 22 prints an `ExperimentalWarning`
about mock timers; that is expected.

### Testing a game alone (dev only)

A game needs 5 players. With `NODE_ENV=development` in `.env` (set
explicitly; it is in `.env.example`), the server turns on dev tools and
the client shows a dashed "Dev tools" panel:

- **Add bots up to the minimum** (lobby): fills the room to 5 players.
  Bots act on their own: at Night they pick the first player listed (a
  bot Head abducts the first human); at Vote they abstain until the host
  votes, then copy the host's vote, so you can steer a result.
- **Show all roles** (in game): lists everyone's role.
- **Skip discussion** (host only, during the Day): tap it, then tap
  again to confirm, and the Vote starts at once. Not a rulebook rule.
- **End game** (in game): returns everyone to the lobby.

Set `DEV_PHASE_SECONDS=5` in `.env` to make Night, Dawn, and Day last 5
seconds each instead of 45 / 15 / 180. Production (`NODE_ENV=production`,
as in Docker) never registers the dev tools, and production builds of the
client don't contain the panel.

In dev you can also preview the screens that need no game data with
`?screen=home` or `?screen=lobby`.

## Docker

```bash
cp .env.example .env      # once; optional, the defaults match it
docker compose up --build
```

- Client: <http://localhost:5173> (or your `CLIENT_PORT`)
- Health check: <http://localhost:3000/api/health> (or your `PORT`)

Stop with `Ctrl+C`, then `docker compose down`.

Docker runs a production build: nginx serves the client and forwards
`/api` and `/socket.io` to the server container. There is no hot reload
in Docker; use the local setup above while developing. Don't run Docker
and the Vite dev server at the same time on the same `CLIENT_PORT`.

## Playing on phones over Wi-Fi

Phones connect to the computer running Alienz over your local network.

1. Put the phones and the computer on the **same Wi-Fi network**. Guest
   networks often block devices from reaching each other, so avoid them.
2. Find the computer's LAN IP address:
   - Windows: `ipconfig`, then look for **IPv4 Address** under your Wi-Fi
     adapter (for example `192.168.1.42`).
   - macOS: `ipconfig getifaddr en0`
   - Linux: `hostname -I`
3. Start Alienz (local dev or Docker, as above).
4. On each phone, open `http://<LAN-IP>:<CLIENT_PORT>`, for example
   `http://192.168.1.42:5173`. In local dev, Vite also prints this under
   "Network".

If a phone can't connect:

- **Windows Firewall:** allow Node.js (local dev) or Docker Desktop
  (Docker) on private networks when Windows asks. If you dismissed the
  prompt, add an inbound rule for TCP port `CLIENT_PORT`.
- **Network profile:** on Windows, set the Wi-Fi network to **Private**,
  not Public (Settings > Network & internet > Wi-Fi > your network).
- Use `http://`, not `https://`.

Refreshing the page, or locking the phone and coming back, keeps the
player in the same room with the same name. The session token is stored
in the browser's localStorage.

Keep your screen on during a game.

## Configuration

All settings come from environment variables; see `.env.example`.

| Variable          | Default                 | Used for                                  |
|-------------------|-------------------------|-------------------------------------------|
| `NODE_ENV`        | `development`           | Server run mode (Docker forces production); explicit `development` turns on dev tools |
| `DEV_PHASE_SECONDS` | blank                 | Dev only: length of every timed phase     |
| `HOST`            | `0.0.0.0`               | Address the server binds to               |
| `PORT`            | `3000`                  | Server port                               |
| `CLIENT_PORT`     | `5173`                  | Vite dev port / Docker client port        |
| `CLIENT_ORIGIN`   | `http://localhost:5173` | CORS allow list, comma-separated          |
| `ROOM_CLEANUP_GRACE_SECONDS` | `600`        | Keep a room with nobody connected this long |
| `VITE_SERVER_URL` | blank (same origin)     | Server URL if hosted on another origin    |
| `SERVER_HOST`     | `server`                | Docker only: where nginx forwards to      |

## Socket events

Event names live in `shared/events.js`. Requests are answered through
Socket.IO acknowledgements, `{ ok: true, ... }` or `{ ok: false, error }`;
error codes are in `shared/lobby.js` and `shared/game.js`.

| Event            | Direction          | Payload                            |
|------------------|--------------------|------------------------------------|
| `room:create`    | client -> server   | `{ name }`                         |
| `room:join`      | client -> server   | `{ roomCode, name }`               |
| `room:leave`     | client -> server   | `{}`                               |
| `session:resume` | client -> server   | `{ sessionToken }`                 |
| `game:start`     | host -> server     | `{}`                               |
| `night:action`   | client -> server   | `{ kind, targetIds }` (`[]` = skip) |
| `vote:cast`      | client -> server   | `{ targetId }` or `{ abstain: true }` |
| `vote:close`     | host -> server     | `{}`                               |
| `game:playAgain` | host -> server     | `{}` (after Game Over)             |
| `lobby:update`   | server -> room     | public lobby (players, start check) |
| `game:view`      | server -> 1 player | that player's view, or `null`      |
| `dev:*`          | dev only           | `addBots`, `revealAll`, `endGame`, `skipDay` (host, Day) |

Session tokens are only ever sent to the player they belong to. Lobby
updates carry each player's id, name, host flag, and connection status.
During a game, each player gets their own `game:view`, built by
`getPlayerView` in `server/src/game/view.js`; raw game state is never
sent, and nobody receives another player's role, night action, or ballot.

## Notes

- Rooms live in server memory, so restarting the server closes every
  room. Players are sent back to the home screen with "That room has
  closed."
- Room cleanup (`server/src/lobby/roomLifecycle.js`):
  - When the last player leaves, the room is deleted at once.
  - When every player in a room is disconnected (phones locked, tabs
    closed), the room is kept for `ROOM_CLEANUP_GRACE_SECONDS` (default
    10 minutes). Anyone who reconnects or joins in that time cancels the
    cleanup; otherwise the room is deleted.
  - A locked phone can take up to ~45 seconds to count as disconnected
    (Socket.IO ping timeout), so the real wait is a little longer.
  - Deleted room codes can be reused. Old session tokens fail, and that
    player sees "That room has closed." on the home screen.
  - In dev, the server logs `[rooms]` lines for create, cleanup timer
    start/cancel, and delete. To watch it quickly, set
    `ROOM_CLEANUP_GRACE_SECONDS=10` in `.env`.
- If the host leaves the room (from the lobby or after Game Over), the
  player who joined earliest becomes host.
- Names must be unique within a room (ignoring case).
- Nobody can join or leave a room while its game is running. Closing the
  tab doesn't leave: reopening it returns you to your seat.
- After Game Over, players can leave and new players can join; the host's
  **Play again** returns everyone to the lobby in the same room. All
  per-game state (roles, votes, rounds, notices) is cleared, and Start
  checks for 5 to 20 players again.
