import { expect, test, type Page } from "@playwright/test";
import { stubMap } from "./map";

const listing = "Kostara E2E Moderasi";

async function login(page: Page, path: string, email: string, password: string) {
  await page.goto(path);
  const form = page.locator(".auth-content");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password").fill(password);
  await form.getByRole("button", { name: "Masuk" }).click();
}

async function isPublic(page: Page) {
  return page.evaluate(async (name) => {
    const response = await fetch("/api/properties");
    return ((await response.json()) as { data: { name: string }[] }).data.some((item) => item.name === name);
  }, listing);
}

test("admin publishes, takes down, and rejects a listing while the owner sees why", async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage();
  const admin = await (await browser.newContext()).newPage();
  await login(owner, "/owner", "spec050-owner-e2e@example.com", "spec050-e2e-owner-password");
  await expect(owner.getByRole("button", { name: "Buat listing" })).toBeVisible();
  await owner.evaluate(async (name) => {
    const { csrf_token } = await (await fetch("/api/auth/csrf")).json();
    const send = async (path: string, body?: unknown) => {
      const response = await fetch(`/api/owner/properties${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf_token },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return response.json();
    };
    const facilities = (await (await fetch("/api/owner/facilities")).json()).data;
    const created = await send("", {
      name, description: "Kamar terang", contact_phone: "0812-3456-7890", latitude: -6.90512, longitude: 107.61378, price_period: "month",
      room_types: [{ name: "Standard", price_amount: 1200000 }], facility_ids: [facilities[0].id],
    });
    await send(`/${created.id}/rooms`, { room_type_id: created.room_types[0].id, label: "M-01" });
    await send(`/${created.id}/submit-review`);
  }, listing);

  await login(admin, "/admin/listing", "spec040-admin-e2e@example.com", "spec040-e2e-admin-password");
  await admin.getByRole("link", { name: /Tinjau listing/ }).click();
  expect(await isPublic(admin)).toBe(false);
  await admin.getByRole("link", { name: `Tinjau ${listing}` }).click();
  await admin.getByRole("button", { name: "Setujui dan tayangkan" }).click();
  await expect(admin.getByRole("status")).toContainText("sudah tayang");
  expect(await isPublic(admin)).toBe(true);

  const visitor = await (await browser.newContext()).newPage();
  await stubMap(visitor);
  await visitor.goto("/");
  await visitor.route("**/api/areas?q=dago", (route) => route.fulfill({
    json: { data: [{ name: "Dago", detail: "Bandung, Jawa Barat", lat: -6.905, lng: 107.613 }] },
  }));
  await visitor.getByLabel("Area", { exact: true }).fill("dago");
  await visitor.getByRole("option", { name: /Dago/ }).click();
  await expect(visitor.locator(".near-search .location-pin")).toBeVisible();
  await expect(visitor.getByText("3 km dari Dago")).toBeVisible();
  await visitor.locator(".near-search canvas").click();
  await expect(visitor).toHaveURL(/lat=-6\.905&lng=107\.613&radius_km=3&sort=distance/);
  await expect(visitor.getByText("kurang dari 0,5 km")).toBeVisible();
  await visitor.getByRole("button", { name: listing }).click();
  await expect(visitor.getByText(/Masuk untuk melihat titik persisnya/)).toBeVisible();
  await expect(visitor.locator(".dialog-location .location-pin")).toHaveCount(0);
  await visitor.getByRole("button", { name: "Masuk untuk menghubungi" }).click();
  await visitor.getByLabel("Email").fill("spec050-owner-e2e@example.com");
  await visitor.getByLabel("Password").fill("spec050-e2e-owner-password");
  await visitor.locator(".auth-submit").click();
  await expect(visitor.getByRole("link", { name: "Tanya lewat WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/6281234567890\?text=/,
  );
  await expect(visitor.locator(".dialog-location .location-pin")).toBeVisible();
  await expect(visitor).toHaveURL(/\/\?lat=/);

  await admin.getByRole("button", { name: "Turunkan listing" }).click();
  const dialog = admin.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Turunkan listing" })).toBeDisabled();
  await dialog.getByLabel("Apa yang harus diperbaiki pemilik?").fill("Harga tidak sesuai");
  await dialog.getByRole("button", { name: "Turunkan listing" }).click();
  await expect(admin.getByRole("status")).toContainText("untuk direvisi");
  expect(await isPublic(admin)).toBe(false);

  await owner.reload();
  await expect(owner.getByText("Harga tidak sesuai")).toBeVisible();
  await owner.getByRole("button", { name: `Kelola ${listing}` }).click();
  await owner.getByRole("button", { name: "Kirim untuk ditinjau" }).click();
  await expect(owner.locator(".owner-status")).toHaveText("Sedang ditinjau");

  await admin.reload();
  await admin.getByRole("button", { name: "Tolak listing" }).click();
  await dialog.getByLabel("Apa yang harus diperbaiki pemilik?").fill("Foto milik orang lain");
  await dialog.getByRole("button", { name: "Tolak listing" }).click();
  await expect(admin.locator(".dash-hero .owner-status")).toHaveText("Ditolak");
  await owner.reload();
  await expect(owner.getByText("Foto milik orang lain")).toBeVisible();
  expect(await isPublic(owner)).toBe(false);
});
