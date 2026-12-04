/**
 * @file Vite config. Reads the repo-root .env, serves on every network
 * interface so phones on the same Wi-Fi can connect, and proxies /api and
 * /socket.io to the server so the browser only ever talks to one origin.
 *
 * @version 1.0
 */

import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, searchForWorkspaceRoot } from "vite";

const ROOT_DIR = fileURLToPath(new URL("..", import.meta.url));
const SHARED_DIR = fileURLToPath(new URL("../shared", import.meta.url));

/** Fallbacks matching .env.example, used when .env is missing. */
const DEFAULT_SERVER_PORT = "3000";
const DEFAULT_CLIENT_PORT = "5173";
/** Load every var from .env, not only VITE_ ones, for this config file. */
const ALL_ENV_PREFIXES = "";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ROOT_DIR, ALL_ENV_PREFIXES);
  const serverTarget = `http://localhost:${env.PORT || DEFAULT_SERVER_PORT}`;
  const clientPort = Number(env.CLIENT_PORT || DEFAULT_CLIENT_PORT);
  const proxy = {
    "/api": serverTarget,
    "/socket.io": { target: serverTarget, ws: true },
  };

  return {
    plugins: [react()],
    envDir: ROOT_DIR,
    server: {
      host: true,
      port: clientPort,
      strictPort: true,
      proxy,
      fs: { allow: [searchForWorkspaceRoot(process.cwd()), SHARED_DIR] },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
    },
    preview: {
      host: true,
      port: clientPort,
      strictPort: true,
      proxy,
    },
  };
});
