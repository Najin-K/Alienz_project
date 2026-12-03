# Alienz

A mobile-first, browser-based social deduction game. Players join a room
from their phones and play together in the same physical space.

**Status:** gameplay is complete (Milestone 5 of 5). The rulebook (in the
separate context folder) is the source of truth for every rule.

Every v1 role is playable: the Head Alien, the alien roles the Head hands
out (Regular Alien, Jammer, Hypnotist, Incubator, Hive Mind), and the human
roles (Civilian, Tinfoil Hatter, Conspiracy Theorist, Doctor, Twins,
Hunter, Radio Operator). The host picks roles in the lobby (or taps
"Use recommended roles"), then starts at 5 to 20 players.

- Rounds run Night → Dawn → Day → Vote on the rulebook timers.
- Night actions resolve in the rulebook's order: Jammer, Tinfoil Hatter,
  Hunter, Head abduction, Incubator, Hypnotist, Conspiracy Theorist,
  Doctor, eggs hatching, then Dawn (private notices, Hive Mind message,
  Radio Operator static). An action chosen at night still happens even if
  its player was abducted earlier that night.
- Anyone without a night action gets the fake "pick a player" button.
- Voting: more than half of all players on one name catches the Head or
  clears an innocent player. After each vote, aliens win with a majority
  or when the round limit ends with the Head free. The Hunter's trap ends
  the game the moment it fires.
- Game Over shows who won and why; the Head is named only when caught by
  a vote or the trap.
- Disconnects never pause the game. A player whose phone drops still
  counts as a player and gets their seat back when they return; a night
  action they chose still happens, and the vote's 5-second lock-in starts
  once every connected player has voted (a missing ballot counts for no
  one).
- The host's **Players** page (any time during a game) lists everyone as
  Online or Reconnecting and can kick any other player after a second
  tap. Other players can **Leave game**, which works the same way.
  Everyone is told who was kicked or left. The game rebalances at once:
  their pending actions and ballots are cleared, the vote threshold and
  alien majority count only the players left, and the win check runs
  right away. Kicking the Head ends the game: nobody wins, and every
  remaining role is shown.
- Kicked players wait in the room's lobby. **Play again** (host, after
  Game Over) brings everyone back to the lobby with the same room code,
  kicked players included, and starts fresh.
- **Sound:** background music loops, and a chime plays whenever the phase
  changes (each Night, Dawn, Day, Vote, and Game Over). The Sound button
  in every screen's header opens a panel with an on/off button and a
  volume slider each for the music and the sound effects; each phone
  remembers its settings. See [Sound](#sound).
- **Spectators:** anyone can watch instead of play. Tap **Watch as
  spectator** on the Home screen (this also works while a game is
  running), or switch in the lobby. The host can watch too: they aren't
  dealt in but keep every host control on the spectator screen (Start,
  the **Players** page and kicks, Close vote, Play again, and the dev
  skip). Spectators are never dealt in and don't count toward the 5 to
  20 players; a room holds up to 10 (`MAX_SPECTATORS` in
  `shared/lobby.js`). Their screen shows everything: every player's role
  and team, night choices as they're made, what each action did in
  resolution order (the night log), every player's private Dawn news,
  and every ballot, round by round. Players who were kicked or left
  don't become spectators; they wait in the lobby as before.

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
├── shared/             # event names, phases, error codes, role text and
│                       #   night order for the Roles sheet (both sides)
├── server/
│   ├── src/
│   │   ├── index.js    # Express + Socket.IO entry point
│   │   ├── config.js   # reads env vars
│   │   ├── game/       # pure game rules: constants, roles, setup,
│   │   │               #   engine, getPlayerView, getSpectatorView and
│   │   │               #   the night log (no I/O, no timers)
│   │   ├── runner/     # gameRunner: timers, saving, per-player views
│   │   ├── lobby/      # create, join, leave, resume, room cleanup
│   │   ├── store/      # room storage contract + in-memory version
│   │   ├── sockets/    # thin socket event handlers
│   │   └── dev/        # dev-only test tools (NODE_ENV=development)
│   └── test/           # unit tests (npm test)
└── client/
    ├── nginx.conf.template   # Docker: serves the build, proxies the API
    └── src/
        ├── assets/audio/ # background music and the phase-change chime
        ├── hooks/      # useSocket (connection), useLobby, useGame,
        │               #   useSound (music, chime, sound settings)
        ├── screens/    # Home, Lobby, Night, Dawn, Day, Vote, GameOver,
        │               #   Players (the host's kick page), Spectator
        ├── components/ # RoleCard, RolePicker, RolesModal, Countdown…
        └── styles/     # design tokens + global styles
```

## Architecture diagrams

`docs/architecture.md` holds the system, round, phase, and module diagrams
in Mermaid. VS Code previews them with the recommended
`bierner.markdown-mermaid` extension (Ctrl+Shift+V). Each diagram is also in
`docs/diagrams/` as a `.mmd` file with SVG and PNG exports; edit both copies
together. To export one diagram again (Node 22.13+, nothing is added to
`package.json`; replace `system` with `round-sequence`, `phases`, or
`modules`):

```bash
npx -y -p @mermaid-js/mermaid-cli@12.0.0 mmdc -i docs/diagrams/system.mmd -o docs/diagrams/system.svg
npx -y -p @mermaid-js/mermaid-cli@12.0.0 mmdc -i docs/diagrams/system.mmd -o docs/diagrams/system.png -b white -s 2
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
  Bots act on their own: at Night they pick the first choice(s) listed
  (a bot Head abducts the first human as a Regular Alien; a bot Hunter
  never sets the trap); at Vote they abstain until the host votes, then
  copy the host's vote, so you can steer a result. A host who watches
  can't vote, so the bots abstain; close the vote or skip instead.
- **Show all roles** (in game): lists everyone's role.
- **Skip to Dawn / Skip to Day / Skip to Vote / Close the vote** (host
  only, one button that names the current phase's skip): tap it, then
  tap again to confirm, and the phase ends at once, as if its timer ran
  out. A skipped Night still resolves every action already chosen (a
  night action not yet chosen does nothing); the Vote closes with
  missing ballots as Abstain. Not a rulebook rule.
- **End game** (in game): returns everyone to the lobby.

Set `DEV_PHASE_SECONDS=5` in `.env` to make Night, Dawn, and Day last 5
seconds each instead of 45 / 15 / 180. Production (`NODE_ENV=production`,
as in Docker) never registers the dev tools, and production builds of the
client don't contain the panel.

In dev you can also preview screens that need no game data with
`?screen=home`, `?screen=lobby`, or `?screen=gameOver`.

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

## Sound

- Browsers only allow sound after a tap, so the music starts with your
  first tap (for example **Create room** or **Join room**). After a refresh,
  tap anywhere to bring the sound back.
- The chime plays only while Alienz is open on screen; it can't wake a
  locked phone. The music pauses when the app goes to the background or
  the phone locks, and picks up again when you come back.
- The music loops with a fade: it fades out over its last 4 seconds and
  back in over its first 2, so the restart doesn't jump. It also fades in
  over 1 second whenever it starts or picks up again.
- The **Sound** button (a speaker, crossed out when both sounds are off)
  is in every screen's header, including Home. Its panel has an on/off
  button and a volume slider for the music and for sound effects; letting
  go of the sound effects slider plays the chime so you can hear the
  level. Settings are saved in the browser's localStorage.
- Sound goes through the Web Audio API, so the sliders also work on
  iPhones (Safari ignores a page's volume setting on plain audio). An
  iPhone may stay silent while its ring/silent switch is set to silent;
  not yet tested on a real iPhone.
- Files: `client/src/assets/audio/bgm.mp3` (music) and `phase-change.mp3`
  (chime). Replace a file under the same name to change the sound. The
  number of chimes, the default volumes, and the music's fade lengths
  are constants at the top of `client/src/hooks/useSound.js`.
- Music: a 4-minute excerpt of "THEREMIN SPACE Vol. 1" by Cocktail Notes
  (YouTube). Check its licence before making the repo or a build public.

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
| `room:join`      | client -> server   | `{ roomCode, name, spectate? }` (`spectate: true` also works mid-game) |
| `room:spectate`  | client -> server   | `{ spectate }` (lobby only; the host too) |
| `room:leave`     | client -> server   | `{}`                               |
| `session:resume` | client -> server   | `{ sessionToken }`                 |
| `roles:set`      | host -> server     | `{ roles: { [roleId]: copies } }`  |
| `game:start`     | host -> server     | `{}`                               |
| `night:action`   | client -> server   | `{ kind, targetIds }` (`[]` = skip); Head adds `roleIds`, Hive Mind sends `text`, Hunter sends `set` |
| `vote:cast`      | client -> server   | `{ targetId }` or `{ abstain: true }` |
| `vote:close`     | host -> server     | `{}`                               |
| `game:playAgain` | host -> server     | `{}` (after Game Over)             |
| `game:kick`      | host -> server     | `{ playerId }` (during a game, not yourself) |
| `game:leave`     | client -> server   | `{}` (during a game; not the host) |
| `lobby:update`   | server -> room     | public lobby (`members`, roles, start check) |
| `game:view`      | server -> 1 player | that player's view, a spectator's view, or `null` |
| `dev:*`          | dev only           | `addBots`, `revealAll`, `endGame`, `skipPhase` (host, any phase but Game Over) |

Session tokens are only ever sent to the player they belong to. Lobby
updates carry `members`, everyone in the room (players and spectators),
with each one's id, name, host flag, spectator flag, and connection
status. On the server, the room keeps the same list as `room.members`;
`game.players` holds only the players dealt into the game.
During a game, each player gets their own `game:view`, built by
`getPlayerView` in `server/src/game/view.js`; raw game state is never
sent, and no player receives another player's role, night action, or
ballot. Spectators (room members who aren't in the game) get
`getSpectatorView` from `server/src/game/spectatorView.js` instead, which
shows everything; the runner sends it only to their sockets.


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
- If the host leaves the room (from the lobby, after Game Over, or while
  watching a game), the player who joined earliest becomes host; a
  spectator takes over only when no players are left, and keeps
  watching. A host who plays can't leave a game in progress and is never
  replaced during one; while the host is offline, nobody can kick or
  press Play again.
- Names must be unique within a room (ignoring case).
- Nobody can join a room while its game is running. A player in the game
  uses **Leave game** first; players waiting in the lobby (kicked or left)
  can leave the room at any time. Closing the tab doesn't leave: reopening
  it returns you to your seat.
- After Game Over, players can leave and new players can join; the host's
  **Play again** returns everyone to the lobby in the same room, keeping
  the players and the role setup. All per-game state (roles, eggs, traps,
  votes, rounds, notices) is cleared, and Start checks for 5 to 20
  players again.
