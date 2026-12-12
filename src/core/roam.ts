import { policyOf, spanText, stricter, zoneLengthM, zoneShare } from "./cameraPolicy.ts";
import type { OverpassElement } from "./enrich.ts";
import { camerasFromElements } from "./enrich.ts";
import { bearingDeg, haversineM } from "./geo.ts";
import { angleDiff } from "./heading.ts";
import { t } from "./i18n/index.ts";
import { ZONE_LOOKAHEAD_M } from "./limits.ts";
import { WATCHED_WITHIN_DEG, type ZoneWarning } from "./navigator.ts";
import type { LatLon } from "./types.ts";

// ---- Riding with no roadbook (spec roam, ADR 0055): what is warned from the rider's position and heading alone

/** Cameras are loaded this far around the rider, and again once they moved this far from where they were loaded. */
export const ROAM_CAMERA_RADIUS_M = 5000;
export const ROAM_CAMERA_RELOAD_M = 2000;
/** A camera is ahead when it lies within this angle of the rider's heading; without a line, a wide one warns side roads. */
export const ROAM_AHEAD_DEG = 30;
/** Countries whose cameras are not to be shown as they are: the cameras in them are asked apart (ADR 0021). */
export const ROAM_STRICT_COUNTRIES = ["FR", "DE", "CH"];

export interface RoamCamera {
  lat: number;
  lon: number;
  kmh: number | null;
  /** The heading of the traffic it watches, or null when unknown or both ways. */
  watched: number | null;
  /** Its country when it is one of the strict ones, else null. */
  country: string | null;
}

export function roamCameraQuery([lat, lon]: LatLon): string {
  const around = `(around:${ROAM_CAMERA_RADIUS_M},${lat.toFixed(5)},${lon.toFixed(5)})`;
  const strict = ROAM_STRICT_COUNTRIES.map(
    (code) => `area["ISO3166-1"="${code}"]->.a;make marker code="${code}";out;nwr.c(area.a);out ids;`,
  ).join("");
  return `[out:json][timeout:20];nwr["highway"="speed_camera"]${around}->.c;.c out center tags;${strict}`;
}

/** The cameras of the answer to `roamCameraQuery`: every camera, then, after each country's marker, the ids in it. */
export function roamCameras(elements: OverpassElement[]): RoamCamera[] {
  const id = (e: OverpassElement) => `${e.type}/${e.id}`;
  const countries = new Map<string, string>();
  const cameras: OverpassElement[] = [];
  let code: string | null = null;
  for (const e of elements) {
    if (e.type === "marker") code = e.tags?.["code"] ?? null;
    else if (code) countries.set(id(e), code);
    else cameras.push(e);
  }
  return cameras.flatMap((e) => {
    const [c] = camerasFromElements([e]) as Array<{
      lat: number;
      lon: number;
      kmh: number | null;
      bearing: number | null;
      direction: string | null;
    }>;
    if (!c) return [];
    const watched = c.bearing === null || c.direction === "both" ? null : (c.bearing + 180) % 360;
    return [{ lat: c.lat, lon: c.lon, kmh: c.kmh, watched, country: countries.get(id(e)) ?? null }];
  });
}

export interface RoamWarning extends ZoneWarning {
  /** The camera's place, only when the law lets it be shown. */
  at: LatLon | null;
}

export interface RoamFix {
  pos: LatLon;
  /** The way the rider is going, null when not known. */
  headingDeg: number | null;
  /** The country under the rider, null until found: nothing is warned without it. */
  country: string | null;
  /** The limit of the road, which sets the length of a danger zone. */
  roadKmh: number | null;
}

/** Warns each camera once per approach; a camera left far behind warns again. */
export function createRoamWatcher() {
  const warned = new Set<string>();
  return (fix: RoamFix, cameras: RoamCamera[]): RoamWarning | null => {
    let found: RoamWarning | null = null;
    for (const c of cameras) {
      const key = `${c.lat},${c.lon}`;
      const policy = stricter(policyOf(c.country ?? fix.country), policyOf(fix.country));
      const length = zoneLengthM(fix.roadKmh ?? c.kmh);
      const share = zoneShare(c.lat, c.lon);
      const reach = policy === "exact" ? ZONE_LOOKAHEAD_M : share * length;
      const distanceM = haversineM(fix.pos, [c.lat, c.lon]);
      if (distanceM > Math.max(length, ZONE_LOOKAHEAD_M)) warned.delete(key);
      if (found || policy === "off" || fix.headingDeg === null || warned.has(key) || distanceM > reach) continue;
      if (angleDiff(fix.headingDeg, bearingDeg(fix.pos, [c.lat, c.lon])) > ROAM_AHEAD_DEG) continue;
      if (c.watched !== null && angleDiff(c.watched, fix.headingDeg) > WATCHED_WITHIN_DEG) continue;
      warned.add(key);
      found =
        policy === "exact"
          ? {
              kind: "camera",
              atM: 0,
              endM: 0,
              distanceM,
              kmh: c.kmh,
              text: t("nav.camera", { m: Math.max(10, Math.round(distanceM / 10) * 10) }),
              at: [c.lat, c.lon],
            }
          : {
              kind: "zone",
              atM: 0,
              endM: 0,
              // How much of the zone is left to ride: the screen holds the warning that far.
              distanceM: distanceM + (1 - share) * length,
              kmh: null,
              text: t("nav.zone", { span: spanText(distanceM + (1 - share) * length) }),
              at: null,
            };
    }
    return found;
  };
}
