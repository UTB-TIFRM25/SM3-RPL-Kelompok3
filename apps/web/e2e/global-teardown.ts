import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default function globalTeardown() {
  const databasePath = join(tmpdir(), "kostara-spec020-e2e.sqlite3");
  const resultsPath = join(tmpdir(), "kostara-spec020-playwright-results");
  for (const suffix of ["", "-journal", "-shm", "-wal"]) {
    rmSync(`${databasePath}${suffix}`, { force: true });
  }
  rmSync(resultsPath, { recursive: true, force: true });
}
