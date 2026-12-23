import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Masuk" }).click();
}

test("admin approval activates a pending owner dashboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/owner");
  await page.getByRole("main").getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await login(page, "spec040-pending-owner-e2e@example.com", "spec040-pending-e2e-owner-password");

  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.locator(".owner-portal").getByRole("status")).toContainText("menunggu persetujuan admin");
  await expect(page.getByRole("button", { name: "Buat listing" })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.locator(".owner-portal").getByRole("status")).toContainText("menunggu persetujuan admin");

  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator(".auth-dialog")).not.toHaveAttribute("open");
  await page.locator(".site-header .auth-link").click();
  await login(page, "spec040-admin-e2e@example.com", "spec040-e2e-admin-password");

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Persetujuan owner" })).toBeVisible();
  await expect(page.getByText("spec040-pending-owner-e2e@example.com")).toBeVisible();
  await page.getByRole("link", { name: "Jelajahi kos" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "E2E Admin" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Keluar" })).toBeFocused();
  await page.reload();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Persetujuan owner" })).toBeVisible();
  await expect(page.getByText("spec040-pending-owner-e2e@example.com")).toBeVisible();
  const approveButton = page.getByRole("button", { name: "Setujui" });
  await approveButton.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("E2E Pending Owner disetujui dan kini aktif.")).toBeVisible();
  await expect(page.getByText("spec040-pending-owner-e2e@example.com")).toHaveCount(0);

  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator(".auth-dialog")).not.toHaveAttribute("open");
  await page.locator(".site-header .auth-link").click();
  await login(page, "spec040-pending-owner-e2e@example.com", "spec040-pending-e2e-owner-password");

  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.getByRole("heading", { name: "Halo, E2E Pending Owner." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Buat listing" })).toBeVisible();
});
