import { describe, expect, it } from "vitest";
import { isRealDate, validateTripDates } from "@/lib/trip-dates";

const TODAY = "2026-12-13";

describe("S-7: trip dates must be real dates within a sane window", () => {
  it("accepts a normal range", () => {
    expect(validateTripDates("2026-12-14", "2026-12-16", TODAY)).toBeNull();
  });

  it("accepts a single-day trip", () => {
    expect(validateTripDates("2026-12-14", "2026-12-14", TODAY)).toBeNull();
  });

  it("rejects a date that does not exist", () => {
    const err = validateTripDates("2026-02-31", "2026-03-02", TODAY);
    expect(err).toHaveProperty("start_date");
    expect(isRealDate("2026-02-31")).toBe(false);
  });

  it("rejects a start date in the past", () => {
    const err = validateTripDates("2026-12-01", "2026-12-02", TODAY);
    expect(err).toHaveProperty("start_date");
  });

  it("rejects an end before the start", () => {
    const err = validateTripDates("2026-12-16", "2026-12-14", TODAY);
    expect(err).toHaveProperty("end_date");
  });

  it("rejects a trip longer than 30 days", () => {
    const err = validateTripDates("2026-12-14", "2027-02-14", TODAY);
    expect(err).toHaveProperty("end_date");
  });

  it("accepts exactly 30 days", () => {
    expect(validateTripDates("2026-12-14", "2027-01-13", TODAY)).toBeNull();
  });
});
