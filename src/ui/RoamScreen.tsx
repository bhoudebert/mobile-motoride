import { Camera, GeoJSONSource, Images, Layer, Map, type CameraRef } from "@maplibre/maplibre-react-native";
import { useKeepAwake } from "expo-keep-awake";
import { useContext, useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import riderImage from "../../assets/rider.png";
import { kmh } from "../core/format.ts";
import { riderFeature } from "../core/geojson.ts";
import { t } from "../core/i18n/index.ts";
import type { RideMeta } from "../core/recording.ts";
import { CrashAlert } from "./CrashUi.tsx";
import { useCrashSettings } from "./crashStore.ts";
import { ATTRIBUTION, BASEMAP_STYLES } from "./mapStyle.ts";
import { EndConfirm } from "./RideControlUi.tsx";
import { SpeedLimitSign } from "./SpeedLimitSign.tsx";
import { colors, fonts, themed } from "./theme.ts";
import { useCrash } from "./useCrash.ts";
import { useRoam } from "./useRoam.ts";
import { useVoiceMode } from "./voice.ts";

const ZOOM = 16;

/** A ride with no roadbook (spec roam): the map follows the rider; the speed, the limit and the warnings stand on it. */
export function RoamScreen({ onBack, onRideSaved }: { onBack: () => void; onRideSaved?: (meta: RideMeta) => void }) {
  useKeepAwake();
  const insets = useContext(SafeAreaInsetsContext);
  const [voice] = useVoiceMode();
  const { denied, fix, headingDeg, limit, over, warning } = useRoam(voice, onRideSaved);
  const [ending, setEnding] = useState(false);
  const camera = useRef<CameraRef>(null);
  const crashSettings = useCrashSettings();
  // No live share while roaming, so there are no followers to tell.
  const crash = useCrash({
    watching: crashSettings.enabled && crashSettings.ready && !denied,
    speedMps: fix?.speedMps ?? null,
    tellFollowers: () => false,
    clearFollowers: () => {},
  });

  useEffect(() => {
    if (!fix) return;
    camera.current?.easeTo({
      center: [fix.lon, fix.lat],
      zoom: ZOOM,
      bearing: headingDeg ?? 0,
      pitch: 0,
      duration: 900,
    });
  }, [fix]);

  // The phone's own Back asks before the ride ends, as on a roadbook (spec ride-control).
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (ending) setEnding(false);
      else if (denied) onBack();
      else setEnding(true);
      return true;
    });
    return () => sub.remove();
  });

  return (
    <View style={styles.screen}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={BASEMAP_STYLES.light}
        attribution={false}
        logo={false}
        compass={false}
      >
        <Camera ref={camera} />
        <Images images={{ rider: riderImage }} />
        {warning?.at ? (
          <GeoJSONSource id="roam-camera" data={riderFeature(warning.at, 0)}>
            <Layer
              id="roam-camera"
              type="circle"
              paint={{
                "circle-radius": 8,
                "circle-color": colors.limitRed,
                "circle-stroke-color": colors.white,
                "circle-stroke-width": 2,
              }}
            />
          </GeoJSONSource>
        ) : null}
        {fix ? (
          <GeoJSONSource id="rider" data={riderFeature([fix.lat, fix.lon], headingDeg ?? 0)}>
            <Layer
              id="rider"
              type="symbol"
              layout={{
                "icon-image": "rider",
                "icon-size": 0.5,
                "icon-rotate": ["get", "bearing"],
                "icon-rotation-alignment": "map",
                "icon-allow-overlap": true,
                "icon-ignore-placement": true,
              }}
            />
          </GeoJSONSource>
        ) : null}
      </Map>

      {warning ? (
        <View style={[styles.banner, { top: (insets?.top ?? 24) + 8 }]} accessibilityLiveRegion="assertive">
          <Text style={styles.bannerText}>{warning.text}</Text>
        </View>
      ) : null}

      <View style={[styles.panel, { paddingBottom: (insets?.bottom ?? 0) + 16 }]}>
        {denied ? (
          <Text style={styles.note}>{t("home.roam.denied")}</Text>
        ) : !fix ? (
          <Text style={styles.note}>{t("home.roam.locating")}</Text>
        ) : null}
        <View style={styles.row}>
          <View style={[styles.speedBadge, over && styles.speedOver]}>
            <Text style={[styles.speed, over && styles.speedTextOver]}>{kmh(fix?.speedMps ?? null) ?? "–"}</Text>
            <Text style={[styles.unit, over && styles.speedTextOver]}>km/h</Text>
          </View>
          <SpeedLimitSign limit={limit} over={over} />
          <Pressable
            style={styles.end}
            onPress={() => (denied ? onBack() : setEnding(true))}
            accessibilityRole="button"
            accessibilityLabel={t("home.roam.end")}
          >
            <Text style={styles.endText}>{t("ride.btn.end")}</Text>
          </Pressable>
        </View>
        <Text style={styles.credit}>{ATTRIBUTION}</Text>
      </View>

      {ending ? (
        <EndConfirm
          roadbookName={t("home.roam.name")}
          leaving={false}
          body={t("home.roam.saved")}
          top={(insets?.top ?? 24) + 8}
          onKeep={() => setEnding(false)}
          onEnd={onBack}
        />
      ) : null}
      {crash.alert ? (
        <CrashAlert
          alert={crash.alert}
          contact={crashSettings.contact}
          position={fix ? { lat: fix.lat, lon: fix.lon, time: fix.time } : null}
          onOk={crash.ok}
        />
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.moss },
    banner: { position: "absolute", left: 12, right: 12, padding: 14, borderRadius: 14, backgroundColor: colors.rust },
    bannerText: { color: colors.onRust, fontFamily: fonts.bold, fontSize: 24, textAlign: "center" },
    panel: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      padding: 16,
      gap: 10,
      backgroundColor: colors.moss,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
    },
    note: { color: colors.mossText, fontFamily: fonts.sans, fontSize: 16 },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    speedBadge: { alignItems: "center", paddingHorizontal: 12, borderRadius: 12, minWidth: 110 },
    speedOver: { backgroundColor: colors.limitRed },
    speed: { color: colors.mossText, fontFamily: fonts.bold, fontSize: 56 },
    speedTextOver: { color: colors.white },
    credit: { color: colors.mossMuted, fontFamily: fonts.mono, fontSize: 10, textAlign: "center" },
    unit: { color: colors.mossMuted, fontFamily: fonts.mono, fontSize: 12 },
    end: {
      minWidth: 72,
      minHeight: 56,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.rust,
    },
    endText: { color: colors.onRust, fontFamily: fonts.bold, fontSize: 18 },
  }),
);
