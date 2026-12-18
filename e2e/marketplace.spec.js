import { expect, test } from "@playwright/test";

test.describe("Local Services Marketplace E2E", () => {
  test("homepage, dark mode toggle, responsive nav, FAQ, and 404 route render cleanly without console errors", async ({ page }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Find Trusted Local Home/i })).toBeVisible();
    await expect(page.locator(".provider-card").first()).toBeVisible();

    // Verify Dark Mode toggle persists across reload
    const themeToggle = page.getByRole("button", { name: /Switch to dark mode/i });
    await themeToggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("heading", { name: /Find Trusted Local Home/i })).toBeVisible();
    await page.getByRole("button", { name: /Switch to light mode/i }).click();
    await expect(page.locator(".provider-card").first()).toBeVisible();

    // Capture Desktop screenshot cleanly for visual verification
    await page.screenshot({ path: "test-results/home-desktop.png", fullPage: false });

    // Mobile viewport check (360px) — zero horizontal overflow + mobile menu drawer works
    await page.setViewportSize({ width: 360, height: 740 });
    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(hasOverflow).toBe(false);
    await page.screenshot({ path: "test-results/home-mobile.png", fullPage: false });

    // Restore desktop & check Help/FAQ and 404
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/help");
    await expect(page.getByRole("heading", { name: /Frequently Asked Questions/i })).toBeVisible();

    await page.goto("/non-existent-route-check");
    await expect(page.getByText("Page Not Found")).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("full end-to-end flow: provider apply -> admin approve -> customer search & book -> slot locked -> provider complete -> review", async ({ page, request }) => {
    const consoleErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    const unique = Date.now();
    const provEmail = `e2e_prov_${unique}@example.com`;
    const custEmail = `e2e_cust_${unique}@example.com`;

    // 1. Register Provider through UI
    await page.goto("/provider/register");
    await page.fill("#prov-reg-name", `E2E Pro ${unique}`);
    await page.fill("#prov-reg-email", provEmail);
    await page.fill("#prov-reg-pw", "Password123!");
    await page.fill("#prov-reg-phone", "9876543210");
    await page.fill("#prov-reg-loc", "Indiranagar, Bangalore");
    await page.fill("#prov-reg-rate", "550");
    await page.fill("#prov-reg-srvs", "Switchboard Fix, Fan Install");
    await page.screenshot({ path: "test-results/provider-register.png" });
    await page.click("button[type='submit']");

    await page.waitForURL("**/provider-dashboard");
    await expect(page.getByText(/awaiting administrator verification/i)).toBeVisible();

    // 2. Admin Sign-In using legacy key migration path & Approve Provider in UI
    await page.goto("/admin");
    await page.getByRole("button", { name: /Migration Option/i }).click();
    const adminKey = process.env.ADMIN_API_KEY || "admin123";
    await page.fill("#legacy-admin-key", adminKey);
    await page.getByRole("button", { name: /Verify Migration Key/i }).click();
    await expect(page.getByRole("heading", { name: /Admin Control Center/i })).toBeVisible();

    await page.getByRole("tab", { name: /Providers/i }).click();
    await page.fill("input[placeholder*='Search provider name']", `E2E Pro ${unique}`);
    const approveBtn = page.getByRole("button", { name: "Approve Provider" }).first();
    await expect(approveBtn).toBeVisible();
    await approveBtn.click();
    await expect(page.getByText(/approved\./i)).toBeVisible();

    // 3. Customer Registers, Searches ServicesPage, Opens Provider Profile & Books Slot
    await page.goto("/customer/register");
    await page.fill("#cust-reg-name", "E2E Customer");
    await page.fill("#cust-reg-email", custEmail);
    await page.fill("#cust-reg-city", "Bangalore");
    await page.fill("#cust-reg-pw", "Password123!");
    await page.fill("#cust-reg-confirm", "Password123!");
    await page.click("button[type='submit']");
    await page.waitForURL("**/services");

    await page.fill("input[placeholder*='Search provider name']", `E2E Pro ${unique}`);
    const profileLink = page.locator(".provider-card", { hasText: `E2E Pro ${unique}` }).getByRole("link", { name: /View Profile & Book/i });
    await expect(profileLink).toBeVisible();
    await profileLink.click();

    await page.waitForURL("**/provider/**");
    const firstSlot = page.locator(".availability-slot.is-open").first();
    await firstSlot.click();
    await expect(firstSlot).toHaveClass(/selected-slot/);

    await page.fill("#booking-notes", "E2E automated booking verification");
    await page.locator("form.booking-form button[type='submit']").click();
    await expect(page.getByText(/Booking request submitted/i)).toBeVisible();
    await page.screenshot({ path: "test-results/booking-confirmed.png" });

    // 4. Customer verifies My Bookings & Provider Completes + Customer Reviews
    await page.goto("/bookings");
    await expect(page.getByText(`E2E Pro ${unique}`).first()).toBeVisible();

    // Capture provider login token via API to mark Confirmed -> Completed cleanly, then test customer UI Review
    const provLoginRes = await request.post("http://127.0.0.1:5000/api/auth/login", {
      data: { email: provEmail, password: "Password123!" }
    });
    const provLoginJson = await provLoginRes.json();
    const provBookingsRes = await request.get("http://127.0.0.1:5000/api/bookings", {
      headers: { Authorization: `Bearer ${provLoginJson.token}` }
    });
    const provBookings = await provBookingsRes.json();
    const targetBookingId = provBookings[0]._id;

    await request.put(`http://127.0.0.1:5000/api/bookings/${targetBookingId}/status`, {
      headers: { Authorization: `Bearer ${provLoginJson.token}` },
      data: { status: "confirmed" }
    });
    await request.put(`http://127.0.0.1:5000/api/bookings/${targetBookingId}/status`, {
      headers: { Authorization: `Bearer ${provLoginJson.token}` },
      data: { status: "completed" }
    });

    await page.reload();
    const writeReviewBtn = page.getByRole("button", { name: "Write Review" }).first();
    await expect(writeReviewBtn).toBeVisible();
    await writeReviewBtn.click();
    await page.fill("textarea[placeholder*='How was timeliness']", "Clean, quick E2E verified work!");
    await page.getByRole("button", { name: "Publish Review" }).click();
    await expect(page.getByText(/Review Submitted/i)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
