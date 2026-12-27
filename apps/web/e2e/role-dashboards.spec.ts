import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  const form = page.locator(".auth-content");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password").fill(password);
  await form.getByRole("button", { name: "Masuk" }).click();
}

test("admin approval activates a pending owner dashboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/owner");
  await expect(page.getByRole("heading", { name: "Masuk untuk melanjutkan" })).toBeVisible();
  await login(page, "spec040-pending-owner-e2e@example.com", "spec040-pending-e2e-owner-password");

  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.locator(".owner-portal").getByRole("status")).toContainText("menunggu persetujuan admin");
  await expect(page.getByRole("button", { name: "Buat listing" })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.locator(".owner-portal").getByRole("status")).toContainText("menunggu persetujuan admin");

  await page.getByRole("button", { name: /^Buka menu/ }).click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator(".auth-dialog")).not.toHaveAttribute("open");
  await page.locator(".site-header .auth-link").click();
  await login(page, "spec040-admin-e2e@example.com", "spec040-e2e-admin-password");

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Persetujuan owner" })).toBeVisible();
  await expect(page.getByText("spec040-pending-owner-e2e@example.com")).toBeVisible();
  await page.getByRole("button", { name: /^Buka menu/ }).click();
  await page.getByRole("link", { name: "Jelajahi kos" }).click();
  await page.getByRole("button", { name: "E2E Admin" }).click();
  await page.getByRole("link", { name: "Dashboard admin" }).click();
  const menuButton = page.getByRole("button", { name: /^Buka menu, \d+ menunggu/ });
  await expect(page.getByRole("navigation", { name: "Menu admin" })).toHaveCount(0);
  await menuButton.click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await page.getByRole("link", { name: "Jelajahi kos" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "E2E Admin" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Keluar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(menuButton).toBeFocused();
  await page.reload();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Persetujuan owner" })).toBeVisible();
  await expect(page.getByText("spec040-pending-owner-e2e@example.com")).toBeVisible();
  const pendingOwnerRow = page.locator(".pending-owner-list li").filter({
    hasText: "spec040-pending-owner-e2e@example.com",
  });
  const approveButton = pendingOwnerRow.getByRole("button", { name: "Setujui" });
  await approveButton.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("E2E Pending Owner disetujui dan kini aktif.")).toBeVisible();
  await expect(page.getByText("spec040-pending-owner-e2e@example.com")).toHaveCount(0);

  await page.getByRole("button", { name: /^Buka menu/ }).click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator(".auth-dialog")).not.toHaveAttribute("open");
  await page.locator(".site-header .auth-link").click();
  await login(page, "spec040-pending-owner-e2e@example.com", "spec040-pending-e2e-owner-password");

  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.getByRole("heading", { name: "Halo, E2E Pending Owner." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Buat listing" })).toBeVisible();

  await page.getByRole("button", { name: /^Buka menu/ }).click();
  await page.getByRole("link", { name: "Jelajahi kos" }).click();
  await page.getByRole("button", { name: "Menu akun E2E Pending Owner" }).click();
  await expect(page.getByRole("link", { name: "Dashboard pemilik" })).toBeVisible();
  await page.getByRole("link", { name: "Langsung ke hasil pencarian" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#listing-results")).toBeFocused();
  await page.locator(".site-header .brand").click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Cari ruang untuk tumbuh." })).toBeVisible();
});

test("admin can reject an owner who edits the profile and resubmits", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  await login(page, "spec040-admin-e2e@example.com", "spec040-e2e-admin-password");

  const ownerEmail = "spec040-resubmit-owner-e2e@example.com";
  const pendingOwnerRow = page.locator(".pending-owner-list li").filter({ hasText: ownerEmail });
  await expect(page.getByLabel("Alasan penolakan (opsional)")).toHaveCount(0);
  await pendingOwnerRow.getByRole("button", { name: "Tolak" }).click();
  const rejectDialog = page.getByRole("dialog");
  await expect(rejectDialog.getByLabel("Alasan penolakan (opsional)")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(rejectDialog).toHaveCount(0);
  await expect(pendingOwnerRow).toBeVisible();
  await pendingOwnerRow.getByRole("button", { name: "Tolak" }).click();
  await rejectDialog.getByLabel("Alasan penolakan (opsional)").fill("Silakan perbarui email akun.");
  await rejectDialog.getByRole("button", { name: "Tolak akun" }).click();
  await expect(page.getByText("E2E Resubmit Owner ditolak. Owner dapat memperbaiki akun dan mengirim ulang.")).toBeVisible();
  await expect(page.getByText(ownerEmail)).toHaveCount(0);

  await page.getByRole("button", { name: /^Buka menu/ }).click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await page.locator(".site-header .auth-link").click();
  await login(page, ownerEmail, "spec040-resubmit-e2e-owner-password");
  await expect(page).toHaveURL(/\/owner$/);
  await expect(page.getByRole("alert")).toContainText("Silakan perbarui email akun.");
  const resubmitButton = page.getByRole("button", { name: "Kirim ulang pengajuan" });
  await expect(resubmitButton).toBeDisabled();

  await page.getByLabel("Nama").fill("E2E Resubmit Owner Updated");
  await page.getByLabel("Email").fill("spec040-resubmitted-owner-e2e@example.com");
  await page.getByLabel(/Password saat ini/).fill("spec040-resubmit-e2e-owner-password");
  await resubmitButton.click();
  await expect(page.getByText("Pengajuan ulang berhasil dikirim. Admin akan meninjau akun kembali.")).toBeVisible();
  await expect(page.getByText("Akun pemilik menunggu persetujuan admin. Fitur pengelolaan listing akan tersedia setelah akun disetujui.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Akun pemilik menunggu persetujuan admin. Fitur pengelolaan listing akan tersedia setelah akun disetujui.")).toBeVisible();

  await page.getByRole("button", { name: /^Buka menu/ }).click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await page.locator(".site-header .auth-link").click();
  await login(page, "spec040-admin-e2e@example.com", "spec040-e2e-admin-password");
  await expect(page.getByText("spec040-resubmitted-owner-e2e@example.com")).toBeVisible();
});
