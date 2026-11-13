/**
 * @file Server entry point: starts Express and Socket.IO on HOST:PORT.
 *
 * @version 1.0
 */

import http from "node:http";
import cors from "cors";
import express from "express";
import { Server } from "socket.io";
import { config } from "./config.js";
import { createDevTools } from "./dev/devTools.js";
import { DEFAULT_PHASE_SECONDS } from "./game/phases.js";
import { createLobbyService } from "./lobby/lobbyService.js";
import { createRoomLifecycle } from "./lobby/roomLifecycle.js";
import { createGameRunner } from "./runner/gameRunner.js";
import { registerSocketHandlers } from "./sockets/index.js";
import { broadcastLobby } from "./sockets/withAck.js";
import { createRoomStore } from "./store/index.js";

const HEALTH_PATH = "/api/health";
/** Force-exit if a clean shutdown takes longer than this. */
const SHUTDOWN_TIMEOUT_MS = 5000;

const corsOptions = { origin: [...config.clientOrigins] };

const app = express();
app.disable("x-powered-by");
app.use(cors(corsOptions));

app.get(HEALTH_PATH, (_request, response) => {
  response.json({ status: "ok" });
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: corsOptions });

/** Room lifecycle messages go to the console in dev only. */
const logRooms = config.isProduction
  ? () => {}
  : (message) => console.log(`[rooms] ${message}`);

const store = createRoomStore();
const lifecycle = createRoomLifecycle(store, {
  graceMs: config.roomCleanupGraceMs,
  log: logRooms,
});

// Dev-only helpers exist only when NODE_ENV=development.
const devTools = config.devTools ? createDevTools({ store }) : null;

/** Rulebook phase lengths, or the dev-only override when one is set. */
const phaseSeconds = config.devPhaseSeconds
  ? Object.fromEntries(
      Object.keys(DEFAULT_PHASE_SECONDS).map((phase) => [
        phase,
        config.devPhaseSeconds,
      ]),
    )
  : DEFAULT_PHASE_SECONDS;

const lobbyService = createLobbyService(store, lifecycle);

const gameRunner = createGameRunner({
  io,
  store,
  phaseSeconds,
  autoPlay: devTools ? devTools.autoPlay : null,
  // Players waiting in the lobby (kicked, or who left) see the game end.
  onGameEnded: (room) => broadcastLobby(io, lobbyService, room),
});

registerSocketHandlers(io, {
  lobbyService,
  gameRunner,
  devTools,
});

if (devTools) {
  console.log(
    "[dev] dev tools on (bots, role reveal, end game)" +
      (config.devPhaseSeconds
        ? `; phases last ${config.devPhaseSeconds}s`
        : ""),
  );
}

httpServer.listen(config.port, config.host, () => {
  console.log(
    `[server] listening on http://${config.host}:${config.port} ` +
      `(${config.nodeEnv})`,
  );
});

/**
 * Closes sockets and the HTTP server, then exits.
 *
 * @param {string} signal Signal that triggered the shutdown.
 */
function shutdown(signal) {
  console.log(`[server] ${signal} received, shutting down`);
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  io.close(() => process.exit(0));
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
