"use client";

import { useEffect, useRef } from "react";
import type { Source } from "@/lib/engine/types";

interface OriginalMessagePanelProps {
  originalText: string;
  replyText?: string;
  activeRange: { start: number; end: number; source?: Source } | null;
  mobileOpen: boolean;
  onToggleMobile: () => void;
}

function HighlightedText({
  text,
  range,
  markRef,
}: {
  text: string;
  range: { start: number; end: number } | null;
  markRef: React.RefObject<HTMLElement | null>;
}) {
  const hasValidRange =
    range !== null && range.start >= 0 && range.end <= text.length && range.start < range.end;

  if (!hasValidRange || !range) {
    return <>{text}</>;
  }

  return (
    <>
      {text.slice(0, range.start)}
      <mark
        ref={markRef}
        className="rounded bg-blue-100 px-0.5 text-slate-900 ring-2 ring-blue-600"
      >
        {text.slice(range.start, range.end)}
      </mark>
      {text.slice(range.end)}
    </>
  );
}

export function OriginalMessagePanel({
  originalText,
  replyText,
  activeRange,
  mobileOpen,
  onToggleMobile,
}: OriginalMessagePanelProps) {
  const markRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (activeRange && markRef.current) {
      markRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeRange]);

  const requestRange =
    activeRange && activeRange.source !== "reply" ? activeRange : null;
  const replyRange =
    activeRange && activeRange.source === "reply" ? activeRange : null;

  return (
    <section aria-labelledby="original-message-heading">
      {/* Mobile collapsible header */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={onToggleMobile}
          aria-expanded={mobileOpen}
          className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <span>Original client message{replyText ? " & reply" : ""}</span>
          <span className="text-xs font-medium text-blue-700">
            {mobileOpen ? "Hide" : "Show"}
          </span>
        </button>
      </div>

      <div
        className={`${
          mobileOpen ? "mt-2 block" : "hidden"
        } lg:mt-0 lg:block lg:sticky lg:top-6`}
      >
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div>
            <h2
              id="original-message-heading"
              className="hidden text-sm font-semibold uppercase tracking-wide text-slate-500 lg:block"
            >
              Original client message
            </h2>
            <p className="mt-0 text-xs text-slate-500 lg:mt-1">
              Click any quote on the right to highlight it here.
            </p>
            <div className="mt-3 max-h-[45vh] overflow-y-auto whitespace-pre-wrap break-words rounded border border-slate-100 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800">
              <HighlightedText text={originalText} range={requestRange} markRef={markRef} />
            </div>
          </div>

          {replyText && (
            <div className="border-t border-slate-200 pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                Client&apos;s reply
              </h3>
              <div className="mt-2 max-h-[30vh] overflow-y-auto whitespace-pre-wrap break-words rounded border border-indigo-100 bg-indigo-50/40 p-3.5 text-sm leading-relaxed text-slate-800">
                <HighlightedText text={replyText} range={replyRange} markRef={markRef} />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
