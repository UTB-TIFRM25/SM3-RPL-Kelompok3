import { expect, test } from "@playwright/test";

test("owner creates, edits, uploads, repairs validation, and submits a listing", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Masuk" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill("spec030-owner-e2e@example.com");
  await dialog.getByLabel("Password").fill("spec030-e2e-owner-password");
  await dialog.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.getByRole("heading", { name: "Halo, E2E Owner." })).toBeVisible();
  await expect(page.locator(".auth-dialog .owner-workspace")).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.getByRole("heading", { name: "Halo, E2E Owner." })).toBeVisible();
  await expect(page.getByText(/Belum ada listing/)).toBeVisible();

  await page.getByRole("button", { name: "Buat listing" }).click();
  await page.getByLabel("Nama listing").fill("Kostara E2E Draft");
  await page.getByLabel("Deskripsi").fill("Draft untuk alur owner browser.");
  await page.getByLabel("Area").fill("Dago");
  await page.getByLabel("Harga tipe kamar (IDR)").fill("1450000");
  await page.getByRole("button", { name: "Simpan listing" }).click();
  await expect(page.getByRole("status")).toContainText("Draft listing tersimpan");

  await page.getByLabel("Nama listing").fill("Kostara E2E Edited");
  await page.getByRole("button", { name: "Simpan listing" }).click();
  await expect(page.getByRole("status")).toContainText("Perubahan listing tersimpan");

  await page.getByLabel(/Unggah foto/).setInputFiles({
    name: "room.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEUlEQVR4nGNkaGCAACYGGAAACTwAhPqAFNAAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByLabel(/Teks alternatif/).fill("Kamar contoh");
  await page.getByRole("button", { name: "Simpan foto" }).click();
  await expect(page.getByRole("status")).toContainText("Foto tersimpan secara privat");
  await expect(page.getByText("Kamar contoh")).toBeVisible();

  await page.getByRole("button", { name: "Kirim untuk ditinjau" }).click();
  await expect(page.getByRole("alert")).toContainText("at least one reconciled room");
  await expect(page.getByLabel("Nama listing")).toHaveValue("Kostara E2E Edited");
  await expect(page.getByLabel("Deskripsi")).toHaveValue("Draft untuk alur owner browser.");

  await page.getByLabel("Tipe kamar unit").selectOption({ label: "Standard" });
  await page.getByLabel("Label kamar").fill("E2E-01");
  await page.getByRole("button", { name: "Tambah kamar" }).click();
  await expect(page.getByText("E2E-01")).toBeVisible();
  await page.getByRole("button", { name: "Kirim untuk ditinjau" }).click();
  await expect(page.getByRole("alert")).toContainText("at least one facility");
  await page.getByRole("checkbox", { name: "Dapur bersama" }).check();
  await page.getByRole("button", { name: "Simpan listing" }).click();
  await expect(page.getByRole("status")).toContainText("Perubahan listing tersimpan");
  await page.reload();
  await page.getByRole("button", { name: "Kelola" }).click();
  await expect(page.getByRole("checkbox", { name: "Dapur bersama" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Wi-Fi" })).not.toBeChecked();
  await page.getByRole("button", { name: "Kirim untuk ditinjau" }).click();
  await expect(page.getByText("pending review", { exact: true })).toBeVisible();

  const publicListings = await page.evaluate(async () => {
    const response = await fetch("/api/properties");
    return (await response.json()) as { data: { name: string }[] };
  });
  expect(publicListings.data.some((item) => item.name === "Kostara E2E Edited")).toBe(false);
});
