import { loadChildren, requireParentPage } from "@/lib/admin/page";
import { storedAvatar } from "@/lib/avatar";
import { parsePics, type AvatarPics } from "@/lib/avatarPics";
import { voiceFor } from "@/lib/binhYen/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { localDate } from "@/lib/time";
import { AddChildForm } from "../add-child-form";
import { ChildAvatar } from "../child-avatar";
import { ChildEdit } from "../child-edit";
import { ParentHeader } from "../parent-header";
import { TrustSwitch } from "../trust-switch";

export const dynamic = "force-dynamic";

/** "Các con": name, grade, colour, password (moved here from the old Tổng quan). */
export default async function ChildrenPage() {
  const { db, me } = await requireParentPage();
  const children = await loadChildren(db);
  // Whether a PIN is set (the hash column is server-only; only a yes/no leaves the server).
  // The ids come from the parent's own session (RLS), so only this family's children.
  const pinSet = new Set<string>();
  const remembered = new Map<string, number>();
  if (children.length > 0) {
    const { data: devices } = await createAdminClient()
      .from("pin_devices")
      .select("child_id")
      .in(
        "child_id",
        children.map((c) => c.id),
      )
      .is("revoked_at", null);
    for (const d of devices ?? []) remembered.set(d.child_id as string, (remembered.get(d.child_id as string) ?? 0) + 1);
    const { data } = await createAdminClient()
      .from("profiles")
      .select("id")
      .in(
        "id",
        children.map((c) => c.id),
      )
      .not("pin_hash", "is", null);
    for (const r of data ?? []) pinSet.add(r.id as string);
  }
  // R3b: each child's character (parent's own session, RLS: this family). Before 0011 / 0012
  // a column does not exist yet: show the default character.
  const looks = new Map<string, { avatar: unknown; pics: unknown }>();
  const withPics = await db.from("profiles").select("id, avatar, avatar_pics").eq("role", "child");
  const rows = withPics.error ? (await db.from("profiles").select("id, avatar").eq("role", "child")).data : withPics.data;
  for (const r of (rows ?? []) as { id: string; avatar?: unknown; avatar_pics?: unknown }[]) looks.set(r.id, { avatar: r.avatar ?? null, pics: r.avatar_pics ?? null });
  const lookOf = (c: { id: string; grade: number | null }, familyId: string) => {
    const { avatar, mine } = storedAvatar(looks.get(c.id)?.avatar, voiceFor(c.grade));
    const pics: AvatarPics = parsePics(looks.get(c.id)?.pics, familyId, c.id);
    return { look: avatar, mine, pics };
  };

  // Khóa / Tin tưởng per child (parent's own session, RLS: this family only).
  const { data: trustRows } = await db.from("trust_state").select("child_id, mode, since");
  const trust = new Map((trustRows ?? []).map((r) => [r.child_id as string, { mode: r.mode === "trust" ? ("trust" as const) : ("lock" as const), since: r.since as string }]));
  const dm = (iso: string) => {
    const d = localDate(new Date(iso));
    return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  };

  return (
    <>
      <ParentHeader title="Các con" current="/parent/children" />
      <main className="mx-auto flex max-w-lg lg:max-w-3xl lg:px-8 flex-col gap-8 px-4 py-6">
        <section aria-labelledby="ch-list" className="flex flex-col gap-3">
          <h2 id="ch-list" className="text-lg font-semibold">
            Tài khoản của con
          </h2>
          {children.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {children.map((c) => (
                <li key={c.id} className="rounded-xl border border-ink/10 bg-white px-4 py-2">
                  <details>
                    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
                      <span aria-hidden className="size-3 rounded-full" style={{ background: c.color ?? "#999" }} />
                      <span className="font-medium">{c.display_name}</span>
                      {c.grade ? <span className="text-sm text-ink/60">lớp {c.grade}</span> : null}
                      {trust.get(c.id)?.mode === "trust" ? <span className="rounded-full bg-[#E3EEEA] px-2 py-0.5 text-xs font-bold text-accent">Tin tưởng</span> : null}
                      <span className="ml-auto text-sm font-semibold text-accent">Sửa</span>
                    </summary>
                    <ChildEdit child={{ id: c.id, displayName: c.display_name, grade: c.grade, color: c.color }} pinSet={pinSet.has(c.id)} remembered={remembered.get(c.id) ?? 0} />
                    <ChildAvatar childId={c.id} name={c.display_name} {...lookOf(c, me.profile.family_id)} />
                    <div className="pb-3">
                      <TrustSwitch
                        childId={c.id}
                        name={c.display_name}
                        mode={trust.get(c.id)?.mode ?? "lock"}
                        since={trust.has(c.id) ? dm(trust.get(c.id)?.since ?? "") : null}
                      />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink/70">Chưa có tài khoản con nào.</p>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Thêm tài khoản con</h2>
          <AddChildForm />
        </section>
      </main>
    </>
  );
}
