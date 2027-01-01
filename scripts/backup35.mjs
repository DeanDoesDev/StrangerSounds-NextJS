// Run from the project root, e.g. node scripts/backup35.mjs /private/backups
import { DatabaseSync, backup } from "node:sqlite";
import { mkdir, chmod, rename, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
const dir = resolve(process.argv[2] || "data/backups");
if (
  dir === resolve("public") ||
  dir.startsWith(resolve("public") + "/") ||
  dir.startsWith(resolve("public") + "\\")
)
  throw Error("Choose a private directory.");
await mkdir(dir, { recursive: true, mode: 0o700 });
const file = join(
  dir,
  "studio-" +
    new Date().toISOString().replaceAll(":", "-") +
    "-" +
    randomUUID() +
    ".sqlite",
);
const tmp = file + ".partial";
const db = new DatabaseSync(
  process.env.SS_TEST_DB === "1"
    ? "data/temporary-test.sqlite"
    : "data/studio.sqlite",
  { readOnly: true },
);
try {
  await backup(db, tmp);
  await chmod(tmp, 0o600);
  const copy = new DatabaseSync(tmp, { readOnly: true });
  try {
    if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Backup failed integrity check");
    for (const table of ["user", "seats"])
      copy.prepare("SELECT 1 FROM " + table + " LIMIT 1").get();
  } finally {
    copy.close();
  }
  await rename(tmp, file);
  console.log("Verified backup", file);
} finally {
  db.close();
  for (const suffix of ["", "-wal", "-shm"])
    await rm(tmp + suffix, { force: true });
}
