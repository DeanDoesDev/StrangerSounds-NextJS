import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate } from "../db/bands.ts";
import { kitNames, hasTakes, takeCount, validSound } from "../lib/drumKits.mjs";
for (const [preset] of kitNames.entries()) {
  assert(validSound(0, {preset}));
  assert.equal(validSound(0, {preset, roundRobin: true}), hasTakes(preset));
  assert(!validSound(0, {preset, roundRobin: "true"}));
  if (preset < 3) continue;
  const part = {preset, roundRobin: hasTakes(preset), notes: [{pitch:10,step:0,length:1}]};
  for (const linked of [true, false]) {
    const saved = JSON.parse(validate({...part, linked}, 0, true, 8));
    assert.equal(saved.roundRobin, part.roundRobin);
    assert.equal(saved.preset, preset);
  }
  for (let row=0;row<16;row++) {
    const recordings = new Set();
    for (let take=0;take<takeCount(preset,row);take++) {
      const file=readFileSync(`public/sounds/kits/${preset}-${row}-${take}.mp3`);
      assert(file.length > 500);
      recordings.add(file.toString("base64"));
    }
    assert.equal(recordings.size, takeCount(preset,row));
  }
}
assert(!validSound(0,{preset:kitNames.length}));
assert(validSound(1, {preset:8}));
assert(validSound(1, {preset:9}));
assert(!validSound(1, {preset:15}));
assert(!validSound(3, {preset:3,roundRobin:true}));
console.log("Kit mapping, variants, server validation and linked saves passed.");
