/**
 * Lịch Hôm nay của cả nhà: what the parents see before a plan file is saved ("xem trước"), and the
 * rows the server then hands to public.plan_import (SQL 0038). PURE: the caller loads the family's
 * children, study apps, extra classes and existing items.
 *
 * Rules (letter of Xưởng 14/12, parent decision 14/12):
 * - an item whose id exists already is UPDATED, its status is never touched ("xong" survives);
 * - a slug the family has no study app for: the item stays, without an open button (warning);
 * - a gia_su / online row that falls on an extra class of the same child (Lịch học) shows once,
 *   the Launcher's copy wins (info);
 * - overlapping times are only reported: the Launcher never re-arranges a plan.
 */
import { isoWeekday } from "@/lib/time";
import type { ExtraClass } from "@/lib/schedule/rules";
import type { PlanFile, PlanItem, PlanKind, PlanPattern } from "./file";

export interface PreviewInput {
  file: PlanFile;
  /** key of the file → child profile id (saved choice, or what the parent picked on this screen). */
  keyMap: Readonly<Record<string, string | undefined>>;
  childNames: ReadonlyMap<string, string>;
  /** Active study apps: child id → slugs that child may open (family-wide apps included). */
  slugsByChild: ReadonlyMap<string, ReadonlySet<string>>;
  extras: readonly ExtraClass[];
  /** Items already saved, by item id. */
  existing: ReadonlyMap<string, { status: string }>;
}

export type WarningLevel = "error" | "warn" | "info";
export interface PlanWarning {
  level: WarningLevel;
  title: string;
  detail: string;
}

export interface PlanPreview {
  fromDate: string;
  toDate: string;
  itemCount: number;
  newCount: number;
  updatedCount: number;
  keptDoneCount: number;
  repeatCount: number;
  weekCount: number;
  mistakeCount: number;
  childKeys: string[];
  unmappedKeys: string[];
  warnings: PlanWarning[];
  /** False while a key has no child: nothing can be saved yet. */
  canSave: boolean;
}

export interface ImportPayload {
  meta: { source: string; file_created_at: string | null; from_date: string; to_date: string; mistakes: unknown[] };
  patterns: Record<string, unknown>[];
  items: Record<string, unknown>[];
}

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const overlaps = (a: { starts: string; ends: string }, b: { starts: string; ends: string }) =>
  toMin(a.starts) < toMin(b.ends) && toMin(b.starts) < toMin(a.ends);
const DAY = ["", "T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const MAX_LINES = 6;

/** The extra class (Lịch học) a gia_su / online row repeats, if any: same child, weekday, overlapping time. */
export function extraTwin(
  row: { kind: PlanKind; starts: string; ends: string },
  childId: string,
  weekday: number,
  extras: readonly ExtraClass[],
): { extra: ExtraClass; start: string; end: string } | null {
  if (row.kind !== "gia_su" && row.kind !== "online") return null;
  for (const e of extras) {
    if (!e.active || e.childId !== childId) continue;
    for (const s of e.sessions) if (s.day === weekday && overlaps(row, { starts: s.start, ends: s.end })) return { extra: e, start: s.start, end: s.end };
  }
  return null;
}

/** A repeat row applies on `date` (weekday and its own tu/den). */
export function repeatOn(p: Pick<PlanPattern, "weekday" | "validFrom" | "validUntil">, date: string): boolean {
  return p.weekday === isoWeekday(date) && (!p.validFrom || p.validFrom <= date) && (!p.validUntil || date <= p.validUntil);
}

function linesOf(lines: string[]): string {
  return lines.length <= MAX_LINES ? lines.join(" · ") : `${lines.slice(0, MAX_LINES).join(" · ")} · và ${lines.length - MAX_LINES} chỗ khác`;
}

export function buildPreview(input: PreviewInput): PlanPreview {
  const { file, keyMap, childNames, slugsByChild, extras, existing } = input;
  const keys = [...new Set([...file.items.map((i) => i.childKey), ...file.patterns.map((p) => p.childKey)])].sort();
  const unmappedKeys = keys.filter((k) => !keyMap[k] || !childNames.has(keyMap[k]!));
  const name = (key: string) => childNames.get(keyMap[key] ?? "") ?? key;
  const warnings: PlanWarning[] = [];

  if (unmappedKeys.length) {
    warnings.push({ level: "error", title: `Chưa chọn con cho mã ${unmappedKeys.join(", ")}`, detail: "Chọn con ở trên để ghi được tệp." });
  }

  // Unknown study apps, grouped by slug.
  const missing = new Map<string, number>();
  for (const row of [...file.items, ...file.patterns]) {
    if (!row.slug) continue;
    const child = keyMap[row.childKey];
    if (child && slugsByChild.get(child)?.has(row.slug)) continue;
    missing.set(row.slug, (missing.get(row.slug) ?? 0) + 1);
  }
  for (const [slug, n] of missing) {
    warnings.push({ level: "warn", title: `Gói không có: ${slug} (${n} mục)`, detail: "Mục vẫn hiện nhưng không có nút mở. Tải gói ở App ôn tập rồi nhập lại tệp." });
  }

  const outside = file.items.filter((i) => i.date < file.fromDate || i.date > file.toDate);
  if (outside.length) {
    warnings.push({ level: "warn", title: `${outside.length} mục nằm ngoài ${dm(file.fromDate)} – ${dm(file.toDate)}`, detail: "Vẫn ghi, nhưng nên nhờ Xưởng kiểm lại ngày." });
  }

  // Same child, same time: dated items with each other, with the file's repeat rows, with Lịch học.
  const twins: string[] = [];
  const clashes: string[] = [];
  const repeats = file.patterns.filter((p) => p.pattern === "repeat");
  for (const p of repeats) {
    const child = keyMap[p.childKey];
    const twin = child ? extraTwin(p, child, p.weekday, extras) : null;
    if (twin) twins.push(`${name(p.childKey)} ${DAY[p.weekday]} ${p.starts} ${twin.extra.subject}`);
  }
  const byChildDate = new Map<string, PlanItem[]>();
  for (const i of file.items) {
    const k = `${i.childKey}|${i.date}`;
    byChildDate.set(k, [...(byChildDate.get(k) ?? []), i]);
  }
  for (const list of byChildDate.values()) {
    const sorted = [...list].sort((a, b) => toMin(a.starts) - toMin(b.starts));
    const first = sorted[0];
    if (!first) continue;
    const { childKey, date } = first;
    const child = keyMap[childKey];
    const wd = isoWeekday(date);
    sorted.forEach((x, a) => {
      for (const y of sorted.slice(a + 1)) if (overlaps(x, y)) clashes.push(`${name(childKey)} ${dm(date)} ${x.starts}–${x.ends} với ${y.starts}–${y.ends}`);
    });
    for (const it of sorted) {
      const twin = child ? extraTwin(it, child, wd, extras) : null;
      if (twin) {
        twins.push(`${name(childKey)} ${dm(date)} ${it.starts} ${twin.extra.subject}`);
        continue;
      }
      for (const r of repeats) {
        if (r.childKey === childKey && repeatOn(r, date) && overlaps(it, r) && !(child && extraTwin(r, child, wd, extras))) {
          clashes.push(`${name(childKey)} ${dm(date)} ${it.starts}–${it.ends} với ${r.content || "lịch lặp"} ${r.starts}–${r.ends}`);
        }
      }
      if (!child) continue;
      for (const e of extras) {
        if (!e.active || e.childId !== child) continue;
        for (const s of e.sessions) {
          if (s.day === wd && overlaps(it, { starts: s.start, ends: s.end })) clashes.push(`${name(childKey)} ${dm(date)} ${it.starts}–${it.ends} với học thêm ${e.subject} ${s.start}–${s.end}`);
        }
      }
    }
  }
  if (clashes.length) {
    warnings.push({ level: "warn", title: `Chồng giờ: ${clashes.length} chỗ`, detail: `${linesOf(clashes)}. Launcher không tự xếp lại, nhờ Xưởng sửa nếu cần.` });
  }
  if (twins.length) {
    warnings.push({ level: "info", title: `Đã có trong Lịch học: ${twins.length} buổi`, detail: `${linesOf(twins)}. Hiện một lần, giữ bản của Lịch học.` });
  }

  let newCount = 0;
  let keptDoneCount = 0;
  for (const i of file.items) {
    const old = existing.get(i.itemId);
    if (!old) newCount++;
    else if (old.status === "xong") keptDoneCount++;
  }
  if (keptDoneCount) {
    warnings.push({ level: "info", title: `${keptDoneCount} mục đã "xong" giữ nguyên`, detail: "Chỉ nội dung, giờ và đích được cập nhật." });
  }

  return {
    fromDate: file.fromDate,
    toDate: file.toDate,
    itemCount: file.items.length,
    newCount,
    updatedCount: file.items.length - newCount,
    keptDoneCount,
    repeatCount: repeats.length,
    weekCount: file.patterns.length - repeats.length,
    mistakeCount: file.mistakes.length,
    childKeys: keys,
    unmappedKeys,
    warnings,
    canSave: unmappedKeys.length === 0,
  };
}

/** The rows for public.plan_import. Call only when buildPreview(...).canSave. */
export function buildImportPayload(input: Pick<PreviewInput, "file" | "keyMap" | "slugsByChild">): ImportPayload {
  const { file, keyMap, slugsByChild } = input;
  const child = (key: string) => {
    const id = keyMap[key];
    if (!id) throw new Error(`unmapped child key ${key}`);
    return id;
  };
  const slugFor = (key: string, slug: string | null) => (slug && slugsByChild.get(child(key))?.has(slug) ? slug : null);
  const goal = (g: { text: string | null; questions: number | null }) => {
    const out: Record<string, unknown> = {};
    if (g.text) out.text = g.text;
    if (g.questions !== null) out.questions = g.questions;
    return out;
  };
  return {
    meta: {
      source: file.source,
      file_created_at: file.createdAt && !Number.isNaN(Date.parse(file.createdAt)) ? file.createdAt : null,
      from_date: file.fromDate,
      to_date: file.toDate,
      mistakes: file.mistakes.map((m) => ({ id: m.id, child_id: m.childKey ? (keyMap[m.childKey] ?? null) : null, subject: m.subject, name: m.name, kind: m.kind })),
    },
    patterns: file.patterns.map((p) => ({
      child_id: child(p.childKey),
      pattern: p.pattern,
      pattern_key: p.patternKey,
      weekday: p.weekday,
      shift: p.shift,
      starts: p.starts,
      ends: p.ends,
      kind: p.kind,
      subject: p.subject,
      content: p.content,
      goal: goal(p.goal),
      slug: slugFor(p.childKey, p.slug),
      owner: p.owner,
      can_yield: p.canYield,
      valid_from: p.validFrom,
      valid_until: p.validUntil,
    })),
    items: file.items.map((i) => ({
      item_id: i.itemId,
      child_id: child(i.childKey),
      local_date: i.date,
      shift: i.shift,
      starts: i.starts,
      ends: i.ends,
      kind: i.kind,
      subject: i.subject,
      content: i.content,
      goal: goal(i.goal),
      slug: slugFor(i.childKey, i.slug),
      owner: i.owner,
      can_yield: i.canYield,
      required: i.required,
    })),
  };
}
