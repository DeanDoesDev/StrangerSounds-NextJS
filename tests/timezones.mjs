import assert from "node:assert/strict";
import { dates } from "../lib/contest.mjs";
import { localTime } from "../app/shared/localTime.ts";
const phases = [
  "2024-03-10T09:00Z",
  "2024-11-03T08:00Z",
  "2027-01-01T00:00Z",
].map((t) => dates(Date.parse(t)));
const zones = new Set([
  ...Intl.supportedValuesOf("timeZone"),
  "UTC",
  "Etc/GMT+12",
  "Etc/GMT-14",
]);
const initial = process.env.TZ;
try {
  for (const timeZone of zones) {
    process.env.TZ = timeZone;
    const clock = new Intl.DateTimeFormat(undefined, {
      timeZone,
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
    for (const phase of phases) {
      assert.deepEqual(dates(phase.now), phase, timeZone);
      for (const boundary of [phase.until, phase.opens])
        assert.equal(localTime(boundary), clock.format(boundary), timeZone);
    }
  }
} finally {
  if (initial === undefined) delete process.env.TZ;
  else process.env.TZ = initial;
}
console.log(
  zones.size,
  "zones passed for worldwide schedule and local voting and theme clocks.",
);
