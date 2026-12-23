import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("user registers, logs in, and logs out", async ({ page }) => {
  const email = `spec020-${randomUUID()}@example.com`;
  const password = "e2e-valid-password-123";
  const dialog = page.getByRole("dialog");

  await page.goto("/");
  await page.getByRole("button", { name: "Masuk" }).click();
  await dialog.getByRole("tab", { name: "Daftar" }).click();
  await dialog.getByLabel("Nama").fill("E2E Seeker");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Buat akun" }).click();
  await expect(dialog.getByRole("status")).toContainText("Akun berhasil dibuat");

  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Masuk" }).last().click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "E2E Seeker" })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "E2E Seeker" })).toBeVisible();
  await page.getByRole("button", { name: "E2E Seeker" }).click();
  await expect(dialog.getByRole("heading", { name: "Halo, E2E Seeker." })).toBeVisible();

  await dialog.getByRole("button", { name: "Keluar" }).click();
  await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => (await fetch("/api/users/me")).status)).toBe(401);
});
