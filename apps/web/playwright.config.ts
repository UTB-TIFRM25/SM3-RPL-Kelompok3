import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const apiPort = 18080;
const webPort = 15173;
const projectRoot = resolve(fileURLToPath(new URL(".", import.meta.url)));
const databasePath = resolve(projectRoot, ".playwright-role-dashboards.sqlite3");
const resultsPath = resolve(tmpdir(), "kostara-role-dashboards-playwright-results");

export default defineConfig({
  testDir: "./e2e",
  globalTeardown: "./e2e/global-teardown.ts",
  outputDir: resultsPath,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    headless: true,
  },
  webServer: [
    {
      command:
        `rm -f "${databasePath}" "${databasePath}-journal" "${databasePath}-shm" "${databasePath}-wal" && uv run alembic upgrade head && KOSTARA_E2E_TEST=1 uv run uvicorn --app-dir tests playwright_app:app --host 127.0.0.1 --port ${apiPort}`,
      cwd: "../api",
      env: {
        DATABASE_URL: `sqlite+pysqlite:////${databasePath.replace(/^\/+/, "")}`,
        KOSTARA_ENV: "development",
        KOSTARA_TRUST_PROXY: "false",
        KOSTARA_E2E_TEST: "1",
        PYTHONPATH: ".",
      },
      url: `http://127.0.0.1:${apiPort}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${webPort}`,
      env: { KOSTARA_API_URL: `http://127.0.0.1:${apiPort}` },
      url: `http://127.0.0.1:${webPort}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
