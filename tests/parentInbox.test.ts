import { describe, expect, it } from "vitest";
import { isWaitingPhoto, photoDayLabel, photoSince, PHOTO_DAYS } from "@/lib/parent/inbox";

const run = (o: Partial<{ local_date: string; done_at: string | null; proof_paths: string[] | null; parent_verdict: string | null }> = {}) => ({
  local_date: "2026-12-14",
  done_at: "2026-12-14T11:00:00Z",
  proof_paths: ["fam/kid/a.jpg"],
  parent_verdict: null,
  ...o,
});

describe("Duyệt › Ảnh chờ xem (batch 2, 13/12/2026)", () => {
  it("reaches today and yesterday only", () => {
    expect(PHOTO_DAYS).toBe(2);
    expect(photoSince("2026-12-14")).toBe("2026-12-13");
    expect(photoSince("2027-01-01")).toBe("2026-12-31");
  });
  it("waits: finished, has a photo, not marked yet, recent", () => {
    expect(isWaitingPhoto(run(), "2026-12-13")).toBe(true);
    expect(isWaitingPhoto(run({ local_date: "2026-12-13" }), "2026-12-13")).toBe(true);
  });
  it("does not wait: marked, no photo, not finished, too old", () => {
    expect(isWaitingPhoto(run({ parent_verdict: "ok" }), "2026-12-13")).toBe(false);
    expect(isWaitingPhoto(run({ parent_verdict: "not_ok" }), "2026-12-13")).toBe(false);
    expect(isWaitingPhoto(run({ proof_paths: [] }), "2026-12-13")).toBe(false);
    expect(isWaitingPhoto(run({ proof_paths: null }), "2026-12-13")).toBe(false);
    expect(isWaitingPhoto(run({ done_at: null }), "2026-12-13")).toBe(false);
    expect(isWaitingPhoto(run({ local_date: "2026-12-12" }), "2026-12-13")).toBe(false);
  });
  it("labels the day beside the child's name", () => {
    expect(photoDayLabel("2026-12-14", "2026-12-14")).toBeNull();
    expect(photoDayLabel("2026-12-13", "2026-12-14")).toBe("hôm qua");
    expect(photoDayLabel("2026-12-10", "2026-12-14")).toBe("10/12");
  });
});
