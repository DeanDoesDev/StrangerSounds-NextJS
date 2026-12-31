import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("data/studio.sqlite", { open: true });
const [action, id] = process.argv.slice(2);
if (!action || action === "list")
  console.table(
    db
      .prepare(
        "SELECT r.room,r.role,s.uid as contributor,r.reason,count(*) AS reports FROM reports r JOIN seats s ON s.room=r.room AND s.seat=r.role GROUP BY r.room,r.role,r.reason",
      )
      .all(),
  );
else {
  const queries = {
    hide: "INSERT OR IGNORE INTO hidden VALUES (?,unixepoch())",
    restore: "DELETE FROM hidden WHERE room=?",
    block: "INSERT OR IGNORE INTO blocks VALUES (?,unixepoch())",
    unblock: "DELETE FROM blocks WHERE uid=?",
  };
  if (!id || !Object.hasOwn(queries, action))
    throw Error("Use list, hide/restore ROOM or block/unblock USER");
  db.exec("BEGIN IMMEDIATE");
  db.prepare(queries[action]).run(id);
  if (action === "hide")
    db.prepare("DELETE FROM seats WHERE room=? AND done=0").run(id);
  if (action === "block")
    db.prepare("DELETE FROM seats WHERE uid=? AND done=0").run(id);
  db.exec("COMMIT");
  console.log(action, id);
}
db.close();
