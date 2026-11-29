import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests run against a running stack (web + API + Postgres + Redis). They create uniquely named data
 * and never use mocks. Credentials come from the environment:
 *   E2E_BASE_URL (default http://localhost:3000), E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD
 * The admin must be a super admin that already changed its initial password.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    locale: "vi-VN",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
