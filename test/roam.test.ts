import assert from "node:assert/strict";
import { test } from "node:test";
import { createRoamWatcher, roamCameraQuery, roamCameras, type RoamCamera, type RoamFix } from "../src/core/roam.ts";
import type { LatLon } from "../src/core/types.ts";

const here: LatLon = [50.6, 3.4];
/** `m` metres north of the rider. */
const north = (m: number): LatLon => [here[0] + m / 111_195, here[1]];
const camera = (at: LatLon, extra: Partial<RoamCamera> = {}): RoamCamera => ({
  lat: at[0],
  lon: at[1],
  kmh: 90,
  watched: null,
  country: null,
  ...extra,
});
const fix = (extra: Partial<RoamFix> = {}): RoamFix => ({
  pos: here,
  headingDeg: 0,
  country: "BE",
  roadKmh: 90,
  ...extra,
});

test("the cameras of the answer carry the strict country they stand in", () => {
  const found = roamCameras([
    { type: "node", id: 1, lat: 50.6, lon: 3.4, tags: { maxspeed: "70", direction: "180" } },
    { type: "node", id: 2, lat: 50.7, lon: 3.5, tags: {} },
    { type: "marker", id: 1, tags: { code: "FR" } },
    { type: "node", id: 2 },
    { type: "marker", id: 2, tags: { code: "DE" } },
  ]);
  assert.deepEqual(found, [
    { lat: 50.6, lon: 3.4, kmh: 70, watched: 0, country: null },
    { lat: 50.7, lon: 3.5, kmh: null, watched: null, country: "FR" },
  ]);
  assert.match(roamCameraQuery(here), /speed_camera.*around:5000.*"FR"/);
});

test("in Belgium a camera ahead is named once, with its distance and its place", () => {
  const watch = createRoamWatcher();
  const found = watch(fix(), [camera(north(400))]);
  assert.equal(found?.kind, "camera");
  assert.equal(found?.text, "Speed camera, 400 metres");
  assert.deepEqual(found?.at, north(400));
  assert.equal(watch(fix(), [camera(north(400))]), null);
});

test("behind, beside, too far, or watching the other way: nothing", () => {
  const watch = createRoamWatcher();
  assert.equal(watch(fix({ headingDeg: 180 }), [camera(north(400))]), null);
  assert.equal(watch(fix({ headingDeg: 60 }), [camera(north(400))]), null);
  assert.equal(watch(fix(), [camera(north(900))]), null);
  assert.equal(watch(fix(), [camera(north(400), { watched: 180 })]), null);
  assert.equal(watch(fix({ headingDeg: null }), [camera(north(400))]), null);
});

test("in France only a danger zone, with no camera and no place; the French camera stays one from Belgium", () => {
  for (const [country, cameraCountry] of [
    ["FR", null],
    ["BE", "FR"],
  ] as const) {
    const found = createRoamWatcher()(fix({ country }), [camera(north(400), { country: cameraCountry })]);
    assert.equal(found?.kind, "zone");
    assert.equal(found?.at, null);
    assert.doesNotMatch(found!.text, /camera|radar/i);
  }
});

test("nothing where the country is unknown or forbids it", () => {
  assert.equal(createRoamWatcher()(fix({ country: null }), [camera(north(400))]), null);
  assert.equal(createRoamWatcher()(fix({ country: "DE" }), [camera(north(400))]), null);
  assert.equal(createRoamWatcher()(fix(), [camera(north(400), { country: "CH" })]), null);
});

test("a camera left far behind warns again", () => {
  const watch = createRoamWatcher();
  const cameras = [camera(north(400))];
  assert.ok(watch(fix(), cameras));
  watch(fix({ pos: north(5000) }), cameras);
  assert.ok(watch(fix(), cameras));
});
