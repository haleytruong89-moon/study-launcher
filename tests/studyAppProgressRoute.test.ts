import { beforeEach, describe, expect, it, vi } from "vitest";

// Đồng bộ tiến độ ôn tập (H6a): the two routes against an in-memory table that keeps the RLS of
// 0035 (own rows; parents the family) and of 0029 (which apps a person may open).

vi.mock("server-only", () => ({}));

type Row = Record<string, unknown>;
type Who = { id: string; family_id: string; role: "parent" | "child" } | null;
const state = vi.hoisted(() => ({
  me: null as { id: string; family_id: string; role: "parent" | "child" } | null,
  apps: [] as Row[],
  progress: [] as Row[],
}));

/** A tiny PostgREST-like builder: select/eq/order/limit/maybeSingle/upsert(ignoreDuplicates)/head count. */
function client(rls: boolean) {
  return {
    from(table: string) {
      const filters: [string, unknown][] = [];
      let upsertRows: Row[] | null = null;
      let head = false;
      let limit = Infinity;
      const visible = (): Row[] => {
        const me = state.me as Who;
        if (table === "study_apps") {
          return state.apps.filter((a) => !rls || (me && a.family_id === me.family_id && (me.role === "parent" || (a.active && (a.child_id == null || a.child_id === me.id)))));
        }
        return state.progress.filter((r) => !rls || (me && (r.profile_id === me.id || (me.role === "parent" && r.family_id === me.family_id))));
      };
      const run = () => {
        if (upsertRows) {
          if (rls) return { data: null, error: { message: "permission denied" } };
          const added = upsertRows.filter((n) => !state.progress.some((r) => r.profile_id === n.profile_id && r.slug === n.slug && r.event_id === n.event_id));
          state.progress.push(...added);
          return { data: added.map((r) => ({ event_id: r.event_id })), error: null };
        }
        const rows = visible().filter((r) => filters.every(([k, v]) => r[k] === v));
        if (head) return { data: null, count: rows.length, error: null };
        return { data: rows.slice(0, limit), error: null };
      };
      const b = {
        select: (_c?: string, opts?: { head?: boolean }) => ((head = !!opts?.head), b),
        eq: (k: string, v: unknown) => (filters.push([k, v]), b),
        order: () => b,
        limit: (n: number) => ((limit = n), b),
        upsert: (rows: Row[], opts: { ignoreDuplicates?: boolean }) => {
          expect(opts.ignoreDuplicates).toBe(true);
          upsertRows = rows;
          return b;
        },
        maybeSingle: () => {
          const r = run();
          return Promise.resolve({ data: (r.data as Row[] | null)?.[0] ?? null, error: r.error });
        },
        then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
      };
      return b;
    },
  };
}

vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => (state.me ? { userId: state.me.id, email: "x", profile: { ...state.me, display_name: "x", grade: null, color: null } } : null),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client(true) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => client(false) }));

const { GET, POST } = await import("@/app/api/on-tap/tien-do/[slug]/route");

const FAM = "fam-a";
const PARENT = { id: "p1", family_id: FAM, role: "parent" as const };
const KID1 = { id: "c1", family_id: FAM, role: "child" as const };
const KID2 = { id: "c2", family_id: FAM, role: "child" as const };
const SLUG = "hk1-toan-9";
const URL_ = `https://launcher.example.com/api/on-tap/tien-do/${SLUG}`;
const T = Date.now() - 60_000;

const ctx = (slug = SLUG) => ({ params: Promise.resolve({ slug }) });
const get = async (slug = SLUG) => {
  const res = await GET(new Request(URL_), ctx(slug));
  return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
};
const post = async (events: unknown[], slug = SLUG, headers: Record<string, string> = {}) => {
  const res = await POST(
    new Request(URL_, { method: "POST", headers: { "content-type": "application/json", origin: "https://launcher.example.com", ...headers }, body: JSON.stringify({ events }) }),
    ctx(slug),
  );
  return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
};
const ev = (id: string, ts: number, extra: Row = {}) => ({ id, ts, ...extra });

beforeEach(() => {
  state.me = null;
  state.progress = [];
  state.apps = [
    { family_id: FAM, child_id: null, slug: SLUG, active: true },
    { family_id: FAM, child_id: KID2.id, slug: "chi-cho-c2", active: true },
    { family_id: FAM, child_id: null, slug: "da-tat", active: false },
  ];
});

describe("signed out / app not open", () => {
  it("401 when not signed in, never cached", async () => {
    expect(await get()).toMatchObject({ status: 401, cache: "private, no-store" });
    expect((await post([ev("a", T)])).status).toBe(401);
  });
  it("404 for an app turned off, meant for another child, unknown or a bad slug", async () => {
    state.me = KID1;
    for (const slug of ["da-tat", "chi-cho-c2", "khong-co", "BAD SLUG"]) {
      expect((await get(slug)).status).toBe(404);
      expect((await post([ev("a", T)], slug)).status).toBe(404);
    }
    expect(state.progress).toHaveLength(0);
  });
  it("a parent may use an app turned off (to try it)", async () => {
    state.me = PARENT;
    expect((await post([ev("a", T)], "da-tat")).body).toEqual({ nhan: 1, moi: 1, bo: 0 });
  });
});

describe("two devices of the same child", () => {
  it("GET returns the union of both batches, once each, sorted by time", async () => {
    state.me = KID1;
    expect(await get()).toMatchObject({ status: 200, body: { slug: SLUG, events: [] } });
    // iPad in the afternoon, laptop at night, with an overlap (b, c).
    expect((await post([ev("a", T, { q: 1 }), ev("b", T + 2), ev("c", T + 3)])).body).toEqual({ nhan: 3, moi: 3, bo: 0 });
    expect((await post([ev("b", T + 2), ev("c", T + 3), ev("d", T + 1, { q: 4 })])).body).toEqual({ nhan: 3, moi: 1, bo: 0 });
    const r = await get();
    expect(r.status).toBe(200);
    expect(r.cache).toBe("private, no-store");
    expect(r.body.events).toEqual([ev("a", T, { q: 1 }), ev("d", T + 1, { q: 4 }), ev("b", T + 2), ev("c", T + 3)]);
  });
  it("drops bad events alone and says how many", async () => {
    state.me = KID1;
    const r = await post([ev("a", T), { id: "Bad", ts: T }, ev("b", 5), ev("c", T, { x: "y".repeat(3000) })]);
    expect(r.body).toEqual({ nhan: 1, moi: 1, bo: 3 });
  });
});

describe("children apart, parents read", () => {
  it("child 2 neither reads nor writes child 1's progress; the parent reads it", async () => {
    state.me = KID1;
    await post([ev("a", T), ev("b", T + 1)]);
    state.me = KID2;
    expect((await get()).body.events).toEqual([]);
    await post([ev("a", T, { mine: true })]);
    expect((await get()).body.events).toEqual([ev("a", T, { mine: true })]);
    expect(state.progress.filter((r) => r.profile_id === KID1.id)).toHaveLength(2);
    // Every row is stored under the sender's own profile and family.
    expect(state.progress.every((r) => r.family_id === FAM && (r.profile_id === KID1.id || r.profile_id === KID2.id))).toBe(true);
    // The parent's GET is the parent's own progress; the family rows are readable to them (RLS).
    state.me = PARENT;
    expect((await get()).body.events).toEqual([]);
  });
});

describe("POST guards", () => {
  beforeEach(() => {
    state.me = KID1;
  });
  it("refuses another site and a non-JSON body", async () => {
    expect((await post([ev("a", T)], SLUG, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post([ev("a", T)], SLUG, { "content-type": "text/plain" })).status).toBe(415);
    expect(state.progress).toHaveLength(0);
  });
  it("refuses more than 500 events (413) and a body without events (400)", async () => {
    const many = Array.from({ length: 501 }, (_, i) => ev(`e${i}`, T));
    expect((await post(many)).status).toBe(413);
    const res = await POST(new Request(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), ctx());
    expect(res.status).toBe(400);
  });
  it("stops at the safety cap of 5000 events per app", async () => {
    state.progress = Array.from({ length: 5000 }, (_, i) => ({ family_id: FAM, profile_id: KID1.id, slug: SLUG, event_id: `x${i}`, ts: T, ev: {} }));
    expect((await post([ev("a", T)])).status).toBe(429);
  });
});
