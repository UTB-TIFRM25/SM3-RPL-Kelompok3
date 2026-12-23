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
  await expect(dialog.getByRole("heading", { name: "Halo, E2E Owner." })).toBeVisible();
  await expect(dialog.getByText("Belum ada listing.")).toBeVisible();

  await dialog.getByRole("button", { name: "Buat listing" }).click();
  await dialog.getByLabel("Nama listing").fill("Kostara E2E Draft");
  await dialog.getByLabel("Deskripsi").fill("Draft untuk alur owner browser.");
  await dialog.getByLabel("Area").fill("Dago");
  await dialog.getByLabel("Harga tipe kamar (IDR)").fill("1450000");
  await dialog.getByRole("button", { name: "Simpan listing" }).click();
  await expect(dialog.getByRole("status")).toContainText("Draft listing tersimpan");

  await dialog.getByLabel("Nama listing").fill("Kostara E2E Edited");
  await dialog.getByRole("button", { name: "Simpan listing" }).click();
  await expect(dialog.getByRole("status")).toContainText("Perubahan listing tersimpan");

  await dialog.getByLabel(/Unggah foto/).setInputFiles({
    name: "room.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEUlEQVR4nGNkaGCAACYGGAAACTwAhPqAFNAAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await dialog.getByLabel(/Teks alternatif/).fill("Kamar contoh");
  await dialog.getByRole("button", { name: "Simpan foto" }).click();
  await expect(dialog.getByRole("status")).toContainText("Foto tersimpan secara privat");
  await expect(dialog.getByText("Kamar contoh")).toBeVisible();

  await dialog.getByRole("button", { name: "Kirim untuk ditinjau" }).click();
  await expect(dialog.getByRole("alert")).toContainText("at least one reconciled room");
  await expect(dialog.getByLabel("Nama listing")).toHaveValue("Kostara E2E Edited");
  await expect(dialog.getByLabel("Deskripsi")).toHaveValue("Draft untuk alur owner browser.");

  await dialog.getByLabel("Tipe kamar unit").selectOption({ label: "Standard" });
  await dialog.getByLabel("Label kamar").fill("E2E-01");
  await dialog.getByRole("button", { name: "Tambah kamar" }).click();
  await expect(dialog.getByText("E2E-01")).toBeVisible();
  await dialog.getByRole("button", { name: "Kirim untuk ditinjau" }).click();
  await expect(dialog.getByText("pending review", { exact: true })).toBeVisible();

  const publicListings = await page.evaluate(async () => {
    const response = await fetch("/api/properties");
    return (await response.json()) as { data: { name: string }[] };
  });
  expect(publicListings.data.some((item) => item.name === "Kostara E2E Edited")).toBe(false);
});
