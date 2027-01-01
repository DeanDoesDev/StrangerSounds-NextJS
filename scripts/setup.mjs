import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { getMigrations } from "better-auth/db/migration";
if (!existsSync(".env.local") && !process.env.BETTER_AUTH_SECRET) {
  writeFileSync(
    ".env.local",
    readFileSync(".env.example", "utf8").replace(
      "BETTER_AUTH_SECRET=",
      "BETTER_AUTH_SECRET=" + randomBytes(48).toString("base64url"),
    ),
    { mode: 0o600, flag: "wx" },
  );
}
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (
  !process.env.BETTER_AUTH_SECRET ||
  process.env.BETTER_AUTH_SECRET.length < 32
)
  throw Error("Set a random BETTER_AUTH_SECRET of at least 32 characters");
mkdirSync("data", { recursive: true });
const database = new DatabaseSync(
  process.env.SS_TEST_DB === "1"
    ? process.env.SS_DEMO_DB === "1"
      ? "data/demo36.sqlite"
      : "data/temporary-test.sqlite"
    : "data/studio.sqlite",
);
const migration = await getMigrations({
  database,
  emailAndPassword: { enabled: true },
  rateLimit: { enabled: true, storage: "database" },
});
await migration.runMigrations();
if (
  !database
    .prepare(
      "select name from sqlite_master where type='table' and name='seats'",
    )
    .get()
)
  database.exec(readFileSync("db/0000_lame_spectrum.sql", "utf8"));
database.exec(readFileSync("db/community.sql", "utf8"));
database.close();
console.log("Accounts and studio ready.");
