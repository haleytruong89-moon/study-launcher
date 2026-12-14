"use client";

import { useState } from "react";

/** The "⋯" button of one app row: hides the rarely used actions until the parent asks for them. */
export function MoreMenu({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        className="btn self-start border border-ink/20 bg-white px-4 text-sm"
      >
        {open ? "Ẩn bớt" : "⋯"}
      </button>
      {open && <div className="rounded-xl bg-bg p-3">{children}</div>}
    </div>
  );
}
