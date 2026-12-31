import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const db = new DatabaseSync("data/studio.sqlite", { open: true });
db.exec("PRAGMA busy_timeout=5000");
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='user'").get())
  throw Error("Run npm run setup first.");
db.exec(readFileSync("db/community.sql", "utf8"));
const [op, email] = process.argv.slice(2);
if (!op || op === "list")
  console.table(
    db
      .prepare(
        "SELECT name,email,id,uid IS NOT NULL AS admin FROM user LEFT JOIN studio_admin ON id=uid",
      )
      .all(),
  );
else {
  if (!["grant", "revoke"].includes(op) || !email)
    throw Error(
      "Use node scripts/admin.mjs grant or revoke followed by your account email.",
    );
  const u = db
    .prepare("SELECT id FROM user WHERE email=?")
    .get(email.trim().toLowerCase());
  if (!u) throw Error("Account not found. Register on this server first.");
  if (
    op === "grant" &&
    db.prepare("SELECT 1 FROM blocks WHERE uid=?").get(u.id)
  )
    throw Error("Account is blocked.");
  db.prepare(
    op === "grant"
      ? "INSERT OR IGNORE INTO studio_admin VALUES(?)"
      : "DELETE FROM studio_admin WHERE uid=?",
  ).run(u.id);
  db.prepare(
    "INSERT INTO admin_log(actor,action,target,created) VALUES('console',?,?,?)",
  ).run(op, u.id, Date.now());
  console.log(
    op === "grant"
      ? "Admin access granted. Sign in and open /admin."
      : "Admin access revoked.",
  );
}
db.close();
