import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { traceLimit } from "../../src/services/liveLimit.ts";
import { overpass } from "../../src/services/overpass.ts";
import { RoamScreen } from "../../src/ui/RoamScreen.tsx";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { flush } from "./flush.ts";
import { files, resetFiles } from "./filesystem.mock.ts";
import * as location from "./location.mock.ts";
import { Accelerometer, Gyroscope, resetSensors } from "./sensors.mock.ts";

jest.mock("../../src/services/overpass.ts", () => ({ overpass: jest.fn() }));
const limit = traceLimit as jest.Mock;
const cameras = overpass as jest.Mock;

beforeEach(async () => {
  jest.useFakeTimers();
  resetFiles();
  resetSensors();
  await AsyncStorage.clear();
  location.state.permission = "granted";
  location.state.watcher = null;
  limit.mockReset().mockResolvedValue({ kmh: 70, posted: true, carried: false, next: null, country: "BE" });
  // About 450 m north of the rider below.
  cameras.mockReset().mockResolvedValue([{ type: "node", id: 1, lat: 50.6054, lon: 3.4, tags: { maxspeed: "70" } }]);
});
afterEach(() => jest.useRealTimers());

const ride = async (from: number) => {
  for (let i = from; i < from + 4; i++) {
    await act(async () => location.pushFix(50.6 + i * 0.0003, 3.4, 25, 1000 + i * 2000, 0));
    await flush();
  }
};

test("roaming shows the limit of the road, goes red over it, and warns of the camera ahead", async () => {
  await render(<RoamScreen onBack={() => {}} />);
  await flush();
  expect(screen.getByText("Finding you…")).toBeTruthy();
  await ride(0);
  expect(screen.getByLabelText(/^Over the speed limit of 70/)).toBeTruthy();
  expect(screen.getByText(/^Speed camera, \d+ metres$/)).toBeTruthy();
});

test("End asks first, then leaves", async () => {
  const back = jest.fn();
  await render(<RoamScreen onBack={back} />);
  await flush();
  await ride(0);
  await fireEvent.press(screen.getByLabelText("End the free ride"));
  expect(back).not.toHaveBeenCalled();
  expect(screen.getByText("The ride is saved in your journal.")).toBeTruthy();
});

test("without the location it says so and End just leaves", async () => {
  location.state.permission = "denied";
  const back = jest.fn();
  await render(<RoamScreen onBack={back} />);
  await flush();
  await fireEvent.press(screen.getByLabelText("End the free ride"));
  expect(back).toHaveBeenCalled();
});

test("a free ride made with lean on keeps the lean and the G with each point, as a ride on a roadbook does", async () => {
  await AsyncStorage.setItem(
    "instruments",
    JSON.stringify({ on: true, widgets: { compass: true, altitude: true, slope: true, lean: true, braking: true } }),
  );
  await AsyncStorage.setItem(
    "instruments-calibration",
    JSON.stringify({
      up: { x: 0, y: 1, z: 0 },
      forward: { x: 0, y: 0, z: -1 },
      right: { x: 1, y: 0, z: 0 },
      at: Date.UTC(2026, 9, 21, 10, 0),
    }),
  );
  const { unmount } = await render(<RoamScreen onBack={() => {}} />);
  await flush();
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < 40; k++) {
      Gyroscope.emit({ x: 0, y: 0.2, z: 0 });
      Accelerometer.emit({ x: 0, y: 1, z: 0 });
    }
    await act(async () => location.pushFix(50.6 + i * 0.000135, 3.4, 15, 1000 + i * 1000, 0));
    await flush();
  }
  await fireEvent.press(screen.getByLabelText("End the free ride"));
  await fireEvent.press(screen.getByText("End ride"));
  unmount();
  await flush();
  const gpx = [...files].find(([k]) => k.endsWith(".gpx"))?.[1];
  expect(gpx).toContain("<motoride:lean>0.0</motoride:lean>");
  expect(gpx).toContain("<motoride:leanQuality>gps-supported</motoride:leanQuality>");
  expect(gpx).toContain("<motoride:gyroLean>");
});
