import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./LocationMap", () => ({
  default: ({ label, onChange }: { label: string; onChange?: (point: { lat: number; lng: number }) => void }) => (
    <div role="region" aria-label={label}>
      {onChange && <button type="button" onClick={() => onChange({ lat: -6.891481, lng: 107.610661 })}>Pilih titik uji</button>}
    </div>
  ),
}));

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
    price_max_amount: 1500000,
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
      if (url === "/api/users/me") {
        return { ok: false, status: 401, json: async () => ({}) };
      }
      if (url.startsWith("/api/facilities")) {
        return { ok: true, json: async () => ({ data: [facility, parkingFacility] }) };
      }
      if (url.startsWith("/api/properties/10")) {
        return { ok: true, json: async () => ({ ...listing, photos: [{ url: listing.photo_url, alt: listing.photo_alt }], rooms: [{ name: "Standard", price_amount: listing.price_amount, quantity_total: 4, quantity_available: 2 }] }) };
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

  it("says so when a listing has no map location", async () => {
    mockApi();
    renderApp();
    await userEvent.click(await screen.findByRole("button", { name: "Rumah Rindang" }));
    expect(await screen.findByText("Pemilik belum memasang titik kos ini di peta.")).toBeInTheDocument();
  });

  it("searches around a chosen point and clears it again", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi([{ ...listing, distance_km: 1.2 } as typeof listing]);
    const lastSearch = () => String(fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/properties")).at(-1)?.[0]);

    renderApp("/?q=Rindang&area=Dago");
    await screen.findByRole("heading", { name: "Rumah Rindang" });
    expect(screen.queryByRole("region", { name: "Peta untuk memilih titik pencarian" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Area")).toHaveValue("Dago");
    await user.click(screen.getByRole("button", { name: "Buka peta" }));
    await user.click(await screen.findByRole("button", { name: "Pilih titik uji" }));
    await vi.waitFor(() => expect(lastSearch()).toBe("/api/properties?q=Rindang&lat=-6.891&lng=107.611&radius_km=3&sort=distance"));
    expect(await screen.findByText("sekitar 1,2 km")).toBeInTheDocument();
    expect(screen.getByText("3 km dari pin")).toBeInTheDocument();
    expect(screen.queryByLabelText("Area")).not.toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Jarak dari pin" }));
    await user.click(screen.getByRole("option", { name: "10 km" }));
    await vi.waitFor(() => expect(lastSearch()).toContain("radius_km=10"));

    await user.click(screen.getByRole("button", { name: "Hapus titik" }));
    await vi.waitFor(() => expect(lastSearch()).toBe("/api/properties?q=Rindang"));
  });

  it("shows a price range only when room prices differ", async () => {
    mockApi([listing, { ...listing, id: 11, name: "Paviliun", price_max_amount: 2750000 }]);
    renderApp();
    const prices = async (name: string) => (await screen.findByRole("heading", { name })).closest("article, button, li")!.querySelector(".property-price")!.textContent!.replace(/\s/g, " ");
    expect(await prices("Rumah Rindang")).toBe("Rp 1.500.000 per bulan");
    expect(await prices("Paviliun")).toBe("Rp 1.500.000 - Rp 2.750.000 per bulan");
  });

  it("suggests areas while typing and marks the chosen one on the map", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    const answer = fetchMock.getMockImplementation()!;
    let available = false;
    fetchMock.mockImplementation(async (input) => {
      if (!String(input).startsWith("/api/areas")) return answer(input);
      return available
        ? { ok: true, json: async () => ({ data: [
          { name: "Dago", detail: "Bandung, Jawa Barat", lat: -6.8751, lng: 107.6162 },
          { name: "Dago", detail: "Kab Bogor, Jawa Barat", lat: -6.406, lng: 106.586 },
        ] }) } as never
        : { ok: false, status: 503, json: async () => ({}) } as never;
    });
    const calls = (path: string) => fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith(path));

    renderApp();
    await screen.findByRole("heading", { name: "Rumah Rindang" });
    const area = screen.getByLabelText("Area");
    await user.type(area, "Da");
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(calls("/api/areas")).toEqual([]);
    await user.type(area, "g");
    await vi.waitFor(() => expect(calls("/api/areas")).toEqual(["/api/areas?q=Dag"]));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    available = true;
    await user.type(area, "o");
    expect(await screen.findAllByRole("option")).toHaveLength(2);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(area).toHaveValue("Dago");
    await user.type(area, " ");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}{Enter}");

    await vi.waitFor(() => expect(calls("/api/properties").at(-1)).toBe("/api/properties?lat=-6.875&lng=107.616&place=Dago&radius_km=3&sort=distance"));
    expect(screen.getByText("3 km dari Dago")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Peta untuk memilih titik pencarian" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Pilih titik uji" }));
    expect(await screen.findByText("3 km dari pin")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hapus titik" }));
    await vi.waitFor(() => expect(screen.getByLabelText("Area")).toHaveFocus());
    expect(calls("/api/properties").at(-1)).toBe("/api/properties");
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
    const period = screen.getByRole("combobox", { name: "Periode harga" });
    await user.click(period);
    await user.click(screen.getByRole("option", { name: "/ hari" }));
    expect(period).toHaveTextContent("/ hari");
    await user.keyboard("{Enter}{End}{Enter}");
    expect(period).toHaveTextContent("/ bulan");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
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
        return Promise.resolve({ ok: false, status: 401, json: async () => ({}) });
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
    await user.click(await screen.findByRole("button", { name: "Rumah Rindang" }));

    expect(await screen.findByRole("heading", { name: "Tipe dan ketersediaan kamar" })).toBeInTheDocument();
    expect(screen.getByText("2 dari 4 tersedia")).toBeInTheDocument();
  });

  it("reveals the WhatsApp contact after signing in without leaving the listing", async () => {
    const user = userEvent.setup();
    let signedIn = false;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: false, status: 401, json: async () => ({}) };
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [] }) };
      if (url === "/api/owner/properties") return { ok: true, json: async () => [] };
      if (url === "/api/auth/login") {
        signedIn = true;
        return { ok: true, json: async () => ({ user: { id: 2, name: "Owner", email: "o@example.com", role: "owner", status: "active" }, csrf_token: "t" }) };
      }
      if (/\/api\/properties\/\d+$/.test(url)) return { ok: true, json: async () => ({ ...listing, photos: [], rooms: [], has_contact: true, contact_phone: signedIn ? "6281234567890" : null }) };
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    }));
    renderApp();
    await user.click(await screen.findByRole("button", { name: "Rumah Rindang" }));
    await user.click(await screen.findByRole("button", { name: "Masuk untuk menghubungi" }));
    await user.type(screen.getByLabelText("Email"), "o@example.com");
    await user.type(screen.getByLabelText("Password"), "valid-password-123");
    await user.click(screen.getAllByRole("button", { name: "Masuk" }).at(-1)!);

    const link = await screen.findByRole("link", { name: "Tanya lewat WhatsApp" });
    const href = new URL(link.getAttribute("href")!);
    expect(href.origin + href.pathname).toBe("https://wa.me/6281234567890");
    expect(href.searchParams.get("text")).toContain("Rumah Rindang");
    expect(screen.getByText("081234567890")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Halo, Owner." })).not.toBeInTheDocument();
  });

  it("explains the first invalid field in Indonesian instead of the browser bubble", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getAllByRole("button", { name: "Masuk" })[0]);
    const submit = screen.getAllByRole("button", { name: "Masuk" }).at(-1)!;
    await user.click(submit);
    const email = screen.getByLabelText("Email");
    expect(screen.getByText("Bagian ini wajib diisi.")).toHaveAttribute("role", "alert");
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute("aria-invalid", "true");
    await user.type(email, "salah");
    expect(screen.queryByText("Bagian ini wajib diisi.")).not.toBeInTheDocument();
    await user.click(submit);
    expect(screen.getByText(/Tulis alamat email yang lengkap/)).toBeInTheDocument();
  });

  it("lets a seeker change their email and password from the account page", async () => {
    const user = userEvent.setup();
    const sent: [string, unknown][] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "t" }) };
      if (init?.method) sent.push([url, JSON.parse(String(init.body))]);
      if (url === "/api/users/me/password") return { ok: false, json: async () => ({ detail: "Current password is incorrect" }) };
      return { ok: true, json: async () => ({ id: 3, name: "Pencari", email: init?.method ? "baru@example.com" : "lama@example.com", role: "seeker", status: "active" }) };
    }));
    renderApp("/akun");
    expect(await screen.findByRole("heading", { name: "Akun saya" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/wajib untuk mengganti email/)).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Email"));
    await user.type(screen.getByLabelText("Email"), "baru@example.com");
    await user.type(screen.getByLabelText(/wajib untuk mengganti email/), "password-lama-1");
    await user.click(screen.getByRole("button", { name: "Simpan data" }));
    expect(await screen.findByText("Data akun tersimpan.")).toBeInTheDocument();
    expect(sent[0]).toEqual(["/api/users/me", { name: "Pencari", email: "baru@example.com", current_password: "password-lama-1" }]);

    await user.type(screen.getByLabelText("Password saat ini"), "salah");
    await user.type(screen.getByLabelText("Password baru"), "password-baru-2");
    await user.click(screen.getByRole("button", { name: "Ganti password" }));
    expect(await screen.findByText("Password saat ini salah.")).toBeInTheDocument();
    expect(screen.getByLabelText("Password baru")).toHaveValue("password-baru-2");
  });

  it("closes listing details when Escape is pressed", async () => {
    const user = userEvent.setup();
    mockApi();

    renderApp();
    await user.click(await screen.findByRole("button", { name: "Rumah Rindang" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("open");

    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(dialog).not.toHaveAttribute("open");
  });

  it("shows a useful empty state and resets the search", async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi([]);

    renderApp();

    expect(await screen.findByRole("heading", { name: "Belum ketemu kos yang cocok" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset pencarian" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/properties", expect.any(Object));
  });

  it("retries a failed listing request and renders results after recovery", async () => {
    const user = userEvent.setup();
    let listingCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/users/me")) {
        return { ok: false, status: 401, json: async () => ({}) };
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

    renderApp("/?area=Dago&sort=price_asc&price_period=month");
    expect(await screen.findByRole("heading", { name: "Kos 1" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Berikutnya/ }));

    expect(await screen.findByRole("heading", { name: "Kos 13" })).toBeInTheDocument();
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/properties?area=Dago&sort=price_asc&price_period=month&page=2",
        expect.any(Object),
      );
    });
  });

  it("registers an owner account and shows pending approval", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: false, status: 401, json: async () => ({}) };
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
    await user.click(screen.getByRole("button", { name: "Saya pemilik kos" }));
    await user.type(screen.getByLabelText("Nama"), "Pemilik Baru");
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    expect(screen.getByRole("radio", { name: /Memasang kos/ })).toBeChecked();
    await user.type(screen.getByLabelText("Password"), "valid");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Minimal 12 karakter, kurang 7 lagi.");
    await user.type(screen.getByLabelText("Password"), "-password-123");
    await user.click(screen.getByRole("button", { name: "Lihat kata sandi" }));
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Buat akun" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Akun berhasil dibuat");
    await user.type(screen.getByLabelText("Password"), "valid-password-123");
    const loginButtons = screen.getAllByRole("button", { name: "Masuk" });
    await user.click(loginButtons.at(-1)!);

    expect(await screen.findByRole("heading", { name: "Halo, Pemilik Baru." })).toBeInTheDocument();
    expect(screen.getByText(/^Akun pemilik menunggu persetujuan admin\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buat listing" })).not.toBeInTheDocument();
  });

  it("restores active owners to their separate dashboard", async () => {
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
          json: async () => [{
            id: 3, name: "Kos Aktif", description: "Dekat kampus", area: "Dago", address_text: null, contact_phone: "6281234567890", latitude: -6.88512, longitude: 107.61378,
            price_amount: 900000, price_period: "month", status: "draft", facilities: [], photos: [], moderation_history: [],
            room_types: [{ id: 4, name: "Standard", price_amount: 900000, rooms: [
              { id: 1, room_type_id: 4, label: "A-01", availability_status: "occupied" },
              { id: 2, room_type_id: 4, label: "A-02", availability_status: "available" },
              { id: 5, room_type_id: 4, label: "A-03", availability_status: "retired" },
            ] }],
          }],
        };
      }
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [facility] }) };
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    }));

    renderApp("/owner");

    expect(await screen.findByRole("heading", { name: "Halo, Owner Aktif." })).toBeInTheDocument();
    expect(await screen.findByText("Kos Aktif")).toBeInTheDocument();
    expect(document.querySelectorAll(".kos-window")).toHaveLength(2);
    expect(document.querySelectorAll(".kos-window.is-occupied")).toHaveLength(1);
    expect(screen.getByText("Belum lengkap: fasilitas.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Rumah Rindang" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("redirects an owner away from the admin route without requesting admin data", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 7, name: "Owner Aktif", email: "active@example.com", role: "owner", status: "active" }) };
      }
      if (url === "/api/owner/properties") {
        return { ok: true, json: async () => [] };
      }
      return { ok: true, json: async () => [] };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/admin");

    expect(await screen.findByRole("heading", { name: "Halo, Owner Aktif." })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/admin/users?role=owner&status=pending_owner",
      expect.anything(),
    );
  });

  it("marks legacy owner photos for re-upload", async () => {
    const user = userEvent.setup();
    const property = {
      id: 22,
      owner_id: 7,
      name: "Kos Lama",
      description: "Listing migrasi",
      area: "Dago",
      address_text: null, contact_phone: "6281234567890", latitude: -6.88512, longitude: 107.61378,
      price_amount: 900000,
      price_period: "month",
      status: "draft",
      facilities: [],
      room_types: [{ id: 32, name: "Legacy", price_amount: 900000, rooms: [] }],
      moderation_history: [],
      photos: [{ id: 52, alt_text: "Foto lama", available_in_storage: false }],
    };
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 7, name: "Owner Aktif", email: "active@example.com", role: "owner", status: "active" }) };
      }
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "csrf-owner" }) };
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [facility] }) };
      if (url === "/api/owner/properties") return { ok: true, json: async () => [property] };
      if (url === "/api/owner/properties/22") return { ok: true, json: async () => property };
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    }));

    renderApp("/owner");
    await screen.findByRole("heading", { name: "Halo, Owner Aktif." });
    await user.click(await screen.findByRole("button", { name: "Kelola Kos Lama" }));

    await user.click(screen.getByRole("button", { name: "Foto" }));
    expect(await screen.findByText(/perlu diunggah ulang/)).toBeVisible();
  });

  it("creates, edits, uploads, and submits an owner listing without losing invalid input", async () => {
    const user = userEvent.setup();
    let property = {
      id: 21,
      owner_id: 7,
      name: "Kos Baru",
      description: "Dekat kampus",
      area: "Dago",
      address_text: null, contact_phone: "6281234567890", latitude: -6.88512, longitude: 107.61378,
      price_amount: 1500000,
      price_period: "month",
      status: "draft",
      facilities: [] as { id: number; name: string }[],
      room_types: [{ id: 31, name: "Standard", price_amount: 1500000, rooms: [] as { id: number; room_type_id: number; label: string; availability_status: string }[] }],
      moderation_history: [],
      photos: [] as { id: number; alt_text: string; available_in_storage: boolean }[],
    };
    let rejectCreate = true;
    let catalogRequests = 0;
    let areaRequests = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 7, name: "Owner Aktif", email: "active@example.com", role: "owner", status: "active" }) };
      }
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "csrf-owner" }) };
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [facility] }) };
      if (url === "/api/owner/area?lat=-6.891481&lng=107.610661") {
        areaRequests += 1;
        return areaRequests === 1
          ? { ok: false, status: 503, json: async () => ({}) }
          : { ok: true, status: 200, json: async () => ({ area: "Lebak Gede, Coblong" }) };
      }
      if (url === "/api/owner/facilities") {
        catalogRequests += 1;
        return catalogRequests === 1
          ? { ok: false, json: async () => ({}) }
          : { ok: true, json: async () => ({ data: [facility, parkingFacility] }) };
      }
      if (url === "/api/owner/properties" && init?.method === "POST") {
        if (rejectCreate) {
          rejectCreate = false;
          return { ok: false, json: async () => ({ detail: "Periksa kembali nama tipe kamar." }) };
        }
        const body = JSON.parse(String(init.body)) as typeof property;
        property = { ...property, name: body.name, description: body.description, area: "Lebak Gede, Coblong", latitude: body.latitude, longitude: body.longitude, facilities: [parkingFacility] };
        return { ok: true, json: async () => property };
      }
      if (url === "/api/owner/properties/21" && init?.method === "PATCH") {
        property = { ...property, ...JSON.parse(String(init.body)), contact_phone: "6281234567890" };
        return { ok: true, json: async () => property };
      }
      if (url === "/api/owner/properties") return { ok: true, json: async () => [property] };
      if (url === "/api/owner/properties/21") return { ok: true, json: async () => property };
      if (url.endsWith("/rooms") && init?.method === "POST") {
        const room = { id: 41, ...JSON.parse(String(init.body)), availability_status: "available" };
        property = { ...property, room_types: [{ ...property.room_types[0], rooms: [room] }] };
        return { ok: true, json: async () => room };
      }
      if (url.endsWith("/photos") && init?.method === "POST") {
        property = { ...property, photos: [{ id: 51, alt_text: "Kamar terang", available_in_storage: true }] };
        return { ok: true, json: async () => property.photos[0] };
      }
      if (url.endsWith("/submit-review") && init?.method === "POST") {
        property = { ...property, status: "pending_review" };
        return { ok: true, json: async () => property };
      }
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/owner");
    await screen.findByRole("heading", { name: "Halo, Owner Aktif." });
    await user.click(screen.getByRole("button", { name: "Buat listing" }));
    await user.type(screen.getByLabelText("Nama listing"), "Kos Baru");
    await user.type(screen.getByLabelText("Deskripsi"), "Dekat kampus");
    await user.clear(screen.getByLabelText("Harga tipe kamar (IDR)"));
    await user.type(screen.getByLabelText("Harga tipe kamar (IDR)"), "1500000");
    await user.type(screen.getByLabelText(/Nomor WhatsApp/), "0812-3456-7890");
    const creations = () => fetchMock.mock.calls.filter(([url, init]) => url === "/api/owner/properties" && init?.method === "POST");
    const area = screen.getByLabelText("Area");
    expect(area).toHaveAttribute("readonly");
    await user.click(screen.getByRole("button", { name: "Simpan draft" }));
    expect(screen.getByText(/Pasang pin di peta dulu/)).toBeInTheDocument();
    expect(area).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Pilih titik uji" }));
    expect(await screen.findByText(/Nama area belum dapat diambil/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Simpan draft" }));
    expect(creations()).toHaveLength(0);
    await user.click(within(area.closest(".owner-location") as HTMLElement).getByRole("button", { name: "Coba lagi" }));
    await vi.waitFor(() => expect(area).toHaveValue("Lebak Gede, Coblong"));
    expect(screen.getByText(/Pin sudah terpasang/)).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("Daftar fasilitas belum dapat dimuat.");
    await user.click(screen.getByRole("button", { name: "Coba lagi" }));
    await user.click(await screen.findByRole("checkbox", { name: "Parkir" }));
    await user.click(screen.getByRole("button", { name: "Simpan draft" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Periksa kembali nama tipe kamar.");
    expect(screen.getByRole("checkbox", { name: "Parkir" })).toBeChecked();
    expect(screen.getByLabelText("Nama listing")).toHaveValue("Kos Baru");
    expect(screen.getByLabelText("Deskripsi")).toHaveValue("Dekat kampus");

    await user.click(screen.getByRole("button", { name: "Simpan draft" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Draft listing tersimpan");
    const submitButton = screen.getByRole("button", { name: "Kirim untuk ditinjau" });
    expect(submitButton).toBeDisabled();
    const createCall = fetchMock.mock.calls.filter(([url, init]) => url === "/api/owner/properties" && init?.method === "POST").at(-1);
    expect(JSON.parse(String(createCall?.[1]?.body))).toMatchObject({ facility_ids: [parkingFacility.id], contact_phone: "0812-3456-7890", latitude: -6.891481, longitude: 107.610661 });

    await user.click(screen.getByRole("button", { name: "Info kos" }));
    await user.clear(screen.getByLabelText("Nama listing"));
    await user.type(screen.getByLabelText("Nama listing"), "Kos Baru Diedit");
    expect(screen.getByText("Ada perubahan info kos yang belum disimpan.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Simpan listing" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Perubahan listing tersimpan");

    await user.click(screen.getByRole("button", { name: /Minimal satu kamar/ }));
    await user.type(screen.getByLabelText("Nomor atau nama kamar baru"), "A-01");
    await user.click(screen.getByRole("button", { name: "Tambah kamar" }));
    expect(await screen.findByText("A-01")).toBeVisible();
    expect(submitButton).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Foto" }));

    const file = new File(["png"], "room.png", { type: "image/png" });
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => new TextEncoder().encode("png").buffer,
    });
    await user.upload(screen.getByLabelText(/Unggah foto/), file);
    expect(screen.getByRole("button", { name: "Simpan foto" })).toBeEnabled();
    await user.type(screen.getByLabelText(/Teks alternatif/), "Kamar terang");
    const photoForm = screen.getByRole("button", { name: "Simpan foto" }).closest("form") as HTMLFormElement;
    expect(
      Array.from(photoForm.elements)
        .filter((element) => element instanceof HTMLInputElement || element instanceof HTMLSelectElement)
        .filter((element) => !element.checkValidity())
        .map((element) => ({
          name: element.name,
          type: element.type,
          value: element.value,
        })),
    ).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Simpan foto" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/owner/properties/21/photos",
      expect.objectContaining({ method: "POST" }),
    ));
    expect(property.photos).toHaveLength(1);
    expect(await screen.findByText("Kamar terang")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Kirim untuk ditinjau" }));
    expect(await screen.findByText("Sedang ditinjau", { selector: ".owner-status" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/owner/properties/21/submit-review",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("keeps admin approval behind the admin route and reports successful approval", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      }
      if (url === "/api/admin/users?role=owner&status=pending_owner" && init?.method !== "POST") {
        return { ok: true, json: async () => [{ id: 9, name: "Owner Baru", email: "owner@example.com", status: "pending_owner" }] };
      }
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "csrf-admin" }) };
      if (url === "/api/admin/users/9/approve-owner") {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("X-CSRF-Token")).toBe("csrf-admin");
        return { ok: true, json: async () => ({ id: 9, name: "Owner Baru", email: "owner@example.com", role: "owner", status: "active" }) };
      }
      return { ok: true, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/admin");

    expect(await screen.findByRole("heading", { name: "Persetujuan owner" })).toBeInTheDocument();
    expect(await screen.findByText("owner@example.com")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1 pemilik menunggu keputusanmu" })).toBeInTheDocument();
    expect(document.querySelectorAll(".kos-window.is-occupied")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Setujui" }));

    expect(await screen.findByText("Owner Baru disetujui dan kini aktif.")).toHaveAttribute("role", "status");
    expect(screen.getByRole("heading", { name: "Semua pengajuan sudah ditinjau" })).toBeInTheDocument();
    expect(document.querySelectorAll(".kos-window.is-occupied")).toHaveLength(0);
    expect(screen.queryByText("owner@example.com")).not.toBeInTheDocument();
  });

  it("asks for a rejection reason in a dialog and keeps it open when rejection fails", async () => {
    let attempts = 0;
    let sentBody: unknown;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      }
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "csrf-admin" }) };
      if (url === "/api/admin/users/9/reject-owner") {
        attempts += 1;
        sentBody = JSON.parse(String(init?.body));
        return attempts === 1
          ? { ok: false, json: async () => ({}) }
          : { ok: true, json: async () => ({ id: 9, name: "Owner Baru", email: "owner@example.com", role: "owner", status: "rejected" }) };
      }
      return { ok: true, json: async () => [{ id: 9, name: "Owner Baru", email: "owner@example.com", status: "pending_owner" }] };
    }));
    const user = userEvent.setup();
    renderApp("/admin");

    await user.click(await screen.findByRole("button", { name: "Tolak" }));
    expect(attempts).toBe(0);
    await user.type(screen.getByLabelText("Alasan penolakan (opsional)"), "Data belum lengkap");
    await user.click(screen.getByRole("button", { name: "Tolak akun" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("belum dapat ditolak");
    expect(screen.getByLabelText("Alasan penolakan (opsional)")).toHaveValue("Data belum lengkap");

    await user.click(screen.getByRole("button", { name: "Tolak akun" }));
    expect(await screen.findByText(/Owner Baru ditolak/)).toBeInTheDocument();
    expect(sentBody).toEqual({ reason: "Data belum lengkap" });
    expect(screen.queryByText("owner@example.com")).not.toBeInTheDocument();
  });

  it("lets an admin open discovery from the headbar and search without being sent back", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      }
      if (url.startsWith("/api/admin/users")) return { ok: true, json: async () => [] };
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [] }) };
      return { ok: true, json: async () => ({ data: [listing], pagination: { page: 1, limit: 12, total: 1, pages: 1 } }) };
    }));
    const user = userEvent.setup();
    renderApp("/admin");

    const menu = await screen.findByRole("navigation", { name: "Menu admin" });
    expect(within(menu).getByRole("link", { name: "Persetujuan owner" })).toHaveAttribute("aria-current", "page");
    await user.click(within(screen.getByRole("banner")).getByRole("link", { name: "Jelajahi kos" }));
    expect(await screen.findByRole("heading", { name: "Rumah Rindang" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cari kos" }));
    expect(await screen.findByRole("heading", { name: "Rumah Rindang" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Menu admin" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Langsung ke hasil pencarian" }));
    expect(screen.getByRole("region", { name: /Pilihan kos/ })).toHaveFocus();
    await user.click(within(screen.getByRole("banner")).getByRole("link", { name: /Kostara/ }));
    expect(await screen.findByRole("heading", { name: "Rumah Rindang" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Menu admin" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Menu akun Admin Kostara" }));
    await user.click(screen.getByRole("link", { name: "Dashboard admin" }));
    expect(await screen.findByRole("navigation", { name: "Menu admin" })).toBeInTheDocument();
  });

  it("moderates a listing, requires a reason, and reloads after a conflict", async () => {
    const pending = {
      id: 9, owner_id: 2, name: "Kos Melati", description: "Kamar terang", area: "Dago", address_text: null, contact_phone: "6281234567890", latitude: -6.88512, longitude: 107.61378,
      price_amount: 900000, price_period: "month", status: "pending_review", is_demo: false, version: 4,
      owner: { name: "Rani", email: "rani@example.com" }, photos: [], moderation_history: [],
      facilities: [{ id: 1, name: "Wi-Fi" }],
      room_types: [{ id: 1, name: "Standard", price_amount: 900000, rooms: [{ id: 1, room_type_id: 1, label: "A1", availability_status: "available" }] }],
    };
    let current: Record<string, unknown> = pending;
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "token" }) };
      if (url.startsWith("/api/admin/users")) return { ok: true, json: async () => [] };
      if (url.startsWith("/api/admin/properties?")) return { ok: true, json: async () => ({ data: [{ ...listing, id: 9, name: "Kos Melati", owner_name: "Rani" }], pagination: { page: 1, limit: 20, total: 1, pages: 1 } }) };
      if (url === "/api/admin/properties/9") return { ok: true, json: async () => current };
      sent.push([url, JSON.parse(String(init?.body))]);
      if (sent.length === 1) {
        current = { ...pending, version: 5, name: "Kos Melati Baru" };
        return { ok: false, status: 409, json: async () => ({ detail: "Property changed since it was opened" }) };
      }
      current = { ...current, status: "needs_revision", moderation_history: [{ id: 1, action: "request_revision", from_status: "pending_review", to_status: "needs_revision", reason: "Lengkapi alamat", created_at: "2026-12-23T03:00:00Z", actor_name: "Admin Kostara" }] };
      return { ok: true, json: async () => current };
    }));
    const user = userEvent.setup();
    renderApp("/admin/listing");

    await user.click(await screen.findByRole("link", { name: "Tinjau Kos Melati" }));
    await user.click(await screen.findByRole("button", { name: "Setujui dan tayangkan" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/berubah sejak kamu membukanya/);
    expect(await screen.findByRole("heading", { name: "Kos Melati Baru" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Minta revisi" }));
    const send = screen.getByRole("button", { name: "Kirim permintaan revisi" });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText("Apa yang harus diperbaiki pemilik?"), "Lengkapi alamat");
    await user.click(send);
    expect(await screen.findByText(/dikembalikan ke pemilik untuk direvisi/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Riwayat keputusan" })).getByText("Lengkapi alamat")).toBeInTheDocument();
    expect(sent).toEqual([
      ["/api/admin/properties/9/approve", { version: 4 }],
      ["/api/admin/properties/9/request-revision", { version: 5, reason: "Lengkapi alamat" }],
    ]);
  });

  it("creates, disables, and filters accounts from the user management page", async () => {
    const owner = { id: 7, name: "Rani", email: "rani@example.com", role: "owner", status: "active", must_change_password: false, live_listings: 2 };
    const sent: unknown[] = [];
    const lists: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "token" }) };
      if (init?.method) {
        sent.push([init.method, url, init.body && JSON.parse(String(init.body))]);
        if (sent.length === 1) return { ok: false, json: async () => ({ detail: "Email already registered" }) };
        if (init.method === "POST") return { ok: true, json: async () => ({ user: { ...owner, id: 8, name: "Sari", email: "sari@example.com" }, temporary_password: "abcd-efgh-jkmn-pqrs" }) };
        return { ok: true, json: async () => ({ ...owner, status: "disabled" }) };
      }
      if (url.startsWith("/api/admin/accounts")) {
        lists.push(url);
        return { ok: true, json: async () => ({ data: [owner, { ...owner, id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", live_listings: 0 }], role_counts: { seeker: 4, owner: 1, admin: 1 }, pagination: { page: 1, limit: 20, total: 6, pages: 1 } }) };
      }
      if (url.startsWith("/api/admin/properties")) return { ok: true, json: async () => ({ data: [], pagination: { page: 1, limit: 1, total: 0, pages: 0 } }) };
      return { ok: true, json: async () => [] };
    }));
    const user = userEvent.setup();
    renderApp("/admin/users");

    expect(await screen.findByRole("link", { name: "Akunmu" })).toHaveAttribute("href", "/akun");
    expect(screen.queryByRole("button", { name: "Kelola Admin Kostara" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Buat akun" }));
    const dialog = screen.getByRole("dialog", { name: "Buat akun" });
    await user.type(within(dialog).getByLabelText("Nama"), "Sari");
    await user.type(within(dialog).getByLabelText("Email"), "sari@example.com");
    await user.click(within(dialog).getByRole("radio", { name: /Pemilik/ }));
    await user.click(within(dialog).getByRole("button", { name: "Buat akun" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Email ini sudah dipakai akun lain.");
    expect(within(dialog).getByLabelText("Nama")).toHaveValue("Sari");
    await user.click(within(dialog).getByRole("button", { name: "Buat akun" }));
    expect(await screen.findByText("abcd-efgh-jkmn-pqrs")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sudah saya catat" }));
    expect(screen.queryByText("abcd-efgh-jkmn-pqrs")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Kelola Rani" }));
    await user.click(screen.getByRole("radio", { name: /Pencari/ }));
    expect(screen.getByText("2 listing yang tayang akan hilang dari pencarian.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Nonaktifkan akun" }));
    await user.click(screen.getByRole("button", { name: "Nonaktifkan" }));
    expect(await screen.findByText("Akun Rani dinonaktifkan.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Kelola Rani" }));
    await user.click(screen.getByRole("button", { name: "Hapus akun" }));
    expect(screen.getByText(/termasuk 2 yang sedang tayang/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hapus akun" }));
    expect(await screen.findByText("Akun Rani dihapus.")).toBeInTheDocument();
    const body = { name: "Sari", email: "sari@example.com", role: "owner" };
    expect(sent).toEqual([
      ["POST", "/api/admin/accounts", body],
      ["POST", "/api/admin/accounts", body],
      ["PATCH", "/api/admin/accounts/7", { status: "disabled" }],
      ["DELETE", "/api/admin/accounts/7", undefined],
    ]);

    await user.click(screen.getByRole("link", { name: /Pemilik/ }));
    await user.type(screen.getByRole("searchbox"), "rani{Enter}");
    await vi.waitFor(() => expect(lists.at(-1)).toBe("/api/admin/accounts?q=rani&role=owner&page=1"));
  });

  it("tells the account history as sentences grouped by day", async () => {
    const event = { from_role: null, to_role: null, actor_name: "Admin Kostara", user_name: "Rani", user_email: "rani@example.com" };
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      if (url === "/api/admin/account-events?page=1") return { ok: true, json: async () => ({ data: [
        { ...event, id: 3, action: "deleted", from_role: "owner", user_name: "Akun dihapus", user_email: null, created_at: new Date().toISOString() },
        { ...event, id: 2, action: "role_changed", from_role: "seeker", to_role: "owner", created_at: "2026-01-05T05:00:00Z" },
        { ...event, id: 1, action: "owner_approved", created_at: "2026-01-05T04:00:00Z" },
      ], pagination: { page: 1, limit: 30, total: 31, pages: 2 } }) };
      if (url.startsWith("/api/admin/properties")) return { ok: true, json: async () => ({ data: [], pagination: { page: 1, limit: 1, total: 0, pages: 0 } }) };
      return { ok: true, json: async () => [] };
    }));
    renderApp("/admin/riwayat");

    const book = await screen.findByRole("region", { name: "Buku catatan akun" });
    expect((await within(book).findAllByRole("heading", { level: 3 })).map((day) => day.textContent)).toEqual(["Hari ini", "Senin, 5 Januari 2026"]);
    expect(book).toHaveTextContent("Admin Kostara menghapus sebuah akun pemilik");
    expect(book).toHaveTextContent("Admin Kostara mengganti peran Rani dari pencari menjadi pemilik");
    expect(within(book).getByRole("link", { name: "Lebih lama" })).toHaveAttribute("href", "/admin/riwayat?page=2");
  });

  it("asks for a new password before opening anything after a temporary password", async () => {
    const requested: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requested.push(url);
      if (url === "/api/users/me") return { ok: true, json: async () => ({ id: 4, name: "Rani", email: "rani@example.com", role: "owner", status: "active", must_change_password: true }) };
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "token" }) };
      return { ok: true, json: async () => url === "/api/owner/properties" ? [] : null };
    }));
    const user = userEvent.setup();
    renderApp("/owner");

    expect(await screen.findByRole("heading", { name: "Buat password baru" })).toBeInTheDocument();
    expect(requested).not.toContain("/api/owner/properties");
    await user.type(screen.getByLabelText("Password sementara"), "abcd-efgh-jkmn-pqrs");
    await user.type(screen.getByLabelText("Password baru"), "password-milik-rani");
    await user.click(screen.getByRole("button", { name: "Ganti password" }));
    expect(await screen.findByRole("heading", { name: "Listing saya" })).toBeInTheDocument();
    expect(requested).toContain("/api/owner/properties");
  });

  it("does not render a dashboard or request admin data for anonymous visitors", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/users/me") return { ok: false, status: 401, json: async () => ({}) };
      if (String(input) === "/api/auth/login") return { ok: false, status: 401, json: async () => ({ detail: "Email or password is incorrect" }) };
      return { ok: true, json: async () => [] };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp("/admin");

    expect(await screen.findByRole("heading", { name: "Masuk untuk melanjutkan" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.type(screen.getByLabelText("Password"), "salah");
    await user.click(screen.getByRole("button", { name: "Masuk" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email atau password salah.");
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/admin/users?role=owner&status=pending_owner",
      expect.anything(),
    );
  });

  it("uses the authenticated role instead of an external redirect", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: false, status: 401, json: async () => ({}) };
      if (url === "/api/facilities") return { ok: true, json: async () => ({ data: [facility] }) };
      if (url === "/api/auth/login") {
        return {
          ok: true,
          json: async () => ({
            user: { id: 8, name: "Pencari Aktif", email: "seeker@example.com", role: "seeker", status: "active" },
            csrf_token: "csrf-test",
          }),
        };
      }
      if (url === "/api/properties") {
        return { ok: true, json: async () => ({ data: [], pagination: { page: 1, limit: 12, total: 0, pages: 0 } }) };
      }
      return { ok: true, json: async () => ({}) };
    }));

    renderApp("/admin?redirect=https://evil.example");
    await user.click(await screen.findByRole("button", { name: "Masuk" }));
    await user.type(screen.getByLabelText("Email"), "seeker@example.com");
    await user.type(screen.getByLabelText("Password"), "valid-password-123");
    await user.click(screen.getAllByRole("button", { name: "Masuk" }).at(-1)!);

    expect(await screen.findByRole("heading", { name: "Cari ruang untuk tumbuh." })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Masuk untuk melanjutkan." })).not.toBeInTheDocument();
  });

  it("shows a clear error when the admin queue cannot load", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      }
      if (url === "/api/admin/users?role=owner&status=pending_owner") {
        return { ok: false, json: async () => ({ detail: "Unavailable" }) };
      }
      return { ok: true, json: async () => ({}) };
    }));

    renderApp("/admin");

    expect(await screen.findByRole("alert")).toHaveTextContent("Antrean owner belum dapat dimuat");
    expect(screen.getByRole("button", { name: "Muat ulang" })).toBeInTheDocument();
    expect(screen.queryByText("Tidak ada owner yang menunggu persetujuan.")).not.toBeInTheDocument();
  });

  it("keeps a pending owner in the queue when approval fails", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/users/me") {
        return { ok: true, json: async () => ({ id: 1, name: "Admin Kostara", email: "admin@example.com", role: "admin", status: "active" }) };
      }
      if (url === "/api/admin/users?role=owner&status=pending_owner") {
        return { ok: true, json: async () => [{ id: 9, name: "Owner Baru", email: "owner@example.com", status: "pending_owner" }] };
      }
      if (url === "/api/auth/csrf") return { ok: true, json: async () => ({ csrf_token: "csrf-admin" }) };
      if (url === "/api/admin/users/9/approve-owner") {
        return { ok: false, json: async () => ({ detail: "Approval conflict" }) };
      }
      return { ok: true, json: async () => ({}) };
    }));

    renderApp("/admin");
    await user.click(await screen.findByRole("button", { name: "Setujui" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Akun owner belum dapat disetujui");
    expect(screen.getByText("owner@example.com")).toBeInTheDocument();
    expect(screen.queryByText(/disetujui dan kini aktif/)).not.toBeInTheDocument();
  });

  it("logs out with the session CSRF token and returns to signed-out state", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/users/me") return { ok: false, status: 401, json: async () => ({}) };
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
    const accountButton = await screen.findByRole("button", { name: "Menu akun Pencari Aktif" });
    expect(screen.queryByRole("button", { name: "Saya pemilik kos" })).not.toBeInTheDocument();
    await user.click(accountButton);
    expect(screen.getByRole("link", { name: "Akun saya" })).toHaveAttribute("href", "/akun");
    expect(screen.queryByRole("link", { name: /Dashboard/ })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("link", { name: "Akun saya" })).not.toBeInTheDocument();
    expect(accountButton).toHaveFocus();
    await user.click(accountButton);
    await user.click(screen.getByRole("heading", { name: "Rumah Rindang" }));
    expect(screen.queryByRole("link", { name: "Akun saya" })).not.toBeInTheDocument();
    await user.click(accountButton);

    await user.click(screen.getByRole("button", { name: "Keluar" }));

    expect(await screen.findByRole("button", { name: "Masuk" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });
});