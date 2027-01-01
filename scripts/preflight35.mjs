import { existsSync, accessSync, constants } from "node:fs";
import { DatabaseSync } from "node:sqlite";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
function check(label, ok) {
  console.log(ok ? "OK" : "CHECK", label);
  if (!ok) process.exitCode = 1;
}
const env = process.env;
let secure = false;
try {
  const u = new URL(env.BETTER_AUTH_URL);
  secure =
    u.protocol === "https:" &&
    u.origin === env.BETTER_AUTH_URL.replace(/\/$/, "") &&
    !["localhost", "127.0.0.1"].includes(u.hostname);
} catch {}
check("Public HTTPS origin", secure);
check("Authentication secret configured", env.BETTER_AUTH_SECRET?.length >= 32);
check("Test mode disabled", env.SS_TEST_DB !== "1");
check(
  "Mail sender and API key configured",
  env.RESEND_API_KEY && env.MAIL_FROM?.includes("@"),
);
check(
  "Google credentials paired",
  !!env.GOOGLE_CLIENT_ID === !!env.GOOGLE_CLIENT_SECRET,
);
try {
  accessSync("data", constants.W_OK);
  const db = new DatabaseSync("data/studio.sqlite", { readOnly: true });
  try {
    check(
      "SQLite quick check",
      db.prepare("PRAGMA quick_check").get().quick_check === "ok",
    );
    check(
      "Admin configured",
      db.prepare("SELECT 1 FROM studio_admin LIMIT 1").get(),
    );
  } finally {
    db.close();
  }
} catch {
  check("Database setup, permissions and admin", false);
}
for (const f of [
  "credits.txt",
  "sounds/lead/sources.txt",
  "sounds/kits/sources.txt",
  "sounds/meta/manifest.json",
])
  check(f, existsSync("public/" + f));
