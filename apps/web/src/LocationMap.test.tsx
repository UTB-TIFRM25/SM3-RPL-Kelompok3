import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import LocationMap from "./LocationMap";

// jsdom has no WebGL, so these tests also cover a browser that cannot draw the map.
vi.mock("maplibre-gl", () => ({ setWorkerUrl: () => {}, Map: class { constructor() { throw new Error("No WebGL"); } } }));
vi.mock("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url", () => ({ default: "worker.js" }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubLocation(getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) => void, secure = true) {
  vi.stubGlobal("isSecureContext", secure);
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition } });
}

it("still offers the current location when the map cannot load", async () => {
  const onChange = vi.fn();
  stubLocation((ok) => ok({ coords: { latitude: -6.891481234, longitude: 107.610661234 } } as GeolocationPosition));
  render(<LocationMap label="Peta" point={null} onChange={onChange} />);

  expect(await screen.findByText(/Peta belum dapat dimuat/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Taruh pin di tengah peta" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Pakai lokasi saat ini" }));
  expect(onChange).toHaveBeenCalledWith({ lat: -6.891481, lng: 107.610661 });
});

it("explains a denied location request", async () => {
  const onChange = vi.fn();
  stubLocation((_ok, fail) => fail({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError));
  render(<LocationMap label="Peta" point={null} onChange={onChange} />);

  await userEvent.click(await screen.findByRole("button", { name: "Pakai lokasi saat ini" }));
  expect(screen.getByText(/Browser tidak diizinkan membaca lokasimu/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pakai lokasi saat ini" })).toBeEnabled();
  expect(onChange).not.toHaveBeenCalled();
});

it("hides the current location where the browser blocks it", async () => {
  stubLocation(() => {}, false);
  render(<LocationMap label="Peta" point={null} onChange={() => {}} />);
  await screen.findByText(/Peta belum dapat dimuat/);
  expect(screen.queryByRole("button", { name: "Pakai lokasi saat ini" })).not.toBeInTheDocument();
});
