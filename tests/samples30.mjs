import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { validSound, hasTakes } from "../lib/drumKits.mjs";
import { themes } from "../lib/themes.mjs";
registerHooks({
  resolve(name, context, next) {
    return next(name === "./leadBank" ? "./leadBank.ts" : name, context);
  },
});
const { preload } = await import("../app/samples.ts");
const files = new Set();
globalThis.fetch = async (url) => {
  const file = readFileSync("public" + url);
  if (!url.endsWith(".json")) {
    files.add(url);
    assert(file.length > 512, url);
  }
  return new Response(file);
};
const context = { decodeAudioData: async () => ({ numberOfChannels: 0 }) };
let count = 0;
for (let role = 0; role < 4; role++) {
  for (let preset = 0; validSound(role, { preset }); preset++) {
    count++;
    for (let pitch = role ? 12 : 0; pitch < (role ? 121 : 16); pitch++) {
      assert(
        await preload(
          context,
          role,
          pitch,
          preset,
          role === 0 && hasTakes(preset),
        ),
        [role, preset, pitch].join("/"),
      );
    }
  }
}
assert.equal(themes.length, new Set(themes).size);
assert(themes.length >= 240);
assert(themes.every((t) => t.trim() && !t.includes(" · ")));
console.log(
  count,
  "sample-backed presets,",
  files.size,
  "primary audio paths,",
  themes.length,
  "unique prompts",
);
