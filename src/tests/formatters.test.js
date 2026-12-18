import { describe, expect, it } from "vitest";
import {
  calculateServiceEstimate,
  formatCurrency,
  formatDateDisplay,
  getSlotDurationHours,
  isSlotPastIST
} from "../utils/formatters";

describe("Frontend formatters and estimation helpers", () => {
  it("formats INR currency cleanly", () => {
    expect(formatCurrency(650)).toBe("₹650");
    expect(formatCurrency(0)).toBe("₹0");
  });

  it("computes duration in hours between HH:MM boundaries", () => {
    expect(getSlotDurationHours("09:00", "11:30")).toBe(2.5);
    expect(getSlotDurationHours("14:00", "16:00")).toBe(2);
  });

  it("uses fixed servicePrice when matched and hourly fallback otherwise", () => {
    const flat = calculateServiceEstimate({
      service: "Pipe Leak Repair",
      hourlyRate: 400,
      servicePrices: [{ name: "pipe leak repair", price: 650 }],
      startTime: "09:00",
      endTime: "11:00"
    });
    expect(flat).toBe(650);

    const hourly = calculateServiceEstimate({
      service: "General Inspection",
      hourlyRate: 400,
      servicePrices: [{ name: "Tap Repair", price: 250 }],
      startTime: "09:00",
      endTime: "11:00"
    });
    expect(hourly).toBe(800);
  });

  it("detects past vs future dates accurately", () => {
    expect(isSlotPastIST("2020-01-01", "09:00")).toBe(true);
    expect(isSlotPastIST("2099-12-31", "09:00")).toBe(false);
  });

  it("formats ISO dates into readable Indian locale labels", () => {
    expect(formatDateDisplay("2026-12-25")).toContain("2026");
  });
});
