import { expect, test } from "@playwright/test";

const API_BASE = "http://127.0.0.1:5000";
const ADMIN_KEY = process.env.ADMIN_API_KEY || "admin123";

function futureDate(offsetDays) {
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

async function apiPost(request, path, data, headers = {}) {
  const res = await request.post(`${API_BASE}${path}`, { data, headers });
  const json = await res.json().catch(() => ({}));
  return { status: res.status(), data: json };
}

async function apiPut(request, path, data, headers = {}) {
  const res = await request.put(`${API_BASE}${path}`, { data, headers });
  const json = await res.json().catch(() => ({}));
  return { status: res.status(), data: json };
}

async function apiGet(request, path, headers = {}) {
  const res = await request.get(`${API_BASE}${path}`, { headers });
  const json = await res.json().catch(() => ({}));
  return { status: res.status(), data: json };
}

test.describe("Multi-Context Full QA Suite", () => {
  test("multi-user ranking, lifecycle, double-booking, notifications, sorting, and responsiveness", async ({ browser, request }) => {
    test.setTimeout(120_000);
    const runId = Date.now();
    const qaCity = `QACity${runId}`;
    const slotDay = futureDate(5);
    const extraDays = [futureDate(6), futureDate(7), futureDate(8), futureDate(9), futureDate(10)];

    // Isolated browser contexts for real concurrent user simulation
    const customerACtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const customerBCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const providerACtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    const pageCustA = await customerACtx.newPage();
    const pageCustB = await customerBCtx.newPage();
    const pageProvA = await providerACtx.newPage();
    const pageAdmin = await adminCtx.newPage();

    const consoleErrors = [];
    for (const p of [pageCustA, pageCustB, pageProvA, pageAdmin]) {
      p.on("console", (msg) => {
        if (msg.type() === "error") {
          const text = msg.text();
          // Ignore intentional 401/409 negative tests triggered during UI flows
          if (!text.includes("status of 401") && !text.includes("status of 409")) {
            consoleErrors.push(text);
          }
        }
      });
    }

    try {
      // 1. Register Customer A & Customer B (Customer A via UI, Customer B via API)
      const emailCustA = `qa_custa_${runId}@example.com`;
      const emailCustB = `qa_custb_${runId}@example.com`;
      await pageCustA.goto("/customer/register");
      await pageCustA.fill("#cust-reg-name", "QA Customer A");
      await pageCustA.fill("#cust-reg-email", emailCustA);
      await pageCustA.fill("#cust-reg-city", qaCity);
      await pageCustA.fill("#cust-reg-pw", "Password123!");
      await pageCustA.fill("#cust-reg-confirm", "Password123!");
      await pageCustA.click("button[type='submit']");
      await pageCustA.waitForURL("**/services");

      const loginCustA = await apiPost(request, "/api/auth/login", { email: emailCustA, password: "Password123!" });
      expect(loginCustA.status).toBe(200);
      const tokenCustA = loginCustA.data.token;

      // Duplicate email registration rejected
      const dupRes = await apiPost(request, "/api/auth/register", {
        name: "Dup",
        email: emailCustA,
        password: "Password123!",
        role: "customer"
      });
      expect(dupRes.status).toBe(409);

      const regCustB = await apiPost(request, "/api/auth/register", {
        name: "QA Customer B",
        email: emailCustB,
        password: "Password123!",
        role: "customer",
        city: qaCity
      });
      expect(regCustB.status).toBe(201);
      const tokenCustB = regCustB.data.token;

      // 2. Register Providers A, B, C (Electricians) + Rejected Provider D + Unrated Provider E
      const makeSlots = () => [
        { date: slotDay, startTime: "09:00", endTime: "11:00", isAvailable: true },
        { date: slotDay, startTime: "11:30", endTime: "13:30", isAvailable: true },
        { date: slotDay, startTime: "15:00", endTime: "17:00", isAvailable: true },
        ...extraDays.map((d) => ({ date: d, startTime: "09:00", endTime: "11:00", isAvailable: true }))
      ];

      const regProvA = await apiPost(request, "/api/auth/register", {
        name: `QA Provider A ${runId}`,
        email: `qa_prova_${runId}@example.com`,
        password: "Password123!",
        role: "provider",
        providerDetails: {
          category: "Electrician",
          location: qaCity,
          hourlyRate: 350,
          services: ["Wiring", "Fan Repair"],
          availability: makeSlots()
        }
      });
      const regProvB = await apiPost(request, "/api/auth/register", {
        name: `QA Provider B ${runId}`,
        email: `qa_provb_${runId}@example.com`,
        password: "Password123!",
        role: "provider",
        providerDetails: {
          category: "Electrician",
          location: qaCity,
          hourlyRate: 400,
          services: ["Wiring", "Switchboard"],
          availability: makeSlots()
        }
      });
      const regProvC = await apiPost(request, "/api/auth/register", {
        name: `QA Provider C ${runId}`,
        email: `qa_provc_${runId}@example.com`,
        password: "Password123!",
        role: "provider",
        providerDetails: {
          category: "Electrician",
          location: qaCity,
          hourlyRate: 300,
          services: ["MCB Repair", "Wiring"],
          availability: makeSlots()
        }
      });
      const regProvD = await apiPost(request, "/api/auth/register", {
        name: `QA Rejected D ${runId}`,
        email: `qa_provd_${runId}@example.com`,
        password: "Password123!",
        role: "provider",
        providerDetails: {
          category: "Plumber",
          location: qaCity,
          hourlyRate: 500,
          availability: makeSlots()
        }
      });
      const regProvE = await apiPost(request, "/api/auth/register", {
        name: `QA Unrated E ${runId}`,
        email: `qa_prove_${runId}@example.com`,
        password: "Password123!",
        role: "provider",
        providerDetails: {
          category: "Electrician",
          location: qaCity,
          hourlyRate: 250,
          availability: makeSlots()
        }
      });

      for (const r of [regProvA, regProvB, regProvC, regProvD, regProvE]) {
        expect(r.status).toBe(201);
        expect(r.data.provider.verificationStatus).toBe("pending");
      }

      // Pending providers MUST be hidden from public search
      const hiddenCheck = await apiGet(request, `/api/providers?location=${encodeURIComponent(qaCity)}`);
      expect(hiddenCheck.data.length).toBe(0);

      // 3. Admin workflow: bad key rejected, valid login via UI, approve A/B/C/E, reject D
      await pageAdmin.goto("/admin");
      await pageAdmin.getByRole("button", { name: /Migration Option/i }).click();
      await pageAdmin.fill("#legacy-admin-key", "wrong-key-check");
      await pageAdmin.getByRole("button", { name: /Verify Migration Key/i }).click();
      await expect(pageAdmin.locator(".form-error")).toBeVisible();

      await pageAdmin.fill("#legacy-admin-key", ADMIN_KEY);
      await pageAdmin.getByRole("button", { name: /Verify Migration Key/i }).click();
      await expect(pageAdmin.getByRole("heading", { name: /Admin Control Center/i })).toBeVisible();
      await expect(pageAdmin.getByText(/Registered Customers/i)).toBeVisible();
      await pageAdmin.screenshot({ path: "test-results/qa-admin-dashboard.png" });

      for (const prov of [regProvA, regProvB, regProvC, regProvE]) {
        const res = await apiPut(
          request,
          `/api/admin/providers/${prov.data.provider._id}/verification`,
          { status: "approved" },
          { "x-admin-key": ADMIN_KEY }
        );
        expect(res.status).toBe(200);
      }
      const rejectD = await apiPut(
        request,
        `/api/admin/providers/${regProvD.data.provider._id}/verification`,
        { status: "rejected", reason: "Incomplete documents" },
        { "x-admin-key": ADMIN_KEY }
      );
      expect(rejectD.status).toBe(200);

      // Rejected provider D remains hidden from public search
      const afterApproveSearch = await apiGet(request, `/api/providers?location=${encodeURIComponent(qaCity)}`);
      expect(afterApproveSearch.data.length).toBe(4);
      expect(afterApproveSearch.data.some((p) => p._id === regProvD.data.provider._id)).toBe(false);

      // 4. Complete Booking Lifecycle via UI (Customer A -> Provider A -> Customer A)
      await pageProvA.goto("/provider/login");
      await pageProvA.fill("#prov-login-email", `qa_prova_${runId}@example.com`);
      await pageProvA.fill("#prov-login-pw", "Password123!");
      await pageProvA.click("button[type='submit']");
      await pageProvA.waitForURL("**/provider-dashboard");
      await expect(pageProvA.getByText(/APPROVED/i)).toBeVisible();

      await pageCustA.goto(`/provider/${regProvA.data.provider._id}`);
      await pageCustA.locator(".availability-slot.is-open").first().click();
      await pageCustA.locator("form.booking-form button[type='submit']").click();
      await expect(pageCustA.getByText(/Booking request submitted/i)).toBeVisible();

      // Customer B cannot double-book the exact same slot
      const doubleBook = await apiPost(
        request,
        "/api/bookings",
        {
          providerId: regProvA.data.provider._id,
          service: "Wiring",
          date: slotDay,
          startTime: "09:00",
          endTime: "11:00"
        },
        { Authorization: `Bearer ${tokenCustB}` }
      );
      expect(doubleBook.status).toBe(409);

      // Provider A confirms & completes booking via UI
      await pageProvA.reload();
      await pageProvA.getByRole("tab", { name: /Bookings/i }).click();
      await pageProvA.getByRole("button", { name: "Accept Request" }).first().click();
      await expect(pageProvA.getByRole("button", { name: "Mark Completed" }).first()).toBeVisible();
      await pageProvA.getByRole("button", { name: "Mark Completed" }).first().click();
      await expect(pageProvA.getByText("completed").first()).toBeVisible();
      await pageProvA.getByRole("tab", { name: /Overview & Analytics/i }).click();
      await expect(pageProvA.getByText(/Estimated Earnings/i)).toBeVisible();
      await pageProvA.evaluate(() => window.scrollTo(0, 0));
      await pageProvA.screenshot({ path: "test-results/qa-provider-dashboard.png" });

      // Customer A submits 5-star review via UI
      await pageCustA.goto("/bookings");
      await expect(pageCustA.getByText(/Total Bookings/i)).toBeVisible();
      await pageCustA.getByRole("button", { name: "Write Review" }).first().click();
      await pageCustA.fill("textarea[placeholder*='How was timeliness']", "Punctual and neat wiring work!");
      await pageCustA.getByRole("button", { name: "Publish Review" }).click();
      await expect(pageCustA.getByText(/Review Submitted/i)).toBeVisible();
      await pageCustA.reload();
      await expect(pageCustA.getByText(/Review Submitted/i)).toBeVisible();
      await pageCustA.screenshot({ path: "test-results/qa-customer-bookings.png" });

      // Check notifications for BOTH Customer A & Provider A
      const custNotifs = await apiGet(request, "/api/notifications", { Authorization: `Bearer ${tokenCustA}` });
      const provNotifs = await apiGet(request, "/api/notifications", { Authorization: `Bearer ${regProvA.data.token}` });
      expect(custNotifs.data.some((n) => n.type === "BOOKING_REQUESTED")).toBe(true);
      expect(custNotifs.data.some((n) => n.type === "BOOKING_CONFIRMED")).toBe(true);
      expect(custNotifs.data.some((n) => n.type === "BOOKING_COMPLETED")).toBe(true);
      expect(custNotifs.data.some((n) => n.type === "REVIEW_REMINDER")).toBe(true);
      expect(provNotifs.data.some((n) => n.type === "NEW_BOOKING")).toBe(true);
      expect(provNotifs.data.some((n) => n.type === "NEW_REVIEW")).toBe(true);

      // 5. Seed Exact Ranking Dataset: A = [5,5,4,5,5] (4.8), B = [4,4,4,4,4] (4.0), C = [5,5,5,5,5] (5.0), E = unrated
      const addCompletedAndReview = async (provObj, ratingsList, custTok) => {
        for (let i = 0; i < ratingsList.length; i++) {
          const d = extraDays[i];
          const bk = await apiPost(
            request,
            "/api/bookings",
            { providerId: provObj.data.provider._id, service: "Wiring", date: d, startTime: "09:00", endTime: "11:00" },
            { Authorization: `Bearer ${custTok}` }
          );
          expect(bk.status).toBe(201);
          await apiPut(
            request,
            `/api/bookings/${bk.data.booking._id}/status`,
            { status: "confirmed" },
            { Authorization: `Bearer ${provObj.data.token}` }
          );
          await apiPut(
            request,
            `/api/bookings/${bk.data.booking._id}/status`,
            { status: "completed" },
            { Authorization: `Bearer ${provObj.data.token}` }
          );
          const rv = await apiPost(
            request,
            `/api/providers/${provObj.data.provider._id}/reviews`,
            { bookingId: bk.data.booking._id, rating: ratingsList[i], comment: `QA Rating ${ratingsList[i]}` },
            { Authorization: `Bearer ${custTok}` }
          );
          expect(rv.status).toBe(201);
        }
      };

      // A already has one 5-star review above, so add [5,4,5,5] -> [5,5,4,5,5] = 4.8 average
      await addCompletedAndReview(regProvA, [5, 4, 5, 5], tokenCustB);
      // B gets [4,4,4,4,4] = 4.0 average
      await addCompletedAndReview(regProvB, [4, 4, 4, 4, 4], tokenCustB);
      // C gets [5,5,5,5,5] = 5.0 average
      await addCompletedAndReview(regProvC, [5, 5, 5, 5, 5], tokenCustB);

      // Verify exact default ranking order (C: 5.0 -> A: 4.8 -> B: 4.0 -> E: unrated)
      const ranked = await apiGet(request, `/api/providers?category=${encodeURIComponent("  electrician  ")}&location=${encodeURIComponent(qaCity)}&sort=rating_desc`);
      expect(ranked.data.map((p) => p._id)).toEqual([
        regProvC.data.provider._id,
        regProvA.data.provider._id,
        regProvB.data.provider._id,
        regProvE.data.provider._id
      ]);
      expect(ranked.data[0].averageRating).toBeCloseTo(5.0, 2);
      expect(ranked.data[0].isTopRated).toBe(true);
      expect(ranked.data[1].averageRating).toBeCloseTo(4.8, 2);
      expect(ranked.data[1].isTopRated).toBe(true);
      expect(ranked.data[2].averageRating).toBeCloseTo(4.0, 2);
      expect(ranked.data[2].isTopRated).toBe(false);
      expect(ranked.data[3].reviewCount).toBe(0);

      // Verify all sort options cleanly
      const byPriceAsc = await apiGet(request, `/api/providers?location=${encodeURIComponent(qaCity)}&sort=price_asc`);
      expect(byPriceAsc.data.map((p) => p.hourlyRate)).toEqual([250, 300, 350, 400]);

      const byPriceDesc = await apiGet(request, `/api/providers?location=${encodeURIComponent(qaCity)}&sort=price_desc`);
      expect(byPriceDesc.data.map((p) => p.hourlyRate)).toEqual([400, 350, 300, 250]);

      const byNameAsc = await apiGet(request, `/api/providers?location=${encodeURIComponent(qaCity)}&sort=name_asc`);
      expect(byNameAsc.data[0].name).toContain("QA Provider A");

      // UI Verification on ServicesPage: Top Rated badge + "No reviews yet" + exact order persisted
      await pageCustB.goto(`/services?location=${encodeURIComponent(qaCity)}`);
      const cardTitles = pageCustB.locator(".provider-card h3");
      await expect(cardTitles.nth(0)).toContainText("QA Provider C");
      await expect(cardTitles.nth(1)).toContainText("QA Provider A");
      await expect(cardTitles.nth(2)).toContainText("QA Provider B");
      await expect(cardTitles.nth(3)).toContainText("QA Unrated E");
      await expect(pageCustB.locator(".provider-card").nth(0).getByText("Top Rated")).toBeVisible();
      await expect(pageCustB.locator(".provider-card").nth(3).getByText("No reviews yet")).toBeVisible();
      await pageCustB.screenshot({ path: "test-results/qa-ranking-services.png", fullPage: true });

      // 6. Cancellation & Slot Release + Reschedule Notification
      const bkCancel = await apiPost(
        request,
        "/api/bookings",
        { providerId: regProvE.data.provider._id, service: "Electrician", date: slotDay, startTime: "11:30", endTime: "13:30" },
        { Authorization: `Bearer ${tokenCustA}` }
      );
      expect(bkCancel.status).toBe(201);
      const cancelOk = await apiPut(
        request,
        `/api/bookings/${bkCancel.data.booking._id}/status`,
        { status: "cancelled", reason: "Change of plan" },
        { Authorization: `Bearer ${tokenCustA}` }
      );
      expect(cancelOk.status).toBe(200);

      // Customer B can rebook released slot and reschedule -> triggers BOOKING_RESCHEDULED for Provider E
      const rebooked = await apiPost(
        request,
        "/api/bookings",
        { providerId: regProvE.data.provider._id, service: "Electrician", date: slotDay, startTime: "11:30", endTime: "13:30" },
        { Authorization: `Bearer ${tokenCustB}` }
      );
      expect(rebooked.status).toBe(201);
      const reschedOk = await apiPut(
        request,
        `/api/bookings/${rebooked.data.booking._id}`,
        { date: slotDay, startTime: "15:00", endTime: "17:00" },
        { Authorization: `Bearer ${tokenCustB}` }
      );
      expect(reschedOk.status).toBe(200);
      const provENotifs = await apiGet(request, "/api/notifications", { Authorization: `Bearer ${regProvE.data.token}` });
      expect(provENotifs.data.some((n) => n.type === "BOOKING_CANCELLED")).toBe(true);
      expect(provENotifs.data.some((n) => n.type === "BOOKING_RESCHEDULED")).toBe(true);

      // 7. Responsiveness Check: Desktop (1280), Tablet (768), Mobile (360)
      for (const vp of [{ width: 1280, height: 800 }, { width: 768, height: 1024 }, { width: 360, height: 740 }]) {
        await pageCustB.setViewportSize(vp);
        const overflow = await pageCustB.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        expect(overflow).toBe(false);
      }

      expect(consoleErrors).toEqual([]);
    } finally {
      await customerACtx.close();
      await customerBCtx.close();
      await providerACtx.close();
      await adminCtx.close();
    }
  });
});
