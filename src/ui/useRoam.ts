import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { Vibration } from "react-native";
import { haversineM } from "../core/geo.ts";
import { travelHeading } from "../core/heading.ts";
import { t } from "../core/i18n/index.ts";
import type { MotionReading } from "../core/instruments.ts";
import {
  dueForLimit,
  LIVE_LIMIT_FRESH_MS,
  newLiveLimitState,
  ROAM_LIMIT_PACE,
  TRAIL_POINTS,
} from "../core/liveLimit.ts";
import { isOver, UNKNOWN_LIMIT, type SpeedLimit } from "../core/limits.ts";
import type { RideMeta } from "../core/recording.ts";
import {
  createRoamWatcher,
  ROAM_CAMERA_RELOAD_M,
  roamCameraQuery,
  roamCameras,
  type RoamCamera,
  type RoamWarning,
} from "../core/roam.ts";
import type { Fix, LatLon } from "../core/types.ts";
import { speaks, type VoiceMode } from "../core/voice.ts";
import { traceLimit } from "../services/liveLimit.ts";
import { overpass } from "../services/overpass.ts";
import { startRideService, stopRideService } from "./background.ts";
import { useCalibration, useInstrumentSettings } from "./instrumentSettings.ts";
import { RideRecorder } from "./recorder.ts";
import { useServer } from "./serverSetting.ts";
import { DANGER_ZONES } from "./settings.ts";
import { speak, stopSpeaking } from "./speech.ts";
import { useInstruments } from "./useInstruments.ts";

const VIBRATE_EVERY_MS = 10_000;
/** Cameras that could not be had are asked for again after this long. */
const CAMERA_RETRY_MS = 30_000;
/** A warning stays this far past the place it was about. */
const PASSED_M = 30;

export interface RoamState {
  denied: boolean;
  fix: Fix | null;
  /** The way the rider was last seen going, kept while stopped. */
  headingDeg: number | null;
  limit: SpeedLimit;
  over: boolean;
  warning: RoamWarning | null;
}

const START: RoamState = {
  denied: false,
  fix: null,
  headingDeg: null,
  limit: UNKNOWN_LIMIT,
  over: false,
  warning: null,
};

/**
 * A ride with no roadbook (spec roam): follows the phone, records the track, finds the limit of the road under the rider and
 * the cameras around them. Everything lasts as long as the screen that uses it; leaving it saves the ride.
 */
export function useRoam(voice: VoiceMode, onSaved?: (meta: RideMeta) => void): RoamState {
  const [state, setState] = useState<RoamState>(START);
  const server = useServer();
  // Read by the GPS callback, which is made once: the values of the moment.
  const now = useRef({ server, voice, onSaved });
  now.current = { server, voice, onSaved };
  // The lean and G of the moment, written by the instruments and read by the recording, as on a roadbook (spec ride-recording).
  const motion = useRef<MotionReading | null>(null);
  const [settings] = useInstrumentSettings();
  const [calibration] = useCalibration();
  useInstruments({ settings, calibration, active: true, fix: state.fix, shared: motion });

  useEffect(() => {
    const name = t("home.roam.name");
    const recorder = new RideRecorder({ id: "roam", name }, Date.now());
    const watch = createRoamWatcher();
    const limitState = newLiveLimitState();
    let sub: Location.LocationSubscription | undefined;
    let gone = false;
    let asking = false;
    let limit: { value: SpeedLimit; time: number } | null = null;
    let country: string | null = null;
    let cameras: RoamCamera[] = [];
    let loaded: LatLon | null = null;
    let tried = -Infinity;
    let loading = false;
    let heading: number | null = null;
    let shown: { warning: RoamWarning; from: LatLon } | null = null;
    let wasOver = false;
    let vibrated = -Infinity;

    const onFix = (fix: Fix) => {
      const pos: LatLon = [fix.lat, fix.lon];
      // Nothing left to ride: a free ride that ends is a finished one.
      recorder.add(fix, 0, motion.current);
      heading = travelHeading(fix.headingDeg, fix.speedMps) ?? heading;

      const own = now.current.server;
      const trail = asking ? null : dueForLimit(limitState, pos, fix.time, own ? ROAM_LIMIT_PACE : undefined);
      if (trail) {
        asking = true;
        void traceLimit(trail.slice(-TRAIL_POINTS), { server: own }).then((value) => {
          asking = false;
          if (!value) return;
          limit = { value, time: fix.time };
          country = value.country ?? country;
        });
      }

      if (DANGER_ZONES && !loading && fix.time - tried >= CAMERA_RETRY_MS) {
        if (!loaded || haversineM(loaded, pos) >= ROAM_CAMERA_RELOAD_M) {
          loading = true;
          tried = fix.time;
          void overpass(fetch, roamCameraQuery(pos), 25_000, (ms) => new Promise((r) => setTimeout(r, ms)), 2).then(
            (elements) => {
              loading = false;
              if (!elements) return;
              cameras = roamCameras(elements);
              loaded = pos;
              tried = -Infinity;
            },
          );
        }
      }

      const speedLimit = limit && fix.time - limit.time <= LIVE_LIMIT_FRESH_MS ? limit.value : UNKNOWN_LIMIT;
      if (shown && haversineM(shown.from, pos) > shown.warning.distanceM + PASSED_M) shown = null;
      const found = watch({ pos, headingDeg: heading, country, roadKmh: speedLimit.kmh }, cameras);
      if (found) {
        shown = { warning: found, from: pos };
        if (speaks(now.current.voice, "zone")) {
          stopSpeaking();
          speak(found.text);
        }
      }
      const over = isOver(fix.speedMps, speedLimit.kmh);
      if (over && !wasOver && fix.time - vibrated >= VIBRATE_EVERY_MS) {
        Vibration.vibrate(250);
        vibrated = fix.time;
      }
      wasOver = over;
      setState({ denied: false, fix, headingDeg: heading, limit: speedLimit, over, warning: shown?.warning ?? null });
    };

    void (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (gone) return;
      if (status !== "granted") return setState({ ...START, denied: true });
      const watching = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
        ({ coords, timestamp }) =>
          onFix({
            lat: coords.latitude,
            lon: coords.longitude,
            speedMps: coords.speed !== null && coords.speed >= 0 ? coords.speed : null,
            headingDeg: coords.heading,
            altitudeM: coords.altitude,
            accuracyM: coords.accuracy,
            time: timestamp,
          }),
      );
      if (gone) return watching.remove();
      sub = watching;
      void startRideService(name);
    })();

    return () => {
      gone = true;
      sub?.remove();
      stopSpeaking();
      void stopRideService();
      void recorder.finish().then((meta) => meta && now.current.onSaved?.(meta));
    };
  }, []);

  return state;
}
