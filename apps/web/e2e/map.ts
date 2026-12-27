import type { Page } from "@playwright/test";

/** Serves an empty map, so the tests do not need the internet. */
export async function stubMap(page: Page) {
  await page.route("https://tiles.openfreemap.org/**", (route) => route.fulfill({
    headers: { "Access-Control-Allow-Origin": "*" },
    json: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#e9eee4" } }] },
  }));
}
