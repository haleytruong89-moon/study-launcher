"use client";

import { useState } from "react";
import { MOODS, MOOD_ORDER, SHELVES, SHELF_ORDER, FIGURES, findFigure, type Fact, type Figure, type Mood } from "@/lib/hoSo/figures";
import { openFacts, shelfFigures, todayFact, type OpenFact } from "@/lib/hoSo/schedule";

/**
 * Hồ sơ nhân vật (16/12/2026), for the detective voice: one true story a day from the shelf
 * of 30 people and characters (lib/hoSo). Fact first, no guessing, no points, no streak; a
 * day not looked at is not lost. The day is the server's (s.localDate); nothing is stored.
 */

const WOOD = "#B98A5A";
const WOOD_EDGE = "#8B5E34";

function Portrait({ figure, size }: { figure: Figure; size: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small static drawings from /public
    <img src={`/ho-so/${figure.key}.svg`} alt="" width={size} height={Math.round(size * 1.2)} className="block rounded-lg" style={{ width: size, height: Math.round(size * 1.2) }} />
  );
}

function FactBody({ fact, color }: { fact: Fact; color: string }) {
  return (
    <>
      <p className="text-[15px] leading-relaxed">{fact.story}</p>
      <p className="rounded-xl px-3 py-2 text-[15px]" style={{ background: `${color}14` }}>
        <span className="font-semibold">Bí kíp cho con:</span> {fact.tip}
      </p>
      <p className="text-xs text-ink/60">Nguồn: {fact.source}</p>
    </>
  );
}

/** Hôm nay: today's story. */
export function HoSoToday({ localDate, color, onOpen }: { localDate: string; color: string; onOpen: () => void }) {
  const t = todayFact(localDate);
  const fact = t.figure.facts[t.index];
  return (
    <section aria-labelledby="hs-today" className="flex flex-col gap-3 rounded-[20px] bg-white p-4" style={{ boxShadow: "0 6px 18px rgba(28,31,29,0.08)" }}>
      <h2 id="hs-today" className="text-lg font-bold">
        🔍 Hồ sơ hôm nay
      </h2>
      <div className="flex items-start gap-3">
        <div className="shrink-0 rounded-xl p-1" style={{ background: WOOD, boxShadow: `inset 0 0 0 3px ${WOOD_EDGE}` }}>
          <Portrait figure={t.figure} size={84} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-bold">{t.figure.name}</p>
          <p className="text-sm text-ink/70">
            {t.figure.life ? `${t.figure.life} · ` : ""}
            {t.figure.role}
          </p>
          <p className="text-xs font-semibold" style={{ color }}>
            Điều {t.index + 1}/3 · {SHELVES[t.figure.shelf].name}
          </p>
        </div>
      </div>
      <h3 className="text-base font-bold">{fact.title}</h3>
      <FactBody fact={fact} color={color} />
      <button type="button" onClick={onOpen} className="min-h-11 self-start rounded-xl border-2 px-4 text-sm font-semibold" style={{ borderColor: color, color }}>
        Mở kệ hồ sơ →
      </button>
    </section>
  );
}

/** Tab Tuần: the wooden shelf, 3 tiers; a figure opens its stories; a mood shows the stories for it. */
export function HoSoShelf({ localDate, color }: { localDate: string; color: string }) {
  const onShelf = shelfFigures(localDate);
  const open = openFacts(localDate);
  const [picked, setPicked] = useState<string | null>(() => todayFact(localDate).figure.key);
  const [mood, setMood] = useState<Mood | null>(null);
  const figure = picked ? findFigure(picked) : undefined;
  const openOf = (key: string) => onShelf.find((x) => x.figure.key === key)?.open ?? 0;
  const byMood: OpenFact[] = mood ? open.filter((o) => o.figure.facts[o.index].mood === mood).reverse() : [];
  return (
    <section aria-labelledby="hs-shelf" className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-4">
      <div className="flex flex-col gap-1">
        <h2 id="hs-shelf" className="text-lg font-bold">
          🗄️ Kệ hồ sơ nhân vật
        </h2>
        <p className="text-sm text-ink/70">Mỗi ngày một câu chuyện thật. Cứ 3 ngày có thêm một người lên kệ. Hôm nào chưa xem thì chuyện vẫn chờ con.</p>
      </div>

      <div role="group" aria-label="Hôm nay con thấy" className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-ink/70">Hôm nay con thấy:</span>
        {MOOD_ORDER.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mood === m}
            onClick={() => setMood(mood === m ? null : m)}
            className="min-h-11 rounded-full border px-3 text-sm font-semibold"
            style={mood === m ? { background: color, borderColor: color, color: "#fff" } : { borderColor: "rgba(28,31,29,0.2)" }}
          >
            {MOODS[m]}
          </button>
        ))}
      </div>

      {mood && (
        <div role="region" aria-label={`Chuyện cho lúc ${MOODS[mood].toLowerCase()}`} className="flex flex-col gap-3">
          {byMood.length === 0 ? (
            <p className="text-sm text-ink/70">Chưa có chuyện nào trên kệ cho lúc này. Vài hôm nữa sẽ có.</p>
          ) : (
            byMood.map((o) => (
              <article key={`${o.figure.key}-${o.index}`} className="flex flex-col gap-2 rounded-xl border border-ink/10 p-3">
                <div className="flex items-center gap-2">
                  <Portrait figure={o.figure} size={40} />
                  <div>
                    <h3 className="font-bold">{o.figure.facts[o.index].title}</h3>
                    <p className="text-xs text-ink/60">{o.figure.name}</p>
                  </div>
                </div>
                <FactBody fact={o.figure.facts[o.index]} color={color} />
              </article>
            ))
          )}
        </div>
      )}

      {SHELF_ORDER.map((sh) => {
        const here = onShelf.filter((x) => x.figure.shelf === sh);
        const total = FIGURES.filter((f) => f.shelf === sh).length;
        return (
          <div key={sh} className="flex flex-col gap-1">
            <p className="text-sm font-semibold">
              {SHELVES[sh].emoji} {SHELVES[sh].name} <span className="font-normal text-ink/60">· {here.length}/{total}</span>
            </p>
            <ul aria-label={`Tầng ${SHELVES[sh].name}`} className="flex min-h-[112px] items-end gap-2 overflow-x-auto rounded-lg px-2 pt-2" style={{ background: "#F3E7D6", borderBottom: `10px solid ${WOOD}`, boxShadow: `0 3px 0 ${WOOD_EDGE}` }}>
              {here.length === 0 && <li className="self-center px-2 text-sm text-ink/60">Sắp có người lên tầng này.</li>}
              {here.map(({ figure: f }) => (
                <li key={f.key} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={picked === f.key}
                    aria-label={f.name}
                    onClick={() => setPicked(f.key)}
                    className="flex flex-col items-center gap-1 rounded-lg p-1"
                    style={{ background: picked === f.key ? WOOD : "transparent", boxShadow: `inset 0 0 0 3px ${picked === f.key ? WOOD_EDGE : WOOD}` }}
                  >
                    <Portrait figure={f} size={64} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      {figure && openOf(figure.key) > 0 && (
        <article aria-labelledby="hs-figure" className="flex flex-col gap-3 rounded-xl border border-ink/10 p-3">
          <div className="flex items-start gap-3">
            <Portrait figure={figure} size={72} />
            <div>
              <h3 id="hs-figure" className="text-base font-bold">
                {figure.name}
              </h3>
              <p className="text-sm text-ink/70">
                {figure.life ? `${figure.life} · ` : ""}
                {figure.role}
              </p>
            </div>
          </div>
          {figure.facts.slice(0, openOf(figure.key)).map((f, i) => (
            <div key={i} className="flex flex-col gap-2 border-t border-ink/10 pt-3">
              <h4 className="font-bold">
                {i + 1}. {f.title}
              </h4>
              <FactBody fact={f} color={color} />
            </div>
          ))}
          {openOf(figure.key) < 3 && <p className="text-sm text-ink/60">Còn {3 - openOf(figure.key)} chuyện nữa về {figure.name}, mở vào những ngày tới.</p>}
        </article>
      )}
    </section>
  );
}
