import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { traceLimit } from "../../src/services/liveLimit.ts";
import { overpass } from "../../src/services/overpass.ts";
import { RoamScreen } from "../../src/ui/RoamScreen.tsx";
import { flush } from "./flush.ts";
import * as location from "./location.mock.ts";

jest.mock("../../src/services/overpass.ts", () => ({ overpass: jest.fn() }));
const limit = traceLimit as jest.Mock;
const cameras = overpass as jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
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
