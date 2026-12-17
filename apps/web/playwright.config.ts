import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

const apiPort = 18080;
const webPort = 15173;
const databasePath = join(tmpdir(), "kostara-spec020-e2e.sqlite3");

export default defineConfig({
  testDir: "./e2e",
  globalTeardown: "./e2e/global-teardown.ts",
  outputDir: join(tmpdir(), "kostara-spec020-playwright-results"),
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    headless: true,
  },
  webServer: [
    {
      command:
        `uv run alembic upgrade head && uv run uvicorn app.main:app --host 127.0.0.1 --port ${apiPort}`,
      cwd: "../api",
      env: {
        DATABASE_URL: `sqlite+pysqlite:////${databasePath.replace(/^\/+/, "")}`,
        KOSTARA_ENV: "development",
        KOSTARA_TRUST_PROXY: "false",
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
