// Exercise the production server with a throwaway database and four independent cookies.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { rmSync } from "node:fs";
const env = {
  ...process.env,
  BETTER_AUTH_URL: "http://localhost:3145",
  BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
  SS_TEST_DB: "1",
  RESEND_API_KEY: "",
  MAIL_FROM: "",
  NODE_ENV: "production",
};
const init = spawn(process.execPath, ["scripts/setup.mjs"], {
  env,
  stdio: "inherit",
});
if (await new Promise((r) => init.on("exit", r))) throw Error("Setup failed");
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", "3145", "-H", "127.0.0.1"],
  { env, stdio: "inherit" },
);
try {
  for (let i = 0; i < 45; i++) {
    try {
      if ((await fetch(env.BETTER_AUTH_URL)).ok) break;
    } catch {}
    await delay(400);
  }
  if (process.argv.includes("--browser")) {
    const ui = spawn(
      process.env.PYTHON || "python",
      ["-u", "tests/mobile31.py"],
      { env, stdio: "inherit" },
    );
    const code = await new Promise((resolve, reject) => {
      ui.on("error", reject);
      ui.on("exit", resolve);
    });
    if (code !== 0) throw Error("Mobile audit failed");
  } else await import("./players.mjs");
} finally {
  child.kill();
  await new Promise((r) => {
    child.on("exit", r);
    setTimeout(r, 1200);
  });
  for (const ext of ["", "-shm", "-wal"])
    rmSync("data/temporary-test.sqlite" + ext, { force: true });
}
