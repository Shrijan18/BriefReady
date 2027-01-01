"use client";

import { useState } from "react";
import type { Label, Point } from "@/lib/engine/types";

interface PointCardProps {
  point: Point;
  onHighlightQuote: (start: number, end: number, source: Point["source"]) => void;
  onUpdatePoint: (id: string, updates: Partial<Point>) => void;
  onDeletePoint: (id: string) => void;
  onFillMissing: (id: string, statement: string) => void;
}

const LABEL_CONFIG: Record<
  Label,
  { text: string; icon: string; badgeClass: string; borderClass: string }
> = {
  confirmed: {
    text: "Confirmed",
    icon: "✓",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    borderClass: "border-slate-200",
  },
  unclear: {
    text: "Unclear",
    icon: "?",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-300",
    borderClass: "border-amber-200",
  },
  missing: {
    text: "Missing",
    icon: "!",
    badgeClass: "bg-rose-50 text-rose-900 border-rose-200",
    borderClass: "border-rose-200",
  },
};

export function PointCard({
  point,
  onHighlightQuote,
  onUpdatePoint,
  onDeletePoint,
  onFillMissing,
}: PointCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftStatement, setDraftStatement] = useState(point.statement);
  const [draftLabel, setDraftLabel] = useState<Label>(point.label);
  const [fillingMissing, setFillingMissing] = useState(false);
  const [missingAnswer, setMissingAnswer] = useState("");
  const [labelError, setLabelError] = useState<string | null>(null);

  const cfg = LABEL_CONFIG[point.label];
  const hasQuote = Boolean(
    point.quote && point.quote.trim().length > 0 && point.source !== "user",
  );

  function startEdit() {
    setDraftStatement(point.statement);
    setDraftLabel(point.label);
    setLabelError(null);
    setEditing(true);
  }

  function saveEdit() {
    const trimmed = draftStatement.trim();
    if (!trimmed) return;
    if (draftLabel === "confirmed" && !hasQuote) {
      setLabelError("Confirmed cannot be chosen without a quote from the client's message.");
      return;
    }

    const wasClientConfirmed = point.label === "confirmed" && !point.userMarkedConfirmed;
    const textChanged = trimmed !== point.statement;

    if (wasClientConfirmed && textChanged) {
      onUpdatePoint(point.id, {
        statement: trimmed,
        label: "unclear",
        editedByUser: true,
        userMarkedConfirmed: false,
        originalStatement: point.originalStatement ?? point.statement,
      });
    } else if (draftLabel === "confirmed" && (!wasClientConfirmed || point.userMarkedConfirmed)) {
      onUpdatePoint(point.id, {
        statement: trimmed,
        label: "confirmed",
        editedByUser: true,
        userMarkedConfirmed: true,
      });
    } else {
      onUpdatePoint(point.id, {
        statement: trimmed,
        label: draftLabel,
        editedByUser: true,
        userMarkedConfirmed: false,
      });
    }
    setEditing(false);
    setLabelError(null);
  }

  function handleResetToClientWords() {
    if (!point.originalStatement) return;
    onUpdatePoint(point.id, {
      statement: point.originalStatement,
      label: "confirmed",
      editedByUser: false,
      userMarkedConfirmed: false,
      originalStatement: undefined,
    });
  }

  function handleLabelSelect(nextLabel: Label) {
    if (nextLabel === "confirmed" && !hasQuote) {
      setLabelError("Confirmed cannot be chosen without a quote from the client's message.");
      return;
    }
    setLabelError(null);
    setDraftLabel(nextLabel);
  }

  function saveMissingFill() {
    const trimmed = missingAnswer.trim();
    if (!trimmed) return;
    onFillMissing(point.id, trimmed);
    setFillingMissing(false);
    setMissingAnswer("");
  }

  return (
    <div className={`rounded-lg border bg-white p-3.5 sm:p-4 ${cfg.borderClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {point.userMarkedConfirmed ? (
            <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
              Marked confirmed by you
            </span>
          ) : point.editedByUser && point.originalStatement ? (
            <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
              Edited by you
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold ${cfg.badgeClass}`}
            >
              <span aria-hidden="true">{cfg.icon}</span>
              <span>{cfg.text}</span>
            </span>
          )}
          {point.conflictWith && point.conflictWith.length > 0 && (
            <span className="rounded bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800 border border-rose-200">
              ⚡ Conflict
            </span>
          )}
          {point.source === "reply" && (
            <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800 border border-indigo-200">
              From the client&apos;s reply
            </span>
          )}
          {point.source === "user" && (
            <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 border border-blue-200">
              Added by you
            </span>
          )}
          {point.source !== "user" &&
            point.editedByUser &&
            !point.userMarkedConfirmed &&
            !point.originalStatement && (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 border border-slate-200">
                Edited by you
              </span>
            )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          {point.originalStatement && !editing && (
            <button
              type="button"
              onClick={handleResetToClientWords}
              className="font-medium text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded px-1 py-0.5"
            >
              Reset to client&apos;s words
            </button>
          )}
          {point.label === "missing" && !fillingMissing && (
            <button
              type="button"
              onClick={() => setFillingMissing(true)}
              className="font-medium text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded px-1 py-0.5"
            >
              Fill in
            </button>
          )}
          {point.label !== "missing" && !editing && (
            <button
              type="button"
              onClick={startEdit}
              className="font-medium text-slate-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded px-1 py-0.5"
            >
              Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeletePoint(point.id)}
            aria-label={`Remove point: ${point.statement}`}
            className="font-medium text-slate-500 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded px-1 py-0.5"
          >
            Remove
          </button>
        </div>
      </div>

      {editing ? (
        <div className="mt-3 space-y-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-700" htmlFor={`edit-${point.id}`}>
              Statement
            </label>
            <input
              id={`edit-${point.id}`}
              type="text"
              value={draftStatement}
              onChange={(e) => setDraftStatement(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <span className="block text-xs font-medium text-slate-700">Label</span>
            <div className="mt-1 flex flex-wrap gap-2">
              {(["confirmed", "unclear", "missing"] as Label[]).map((lbl) => {
                const disabled = lbl === "confirmed" && !hasQuote;
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => handleLabelSelect(lbl)}
                    aria-disabled={disabled}
                    className={`rounded border px-2.5 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                      draftLabel === lbl
                        ? "border-blue-700 bg-blue-50 text-blue-800"
                        : disabled
                          ? "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {LABEL_CONFIG[lbl].icon} {LABEL_CONFIG[lbl].text}
                  </button>
                );
              })}
            </div>
            {!hasQuote && (
              <p className="mt-1 text-xs text-slate-500">
                Confirmed is unavailable because this item has no matching quote from the client.
              </p>
            )}
            {labelError && (
              <p className="mt-1 text-xs font-medium text-rose-700" role="alert">
                {labelError}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={saveEdit}
              className="rounded bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setLabelError(null);
              }}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          <p className="text-sm font-medium text-slate-900">{point.statement}</p>

          {point.quote && point.start !== undefined && point.end !== undefined ? (
            <p className="text-xs text-slate-600">
              Client wrote:{" "}
              <button
                type="button"
                onClick={() => onHighlightQuote(point.start!, point.end!, point.source)}
                className="inline text-left font-medium text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
              >
                &ldquo;{point.quote}&rdquo;
              </button>
            </p>
          ) : point.quote ? (
            <p className="text-xs text-slate-600">Client wrote: &ldquo;{point.quote}&rdquo;</p>
          ) : null}

          {point.replyQuote && (
            <p className="text-xs text-indigo-800">
              Client replied: &ldquo;{point.replyQuote}&rdquo;
            </p>
          )}

          {point.reasons.length > 0 && (
            <ul className="space-y-0.5 text-xs text-amber-900">
              {point.reasons.map((reason) => (
                <li key={reason}>Why unclear: {reason}</li>
              ))}
            </ul>
          )}

          {fillingMissing && (
            <div className="mt-2 space-y-2 rounded border border-slate-200 bg-slate-50 p-2.5">
              <label
                htmlFor={`fill-${point.id}`}
                className="block text-xs font-medium text-slate-700"
              >
                Add what you know (this will be marked &ldquo;Added by you&rdquo;):
              </label>
              <input
                id={`fill-${point.id}`}
                type="text"
                value={missingAnswer}
                onChange={(e) => setMissingAnswer(e.target.value)}
                placeholder="e.g. Client confirmed ₹30,000 on a phone call"
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={saveMissingFill}
                  className="rounded bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Save note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFillingMissing(false);
                    setMissingAnswer("");
                  }}
                  className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
