import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Kostara foundation page", () => {
  const facility = { id: 1, name: "Wi-Fi" };
  const listing = {
    id: 10,
    name: "Rumah Rindang",
    description: "Kamar terang dekat area kampus.",
    area: "Dago, Coblong",
    address_text: "Dago, Bandung",
    price_amount: 1500000,
    currency: "IDR",
    price_period: "month",
    available_rooms: 2,
    facilities: [facility],
    photo_url: "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace",
    photo_alt: "Kamar kos dengan cahaya alami",
    updated_at: "2026-12-10T00:00:00Z",
    is_demo: true,
  };

  function mockApi(properties = [listing]) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/facilities")) return { ok: true, json: async () => ({ data: [facility] }) };
      if (url.startsWith("/api/properties/10")) {
        return { ok: true, json: async () => ({ ...listing, photos: [{ url: listing.photo_url, alt: listing.photo_alt }], rooms: [{ name: "Standard", quantity_total: 4, quantity_available: 2 }] }) };
      }
      return { ok: true, json: async () => ({ data: properties, pagination: { page: 1, limit: 12, total: properties.length, pages: properties.length ? 1 : 0 } }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  function renderApp() {
    return render(<MemoryRouter><App /></MemoryRouter>);
  }

  it("shows approved listing data and marks development examples", async () => {
    mockApi();

    renderApp();

    expect(await screen.findByRole("heading", { name: "Rumah Rindang" })).toBeInTheDocument();
    expect(screen.getByText("Contoh data")).toBeInTheDocument();
    expect(screen.getByText(/1\.500\.000/)).toBeInTheDocument();
  });

  it("submits area and query filters to the public API", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();

    renderApp();
    await screen.findByRole("heading", { name: "Rumah Rindang" });
    await user.type(screen.getByLabelText("Area"), "Dago");
    await user.type(screen.getByLabelText("Kata kunci"), "Rindang");
    await user.click(screen.getByRole("button", { name: /Cari kos/ }));

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/properties?q=Rindang&area=Dago"),
      expect.any(Object),
    ));
  });

  it("opens listing details from the API", async () => {
    const user = userEvent.setup();
    mockApi();

    renderApp();
    await user.click(await screen.findByRole("button", { name: "Lihat detail Rumah Rindang" }));

    expect(await screen.findByRole("heading", { name: "Ketersediaan kamar" })).toBeInTheDocument();
    expect(screen.getByText("2 dari 4 tersedia")).toBeInTheDocument();
  });

  it("shows a useful empty state and resets the search", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi([]);

    renderApp();

    expect(await screen.findByRole("heading", { name: "Belum ketemu ruang yang cocok." })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset pencarian" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/properties", expect.any(Object));
  });

  it("retries a failed listing request and renders results after recovery", async () => {
    const user = userEvent.setup();
    let listingCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/facilities")) {
        return { ok: true, json: async () => ({ data: [facility] }) };
      }
      listingCalls += 1;
      if (listingCalls === 1) return { ok: false, json: async () => ({}) };
      return {
        ok: true,
        json: async () => ({
          data: [listing],
          pagination: { page: 1, limit: 12, total: 1, pages: 1 },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp();
    expect(await screen.findByRole("heading", { name: "Pencarian belum tersambung" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(await screen.findByRole("heading", { name: "Rumah Rindang" })).toBeInTheDocument();
    expect(listingCalls).toBe(2);
  });
});