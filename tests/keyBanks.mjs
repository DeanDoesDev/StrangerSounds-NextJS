import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { validate } from "../db/bands.ts";
import { validSound } from "../lib/drumKits.mjs";
import { keyboardBank, bassBanks, pianoBanks } from "../lib/keyBanks.mjs";
for (const [track, banks] of [[1,bassBanks],[2,pianoBanks]]) {
  for (let preset=0;preset<3;preset++) {
    assert.equal(keyboardBank(track,preset), undefined);
    assert(validSound(track,{preset}));
  }
  for (const [index, bank] of banks.entries()) {
    const preset = index+3;
    assert.equal(keyboardBank(track,preset),bank);
    for (const n of bank.roots) assert(statSync(`public/sounds/keys/${bank.folder}/${n}.mp3`).size>500);
    const part = {preset,notes:[{pitch:48,length:2,step:0}]};
    assert.equal(JSON.parse(validate(part,track,true,4)).preset,preset);
    assert(!validSound(track,{preset,roundRobin:true}));
  }
  assert(!validSound(track,{preset:3+banks.length}));
}
console.log("Bass and piano assets, saved IDs and multiplayer validation passed.");
