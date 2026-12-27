"use client";

import { type ReactNode, useId, useRef } from "react";

/**
 * A button and the modal dialog it opens, with a title, an optional line of
 * help text and a close button. Themes style it through `data-ui="panel"`.
 */
export function Dialog({
  trigger,
  title,
  description,
  width,
  children,
}: {
  /** The button that opens the dialog */
  trigger: { content: ReactNode; className: string; title?: string; label?: string; ui?: string };
  title: string;
  description?: ReactNode;
  /** Tailwind width class, e.g. "w-[min(32rem,calc(100vw-2rem))]" */
  width: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button
        onClick={() => dialog.current?.showModal()}
        title={trigger.title}
        aria-label={trigger.label}
        data-ui={trigger.ui}
        className={trigger.className}
      >
        {trigger.content}
      </button>
      <dialog
        ref={dialog}
        data-ui="panel"
        aria-labelledby={titleId}
        // A click on the dialog itself, not its contents, is a click on the backdrop
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className={`${width} m-auto max-h-[calc(100dvh-2rem)] rounded-2xl border border-zinc-200 bg-white p-0 text-[var(--foreground)] shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-900`}
      >
        <div className="p-5 sm:p-6">
          <div className={`${description ? "mb-2" : "mb-5"} flex items-center justify-between`}>
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button
              onClick={() => dialog.current?.close()}
              aria-label={`Close ${title.toLowerCase()}`}
              className="rounded-md px-2 py-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              ✕
            </button>
          </div>
          {description && <p className="mb-4 text-sm text-pretty text-zinc-500">{description}</p>}
          {children}
        </div>
      </dialog>
    </>
  );
}
