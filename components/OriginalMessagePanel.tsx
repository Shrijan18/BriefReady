"use client";

import { useEffect, useRef } from "react";

interface OriginalMessagePanelProps {
  originalText: string;
  activeRange: { start: number; end: number } | null;
  mobileOpen: boolean;
  onToggleMobile: () => void;
}

export function OriginalMessagePanel({
  originalText,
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

  const hasValidRange =
    activeRange !== null &&
    activeRange.start >= 0 &&
    activeRange.end <= originalText.length &&
    activeRange.start < activeRange.end;

  const renderContent = () => {
    if (!hasValidRange || !activeRange) {
      return originalText;
    }

    const before = originalText.slice(0, activeRange.start);
    const highlighted = originalText.slice(activeRange.start, activeRange.end);
    const after = originalText.slice(activeRange.end);

    return (
      <>
        {before}
        <mark
          ref={markRef}
          className="rounded bg-blue-100 px-0.5 text-slate-900 ring-2 ring-blue-600"
        >
          {highlighted}
        </mark>
        {after}
      </>
    );
  };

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
          <span>Original client message</span>
          <span className="text-xs font-medium text-blue-700">
            {mobileOpen ? "Hide" : "Show"}
          </span>
        </button>
      </div>

      {/* Content container: always shown on desktop (lg:block), toggled on mobile */}
      <div
        className={`${
          mobileOpen ? "mt-2 block" : "hidden"
        } lg:mt-0 lg:block lg:sticky lg:top-6`}
      >
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
          <h2
            id="original-message-heading"
            className="hidden text-sm font-semibold uppercase tracking-wide text-slate-500 lg:block"
          >
            Original client message
          </h2>
          <p className="mt-0 text-xs text-slate-500 lg:mt-1">
            Click any quote on the right to highlight it here.
          </p>
          <div className="mt-3 max-h-[65vh] overflow-y-auto whitespace-pre-wrap break-words rounded border border-slate-100 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800">
            {renderContent()}
          </div>
        </div>
      </div>
    </section>
  );
}
