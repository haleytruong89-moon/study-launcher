import { beforeEach, describe, expect, it, vi } from "vitest";

// PATCH /api/admin/study-apps/[id]: the per-row "Dành cho" picker on /parent/on-tap sends
// { childId } to move an app between the whole family (null) and one child.

vi.mock("server-only", () => ({}));

const APP = "11111111-1111-4111-8111-111111111111";
const KID = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

const state = vi.hoisted(() => ({ updates: [] as Record<string, unknown>[], filters: [] as string[], audit: vi.fn() }));
const db = {
  from() {
    const b = {
      update: (row: Record<string, unknown>) => (state.updates.push(row), b),
      eq: (k: string, v: unknown) => (state.filters.push(`${k}=${String(v)}`), b),
      select: () => Promise.resolve({ data: [{ id: APP }], error: null }),
    };
    return b;
  },
};

vi.mock("@/lib/admin/guard", async (orig) => ({
  ...(await orig<typeof import("@/lib/admin/guard")>()),
  requireParent: async () => ({ ok: true, ctx: { userId: "p", familyId: "f", db } }),
  isFamilyChild: async (_db: unknown, id: string) => id === KID,
  writeAudit: state.audit,
}));

const { PATCH } = await import("@/app/api/admin/study-apps/[id]/route");
const call = (body: unknown) =>
  PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id: APP }) });

beforeEach(() => {
  state.updates.length = 0;
  state.filters.length = 0;
  state.audit.mockClear();
});

describe("study app: change who it is for", () => {
  it("moves a whole-family app to one child", async () => {
    const res = await call({ childId: KID });
    expect(res.status).toBe(200);
    expect(state.updates[0]).toMatchObject({ child_id: KID });
    expect(state.updates[0]).not.toHaveProperty("active");
    expect(state.filters).toContain(`id=${APP}`);
    expect(state.audit).toHaveBeenCalledWith(expect.anything(), "study_app.update", expect.objectContaining({ child_id: KID }));
  });

  it("moves it back to the whole family with null", async () => {
    const res = await call({ childId: null });
    expect(res.status).toBe(200);
    expect(state.updates[0]).toMatchObject({ child_id: null });
  });

  it("refuses a child outside the family", async () => {
    const res = await call({ childId: OTHER });
    expect(res.status).toBe(400);
    expect(state.updates).toHaveLength(0);
  });
});
