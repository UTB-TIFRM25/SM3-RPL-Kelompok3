import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Kostara foundation page", () => {
  it("shows the API as ready after a successful health check", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: "ok" }) }));

    render(<App />);

    expect(await screen.findByRole("status")).toHaveTextContent("API siap");
  });

  it("shows an unavailable status when the API health check fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("unavailable")));

    render(<App />);

    expect(await screen.findByRole("status")).toHaveTextContent("API belum tersedia");
  });
});