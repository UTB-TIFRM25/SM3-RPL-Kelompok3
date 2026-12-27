import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  const form = page.locator(".auth-content");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password").fill(password);
  await form.getByRole("button", { name: "Masuk" }).click();
}

test("admin creates an account, its owner replaces the temporary password, and admin disables then deletes it", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/users");
  await login(page, "spec040-admin-e2e@example.com", "spec040-e2e-admin-password");
  await expect(page).toHaveURL(/\/admin\/users$/);

  await page.getByRole("button", { name: "Buat akun" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nama").fill("E2E Akun Baru");
  await dialog.getByLabel("Email").fill("spec100-new-e2e@example.com");
  await dialog.getByRole("button", { name: "Buat akun" }).click();
  const temporary = await dialog.locator("code").innerText();
  await dialog.getByRole("button", { name: "Sudah saya catat" }).click();
  await expect(dialog).toHaveCount(0);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/akun");
  await login(visitor, "spec100-new-e2e@example.com", temporary);
  await expect(visitor.getByRole("heading", { name: "Buat password baru" })).toBeVisible();
  await visitor.goto("/");
  await expect(visitor.getByRole("heading", { name: "Buat password baru" })).toBeVisible();
  await visitor.getByLabel("Password sementara").fill(temporary);
  await visitor.getByLabel("Password baru", { exact: true }).fill("spec100-e2e-new-password");
  await visitor.getByRole("button", { name: "Ganti password" }).click();
  await expect(visitor.getByRole("heading", { name: "Cari ruang untuk tumbuh." })).toBeVisible();

  await page.getByRole("searchbox").fill("spec100-new");
  await page.keyboard.press("Enter");
  await expect(page.locator(".account-list li")).toHaveCount(1);
  await page.getByRole("button", { name: "Kelola E2E Akun Baru" }).click();
  await dialog.getByRole("button", { name: "Nonaktifkan akun" }).click();
  await dialog.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Akun E2E Akun Baru dinonaktifkan.")).toBeVisible();
  await visitor.goto("/akun");
  await expect(visitor.getByRole("heading", { name: "Masuk untuk melanjutkan" })).toBeVisible();

  await page.getByRole("button", { name: "Kelola E2E Akun Baru" }).click();
  await dialog.getByRole("button", { name: "Hapus akun" }).click();
  await dialog.getByRole("button", { name: "Hapus akun" }).click();
  await expect(page.getByText("Akun E2E Akun Baru dihapus.")).toBeVisible();
  await expect(page.getByText("Tidak ada akun yang cocok.")).toBeVisible();
  await page.getByRole("button", { name: /^Buka menu/ }).click();
  await page.getByRole("link", { name: "Riwayat akun" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".logbook-entry").first()).toContainText("E2E Admin menghapus sebuah akun pencari");
  await expect(page.locator(".logbook")).not.toContainText("spec100-new-e2e@example.com");
});
