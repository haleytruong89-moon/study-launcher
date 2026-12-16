/**
 * Writes docs/ho-so/HO_SO_NHAN_VAT.md, the parents' reading copy of Hồ sơ nhân vật.
 * Run: node_modules/.bin/esbuild scripts/ho-so-doc.ts --bundle --platform=node --alias:@=. --outfile=/tmp/ho-so-doc.cjs && node /tmp/ho-so-doc.cjs
 * tests/hoSo.test.ts checks every string of lib/hoSo/figures.ts appears in the doc.
 */
import { writeFileSync } from "node:fs";
import { MOODS, SHELVES, SHELF_ORDER } from "@/lib/hoSo/figures";
import { FIGURE_ORDER, HO_SO_START } from "@/lib/hoSo/schedule";

export const HO_SO_DOC = "docs/ho-so/HO_SO_NHAN_VAT.md";

function render(): string {
  let out = "# Hồ sơ nhân vật — bản đọc cho bố mẹ\n\n";
  out += "> Sinh từ `lib/hoSo/figures.ts` bằng `scripts/ho-so-doc.ts`; sửa chữ ở file `.ts` rồi sinh lại. Bố mẹ đã duyệt nội dung ngày 16/12/2026.\n";
  out += `> Mỗi ngày mở 1 chuyện, bắt đầu ${HO_SO_START.split("-").reverse().join("/")}; mỗi nhân vật 3 ngày liền. Ngày chưa xem thì chuyện vẫn chờ. Không điểm, không chuỗi ngày. Tranh: \`public/ho-so/<key>.svg\` (vẽ cho app, không dùng ảnh thật).\n\n`;
  out += "## Lịch 90 ngày\n\n| Ngày | Nhân vật | Kệ |\n|---|---|---|\n";
  FIGURE_ORDER.forEach((f, i) => (out += `| ${i * 3 + 1}–${i * 3 + 3} | ${f.name} | ${SHELVES[f.shelf].name} |\n`));
  for (const sh of SHELF_ORDER) {
    out += `\n## ${SHELVES[sh].emoji} ${SHELVES[sh].name}\n`;
    for (const f of FIGURE_ORDER.filter((x) => x.shelf === sh)) {
      out += `\n### ${f.name} (\`${f.key}\`)\n\n${f.life ? `${f.life} · ` : ""}${f.role}\n\n`;
      f.facts.forEach((x, i) => (out += `${i + 1}. **${x.title}** [${MOODS[x.mood]}] — ${x.story}\n   - Bí kíp cho con: ${x.tip}\n   - Nguồn: ${x.source}\n`));
    }
  }
  return out;
}

writeFileSync(HO_SO_DOC, render());
