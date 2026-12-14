"use client";

import { useRef, useState } from "react";
import type { TimetableVersion } from "@/lib/timetable/rules";
import { AssignFields } from "../on-tap/assign-form";
import { TemplateForm } from "../templates/template-form";
import { emptyTemplate, type SlotOption } from "../templates/values";
import { HomeworkForm } from "./homework-form";

interface Kid {
  id: string;
  name: string;
  color: string | null;
}

type Step = "pick" | "lop" | "xuong" | "lap";

/**
 * "+ Giao cho <con>" (audit 14/12/2026): ONE entry point per child, then three big choices
 * (Hick's law): Bài trên lớp · Ôn bằng app Xưởng · Việc lặp lại mỗi tuần. Each opens the form
 * that already exists for it, with the child chosen.
 */
export function GiveSheet({
  kid,
  kids,
  familyId,
  today,
  tomorrow,
  timetables,
  apps,
  slots,
  defaults,
}: {
  kid: Kid;
  kids: Kid[];
  familyId: string;
  today: string;
  tomorrow: string;
  timetables: TimetableVersion[];
  apps: { id: string; title: string; url: string }[];
  slots: SlotOption[];
  defaults: { extra: number; skill: number };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>("pick");
  const [appId, setAppId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const app = apps.find((a) => a.id === appId) ?? apps[0] ?? null;
  const name = `Giao cho ${kid.name}`;
  const done = (m: string) => {
    setMessage(m);
    dialog.current?.close();
  };
  const choice =
    "flex w-full flex-col items-start gap-0.5 rounded-2xl border-2 border-ink/10 bg-white p-4 text-left hover:border-accent";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMessage(null);
          setStep("pick");
          setRound((r) => r + 1);
          dialog.current?.showModal();
        }}
        className="btn bg-white text-base"
        style={{ color: kid.color ?? undefined }}
      >
        + {name}
      </button>
      {message && (
        <p
          role="status"
          className="basis-full rounded-xl bg-white/95 p-2 text-sm font-semibold text-ink"
        >
          {message}
        </p>
      )}
      <dialog
        ref={dialog}
        aria-label={name}
        className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-bg p-0 text-ink backdrop:bg-black/45 lg:my-auto lg:rounded-3xl"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="flex flex-col gap-4 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold">
              Giao cho{" "}
              <span style={{ color: kid.color ?? undefined }}>{kid.name}</span>
            </h2>
            <button
              type="button"
              aria-label="Đóng"
              onClick={() => dialog.current?.close()}
              className="size-11 shrink-0 rounded-xl bg-ink/10 text-lg"
            >
              ✕
            </button>
          </div>
          {step === "pick" && (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                className={choice}
                onClick={() => setStep("lop")}
              >
                <b className="text-base">Bài trên lớp</b>
                <span className="text-sm text-ink/70">
                  Thầy cô giao, có hạn nộp, kèm ảnh đề
                </span>
              </button>
              <button
                type="button"
                className={choice}
                onClick={() => setStep("xuong")}
              >
                <b className="text-base">Ôn bằng app Xưởng</b>
                <span className="text-sm text-ink/70">
                  Chọn app, từ ngày đến ngày, tự tắt khi hết hạn
                </span>
              </button>
              <button
                type="button"
                className={choice}
                onClick={() => setStep("lap")}
              >
                <b className="text-base">Việc lặp lại mỗi tuần</b>
                <span className="text-sm text-ink/70">
                  Bài bổ sung hoặc kỹ năng theo thứ
                </span>
              </button>
            </div>
          )}
          {step !== "pick" && (
            <button
              type="button"
              onClick={() => setStep("pick")}
              className="-mt-2 self-start text-sm font-semibold text-accent"
            >
              ‹ Chọn loại khác
            </button>
          )}
          {step === "lop" && (
            <HomeworkForm
              key={round}
              familyId={familyId}
              today={today}
              tomorrow={tomorrow}
              kids={kids}
              defaultKidId={kid.id}
              timetables={timetables}
              onCreated={done}
            />
          )}
          {step === "xuong" &&
            (apps.length === 0 ? (
              <p className="text-sm text-ink/70">
                Chưa có app ôn nào bật cho {kid.name}. Tải app lên ở{" "}
                <a
                  href="/parent/on-tap"
                  className="font-semibold text-accent underline"
                >
                  Thư viện app
                </a>
                .
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 text-sm font-semibold">App ôn</legend>
                  {apps.map((a) => (
                    <label
                      key={a.id}
                      className={`flex min-h-11 items-center gap-3 rounded-xl border-2 bg-white px-3 text-sm font-semibold ${a.id === app?.id ? "border-accent" : "border-ink/10"}`}
                    >
                      <input
                        type="radio"
                        name={`app-${kid.id}`}
                        checked={a.id === app?.id}
                        onChange={() => setAppId(a.id)}
                        className="size-5"
                      />
                      {a.title}
                    </label>
                  ))}
                </fieldset>
                {app && (
                  <AssignFields
                    key={`${round}-${app.id}`}
                    appTitle={app.title}
                    url={app.url}
                    kids={[{ id: kid.id, name: kid.name }]}
                    childId={kid.id}
                    today={today}
                    onSaved={done}
                    onCancel={() => setStep("pick")}
                  />
                )}
              </div>
            ))}
          {step === "lap" && (
            <TemplateForm
              key={round}
              initial={emptyTemplate(kid.id)}
              kids={[{ id: kid.id, name: kid.name }]}
              slots={slots}
              defaults={defaults}
              submitLabel="Thêm việc"
            />
          )}
        </div>
      </dialog>
    </>
  );
}
