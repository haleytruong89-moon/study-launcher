import type { StudentQuestion } from "@/lib/ale/rules";

/** A question as the child sees it. The figure is shown only as an <img> (an SVG there cannot run code). */
export function QuestionView({ q }: { q: StudentQuestion }) {
  return (
    <div className="flex flex-col gap-3">
      {q.passageText && <blockquote className="whitespace-pre-wrap rounded-xl bg-bg p-3 text-ink/90">{q.passageText}</blockquote>}
      <p className="whitespace-pre-wrap text-lg">{q.prompt}</p>
      {q.figureSvg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="Hình của đề" className="max-h-80 w-full rounded-xl bg-white object-contain" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(q.figureSvg)}`} />
      )}
      {q.responseType === "choice" && (
        <ul className="flex flex-col gap-1">
          {q.options.map((o) => (
            <li key={o.id}>
              <b>{o.id}.</b> {o.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
