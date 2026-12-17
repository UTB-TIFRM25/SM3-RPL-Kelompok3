import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  const parkingFacility = { id: 2, name: "Parkir" };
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
      if (url.startsWith("/api/facilities")) {
        return { ok: true, json: async () => ({ data: [facility, parkingFacility] }) };
      }
      if (url.startsWith("/api/properties/10")) {
        return { ok: true, json: async () => ({ ...listing, photos: [{ url: listing.photo_url, alt: listing.photo_alt }], rooms: [{ name: "Standard", quantity_total: 4, quantity_available: 2 }] }) };
      }
      return { ok: true, json: async () => ({ data: properties, pagination: { page: 1, limit: 12, total: properties.length, pages: properties.length ? 1 : 0 } }) };
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  function renderApp(initialEntry = "/") {
    return render(<MemoryRouter initialEntries={[initialEntry]}><App /></MemoryRouter>);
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

  it("applies an explicit price period and all selected facilities", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();

    renderApp();
    await screen.findByRole("heading", { name: "Rumah Rindang" });
    await user.type(screen.getByLabelText("Harga mulai"), "1000000");
    await user.type(screen.getByLabelText("Harga maksimal"), "2000000");
    await user.selectOptions(screen.getByLabelText("Periode harga"), "month");
    await user.click(screen.getByRole("button", { name: /Cari kos/ }));
    await user.click(screen.getByText("Fasilitas pilihan"));
    await user.click(screen.getByLabelText("Wi-Fi"));
    await user.click(screen.getByLabelText("Parkir"));

    await vi.waitFor(() => {
      const requestedUrls = fetchMock.mock.calls
        .map(([input]) => String(input))
        .filter((url) => url.startsWith("/api/properties?"));
      expect(requestedUrls.at(-1)).toContain("min_price=1000000");
      expect(requestedUrls.at(-1)).toContain("max_price=2000000");
      expect(requestedUrls.at(-1)).toContain("price_period=month");
      expect(requestedUrls.at(-1)).toContain("facility_ids=1&facility_ids=2");
    });
  });

  it("shows a loading state while the public listing request is pending", async () => {
    let resolveListings!: (response: { ok: boolean; json: () => Promise<unknown> }) => void;
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => {
      if (String(input).startsWith("/api/facilities")) {
        return Promise.resolve({ ok: true, json: async () => ({ data: [facility] }) });
      }
      if (String(input).startsWith("/api/users/me")) {
        return Promise.resolve({ ok: false, json: async () => ({}) });
      }
      return new Promise((resolve) => { resolveListings = resolve; });
    }));

    renderApp();
    expect(screen.getByLabelText("Memuat hasil pencarian")).toBeInTheDocument();
    resolveListings({
      ok: true,
      json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }),
    });
    expect(await screen.findByRole("heading", { name: "Rumah Rindang" })).toBeInTheDocument();
  });

  it("opens listing details from the API", async () => {
    const user = userEvent.setup();
    mockApi();

    renderApp();
    await user.click(await screen.findByRole("button", { name: "Lihat detail Rumah Rindang" }));

    expect(await screen.findByRole("heading", { name: "Ketersediaan kamar" })).toBeInTheDocument();
    expect(screen.getByText("2 dari 4 tersedia")).toBeInTheDocument();
  });

  it("closes listing details when Escape is pressed", async () => {
    const user = userEvent.setup();
    mockApi();

    renderApp();
    await user.click(await screen.findByRole("button", { name: "Lihat detail Rumah Rindang" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("open");

    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(dialog).not.toHaveAttribute("open");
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
      if (url.startsWith("/api/users/me")) {
        return { ok: false, json: async () => ({}) };
      }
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

  it("keeps active search parameters when moving between result pages", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://test");
      if (url.pathname === "/api/facilities") {
        return { ok: true, json: async () => ({ data: [facility] }) };
      }
      const page = Number(url.searchParams.get("page") || 1);
      const start = (page - 1) * 12;
      return {
        ok: true,
        json: async () => ({
          data: Array.from({ length: Math.min(12, 25 - start) }, (_, index) => ({
            ...listing,
            id: start + index + 1,
            name: `Kos ${start + index + 1}`,
          })),
          pagination: { page, limit: 12, total: 25, pages: 3 },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/?area=Dago&sort=price_asc");
    expect(await screen.findByRole("heading", { name: "Kos 1" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Berikutnya/ }));

    expect(await screen.findByRole("heading", { name: "Kos 13" })).toBeInTheDocument();
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/properties?area=Dago&sort=price_asc&page=2",
        expect.any(Object),
      );
    });
  });

  it("registers an owner account and shows pending approval", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: false, json: async () => ({}) };
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [facility] }) };
      if (url === "/api/auth/register") {
        const body = JSON.parse(String(init?.body)) as { role: string };
        return {
          ok: true,
          json: async () => ({ id: 1, role: body.role, status: "pending_owner" }),
        };
      }
      if (url === "/api/auth/login") {
        return {
          ok: true,
          json: async () => ({
            user: { id: 1, name: "Pemilik Baru", email: "owner@example.com", role: "owner", status: "pending_owner" },
            csrf_token: "csrf-test",
          }),
        };
      }
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp();
    await user.click(screen.getAllByRole("button", { name: /Punya kos/ })[0]);
    await user.type(screen.getByLabelText("Nama"), "Pemilik Baru");
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.type(screen.getByLabelText("Password"), "valid-password-123");
    await user.click(screen.getByRole("button", { name: "Buat akun" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Akun berhasil dibuat");
    await user.type(screen.getByLabelText("Password"), "valid-password-123");
    const loginButtons = screen.getAllByRole("button", { name: "Masuk" });
    await user.click(loginButtons.at(-1)!);

    expect(await screen.findByRole("heading", { name: "Halo, Pemilik Baru." })).toBeInTheDocument();
    expect(screen.getByText("Akun pemilik menunggu persetujuan admin.")).toBeInTheDocument();
  });

  it("restores owner listings for an active owner session", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return {
          ok: true,
          json: async () => ({ id: 7, name: "Owner Aktif", email: "active@example.com", role: "owner", status: "active" }),
        };
      }
      if (url === "/api/owner/properties") {
        return {
          ok: true,
          json: async () => [{ id: 3, name: "Kos Aktif", area: "Dago", status: "draft" }],
        };
      }
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [facility] }) };
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    }));

    renderApp();
    await screen.findByRole("heading", { name: "Rumah Rindang" });
    await user.click(screen.getByRole("button", { name: "Owner Aktif" }));

    expect(await screen.findByText("Kos Aktif")).toBeInTheDocument();
  });

  it("logs out with the session CSRF token and returns to signed-out state", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: false, json: async () => ({}) };
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [facility] }) };
      if (url === "/api/auth/login") {
        return {
          ok: true,
          json: async () => ({
            user: { id: 8, name: "Pencari Aktif", email: "seeker@example.com", role: "seeker", status: "active" },
            csrf_token: "csrf-logout",
          }),
        };
      }
      if (url === "/api/auth/logout") {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("X-CSRF-Token")).toBe("csrf-logout");
        return { ok: true, json: async () => null };
      }
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp();
    await screen.findByRole("heading", { name: "Rumah Rindang" });
    await user.click(screen.getByRole("button", { name: "Masuk" }));
    await user.type(screen.getByLabelText("Email"), "seeker@example.com");
    await user.type(screen.getByLabelText("Password"), "valid-password-123");
    await user.click(screen.getAllByRole("button", { name: "Masuk" }).at(-1)!);
    expect(await screen.findByRole("heading", { name: "Halo, Pencari Aktif." })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Keluar" }));

    expect(await screen.findByRole("button", { name: "Masuk" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });
});