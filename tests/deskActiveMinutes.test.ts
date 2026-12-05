import { describe, expect, it } from "vitest";
import { activeMinutes, IDLE_GRACE_MINUTES, type Ping } from "@/lib/desk/activeMinutes";

const t0 = Date.parse("2026-12-05T09:00:00Z");
const iso = (minute: number, second = 0) => new Date(t0 + minute * 60_000 + second * 1000).toISOString();
/** One ping per minute for `n` minutes, the child typing in each of them. */
const working = (n: number): Ping[] => Array.from({ length: n }, (_, m) => ({ at: iso(m, 30), lastInputAt: iso(m, 10) }));

describe("activeMinutes", () => {
  it("counts one minute per minute with a ping", () => {
    expect(activeMinutes(working(30))).toBe(30);
  });
  it("counts a minute once even with several pings in it", () => {
    expect(activeMinutes([...working(3), { at: iso(1, 50), lastInputAt: iso(1, 45) }])).toBe(3);
  });
  it("keeps counting up to 5 minutes without input (thinking), then stops", () => {
    expect(IDLE_GRACE_MINUTES).toBe(5);
    const lastInput = iso(0, 0);
    const pings = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => ({ at: iso(m, 0), lastInputAt: lastInput }));
    expect(activeMinutes(pings)).toBe(6); // minutes 0..5 count, 6 and 7 do not
  });
  it("is capped at twice the estimate", () => {
    expect(activeMinutes(working(40), 10)).toBe(20);
  });
  it("is capped at 180 minutes without an estimate", () => {
    expect(activeMinutes(working(200))).toBe(180);
    expect(activeMinutes(working(200), 0)).toBe(180);
  });
  it("skips broken pings (bad time, input after the ping)", () => {
    expect(activeMinutes([{ at: "nope", lastInputAt: iso(0) }, { at: iso(1), lastInputAt: iso(2) }])).toBe(0);
  });
});
