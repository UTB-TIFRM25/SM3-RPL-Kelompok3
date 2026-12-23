import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export default function globalTeardown() {
  const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const databasePath = resolve(projectRoot, ".playwright-role-dashboards.sqlite3");
  const resultsPath = resolve(tmpdir(), "kostara-role-dashboards-playwright-results");
  for (const suffix of ["", "-journal", "-shm", "-wal"]) {
    rmSync(`${databasePath}${suffix}`, { force: true });
  }
  rmSync(resultsPath, { recursive: true, force: true });
}
