"use client";

import { useEffect, useRef, useState } from "react";
import { OriginalMessagePanel } from "@/components/OriginalMessagePanel";
import { PointCard } from "@/components/PointCard";
import { isNotIncludedPoint } from "@/lib/engine/quoteCheck";
import { redactSensitiveInfo } from "@/lib/engine/redact";
import type {
  AnalyseResult,
  Point,
  QuestionItem,
  ReplyResult,
  ReplySummary,
  Source,
  Topic,
  UncoveredPart,
} from "@/lib/engine/types";
import {
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
} from "@/lib/formatCopy";
import { TOPIC_LABELS, TOPIC_ORDER } from "@/lib/topics";

type TabId = "brief" | "checklist" | "questions";

const SESSION_KEY = "briefready_session_v1";
const MIN_CHARS = 20;
const MAX_CHARS = 6000;

const EXAMPLES: Array<{ label: string; text: string }> = [
  {
    label: "English bakery website",
    text: "Hi, need a modern website for my bakery. Home, menu and contact page. Should have a WhatsApp order button. I'll send photos. Need it ASAP, before Diwali if possible.",
  },
  {
    label: "Hinglish request",
    text: "Bhai ek simple sa website chahiye mere coaching classes ke liye. Home, courses, fees aur contact page chahiye. Photos main bhej dunga. Shayad online admission form bhi chahiye, jaldi bana do.",
  },
  {
    label: "Request with a conflict",
    text: "Hi, I need a one-page website for my clinic. Please make separate Home, About and Contact pages. Launch by 15 January, or maybe 28 January. I will send all the text, and please write the website text for us too.",
  },
];

interface UndoSnapshot {
  previousMode: AnalyseResult["mode"];
  points: Point[];
  questions: QuestionItem[];
  lastReplyText: string;
  uncoveredParts: UncoveredPart[];
}

interface SavedSession {
  inputText: string;
  reviewedText: string;
  result: AnalyseResult;
  questions: QuestionItem[];
  activeTab: TabId;
  replyDraft?: string;
  lastReplyText?: string;
  replySummary?: ReplySummary | null;
  undoSnapshot?: UndoSnapshot | null;
  uncoveredParts?: UncoveredPart[];
}

export function BriefReadyApp() {
  const [inputText, setInputText] = useState("");
  const [reviewedText, setReviewedText] = useState("");
  const [result, setResult] = useState<AnalyseResult | null>(null);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [activeTab, setActiveTab] = useState<TabId>("brief");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  const [activeRange, setActiveRange] = useState<{
    start: number;
    end: number;
    source?: Source;
  } | null>(null);
  const [mobileOriginalOpen, setMobileOriginalOpen] = useState(false);
  const [showAllQuestions, setShowAllQuestions] = useState(false);

  const [replyDraft, setReplyDraft] = useState("");
  const [lastReplyText, setLastReplyText] = useState("");
  const [isUpdatingReply, setIsUpdatingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replySummary, setReplySummary] = useState<ReplySummary | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [uncoveredParts, setUncoveredParts] = useState<UncoveredPart[]>([]);

  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);

  const [addingPoint, setAddingPoint] = useState(false);
  const [newPointTopic, setNewPointTopic] = useState<Topic>("other");
  const [newPointStatement, setNewPointStatement] = useState("");

  const [addingQuestion, setAddingQuestion] = useState(false);
  const [newQuestionText, setNewQuestionText] = useState("");
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [draftQuestionText, setDraftQuestionText] = useState("");

  const [confirmStartOver, setConfirmStartOver] = useState(false);

  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const manualCopyRef = useRef<HTMLTextAreaElement | null>(null);

  // Restore session on load
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw) as SavedSession;
        if (saved && saved.result && typeof saved.reviewedText === "string") {
          setInputText(saved.inputText ?? saved.reviewedText);
          setReviewedText(saved.reviewedText);
          setResult(saved.result);
          setQuestions(saved.questions ?? saved.result.questions ?? []);
          setActiveTab(saved.activeTab ?? "brief");
          setReplyDraft(saved.replyDraft ?? "");
          setLastReplyText(saved.lastReplyText ?? "");
          setReplySummary(saved.replySummary ?? null);
          setUndoSnapshot(saved.undoSnapshot ?? null);
          setUncoveredParts(saved.uncoveredParts ?? saved.result.uncoveredParts ?? []);
        }
      } catch {
        // Ignore corrupt sessionStorage
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Save session whenever results change
  useEffect(() => {
    if (!result) return;
    try {
      const payload: SavedSession = {
        inputText,
        reviewedText,
        result,
        questions,
        activeTab,
        replyDraft,
        lastReplyText,
        replySummary,
        undoSnapshot,
        uncoveredParts,
      };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    inputText,
    reviewedText,
    result,
    questions,
    activeTab,
    replyDraft,
    lastReplyText,
    replySummary,
    undoSnapshot,
    uncoveredParts,
  ]);

  useEffect(() => {
    if (manualCopyText && manualCopyRef.current) {
      manualCopyRef.current.focus();
      manualCopyRef.current.select();
    }
  }, [manualCopyText]);

  const trimmedLength = inputText.trim().length;

  async function runReview(textToReview: string) {
    if (isLoading) return;

    const trimmed = textToReview.trim();
    if (trimmed.length < MIN_CHARS) {
      setErrorMsg(
        `Please enter at least ${MIN_CHARS} characters so there is enough detail to review.`,
      );
      return;
    }
    if (trimmed.length > MAX_CHARS) {
      setErrorMsg(`Message is too long. Please keep it under ${MAX_CHARS} characters.`);
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setErrorMsg("You appear to be offline. Check your connection and try again.");
      return;
    }

    setErrorMsg(null);
    setCopyStatus("idle");
    setManualCopyText(null);
    setActiveRange(null);

    const seq = ++requestSeqRef.current;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setStatusAnnouncement("Checking the client's words…");

    // Hide emails and phone numbers before sending; keep original on screen.
    const maskedForApi = redactSensitiveInfo(textToReview);

    try {
      const res = await fetch("/api/analyse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: maskedForApi }),
        signal: controller.signal,
      });

      if (seq !== requestSeqRef.current) return;

      if (res.status === 429) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(
          data.error ?? "Too many requests right now. Please wait a minute and try again.",
        );
        return;
      }

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error ?? "Could not review the message. Please try again.");
        return;
      }

      const data = (await res.json()) as AnalyseResult;
      if (seq !== requestSeqRef.current) return;

      setReviewedText(textToReview);
      setResult(data);
      setQuestions(data.questions);
      setUncoveredParts(data.uncoveredParts ?? []);
      setActiveTab("brief");
      setShowAllQuestions(false);
      setStatusAnnouncement("Review complete.");
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrorMsg("Could not reach the server. Check your connection and try again.");
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }

  function handleHighlightQuote(start: number, end: number, source: Source) {
    setActiveRange({ start, end, source });
    setMobileOriginalOpen(true);
  }

  function handleUpdatePoint(id: string, updates: Partial<Point>) {
    if (!result) return;
    setResult({
      ...result,
      points: result.points.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    });
  }

  function handleDeletePoint(id: string) {
    if (!result) return;
    setResult({
      ...result,
      points: result.points.filter((p) => p.id !== id),
    });
  }

  function handleFillMissing(id: string, statement: string) {
    if (!result) return;
    setResult({
      ...result,
      points: result.points.map((p) =>
        p.id === id
          ? {
              ...p,
              statement,
              label: "unclear",
              source: "user",
              reasons: ["Added by you — not yet confirmed in writing by the client."],
              editedByUser: true,
            }
          : p,
      ),
    });
  }

  function handleAddCustomPoint() {
    const trimmed = newPointStatement.trim();
    if (!trimmed || !result) return;

    const newPoint: Point = {
      id: `user-${Date.now()}`,
      topic: newPointTopic,
      statement: trimmed,
      label: "unclear",
      source: "user",
      reasons: ["Added by you — not yet confirmed in writing by the client."],
      editedByUser: true,
    };

    setResult({
      ...result,
      points: [...result.points, newPoint],
    });
    setNewPointStatement("");
    setAddingPoint(false);
  }

  function handleMoveQuestion(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setQuestions(next);
  }

  function handleRemoveQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }

  function handleSaveQuestionEdit(id: string) {
    const trimmed = draftQuestionText.trim();
    if (!trimmed) return;
    setQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, question: trimmed } : q)),
    );
    setEditingQuestionId(null);
    setDraftQuestionText("");
  }

  function handleAddQuestion() {
    const trimmed = newQuestionText.trim();
    if (!trimmed) return;
    setQuestions((prev) => [
      ...prev,
      {
        id: `q-user-${Date.now()}`,
        topic: "other",
        question: trimmed,
        priority: prev.length + 1,
      },
    ]);
    setNewQuestionText("");
    setAddingQuestion(false);
  }

  async function handleCopy(text: string) {
    setManualCopyText(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("copied");
      setStatusAnnouncement("Copied to clipboard.");
      setTimeout(() => setCopyStatus("idle"), 2500);
    } catch {
      setCopyStatus("failed");
      setManualCopyText(text);
      setStatusAnnouncement("Automatic copy failed. Text is selected for manual copying.");
    }
  }

  function executeStartOver() {
    abortControllerRef.current?.abort();
    requestSeqRef.current++;
    setIsLoading(false);
    setResult(null);
    setReviewedText("");
    setInputText("");
    setQuestions([]);
    setActiveRange(null);
    setErrorMsg(null);
    setCopyStatus("idle");
    setManualCopyText(null);
    setConfirmStartOver(false);
    setReplyDraft("");
    setLastReplyText("");
    setReplyError(null);
    setReplySummary(null);
    setUndoSnapshot(null);
    setUncoveredParts([]);
    setIsUpdatingReply(false);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }

  async function handleApplyReply() {
    if (!result || isUpdatingReply) return;
    const trimmed = replyDraft.trim();
    if (trimmed.length < 2) {
      setReplyError("Please paste the client's reply before updating.");
      return;
    }
    if (trimmed.length > MAX_CHARS) {
      setReplyError(`Reply is too long. Please keep it under ${MAX_CHARS} characters.`);
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setReplyError("You appear to be offline. Check your connection and try again.");
      return;
    }

    setReplyError(null);
    setIsUpdatingReply(true);
    setStatusAnnouncement("Checking the client's reply…");

    const seq = ++requestSeqRef.current;
    const maskedReply = redactSensitiveInfo(replyDraft);
    const maskedOriginal = redactSensitiveInfo(reviewedText);

    try {
      const res = await fetch("/api/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          originalText: maskedOriginal,
          replyText: maskedReply,
          previousMode: result.mode,
          openQuestions: questions,
          existingPoints: result.points,
        }),
      });

      if (seq !== requestSeqRef.current) return;

      if (res.status === 429) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setReplyError(
          data.error ?? "Too many requests right now. Please wait a minute and try again.",
        );
        return;
      }

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setReplyError(data.error ?? "Could not check the reply. Please try again.");
        return;
      }

      const data = (await res.json()) as ReplyResult;
      if (seq !== requestSeqRef.current) return;

      if (data.mode === "unavailable") {
        setReplyError(
          "AI review is unavailable right now, so nothing was changed. Your pasted reply is still in the box.",
        );
        setStatusAnnouncement("AI review is unavailable right now.");
        return;
      }

      setUndoSnapshot({
        previousMode: result.mode,
        points: result.points,
        questions,
        lastReplyText,
        uncoveredParts,
      });
      setResult({
        ...result,
        mode: data.upgradedFromBasic ? "full" : result.mode,
        points: data.points,
      });
      setQuestions(data.questions);
      setUncoveredParts(data.uncoveredParts ?? []);
      setLastReplyText(replyDraft);
      setReplyDraft("");
      setReplySummary(data.summary ?? null);
      setActiveRange(null);
      setStatusAnnouncement("Brief updated from client's reply.");
    } catch {
      if (seq !== requestSeqRef.current) return;
      setReplyError("Could not reach the server. Check your connection and try again.");
    } finally {
      if (seq === requestSeqRef.current) {
        setIsUpdatingReply(false);
      }
    }
  }

  function handleUndoReply() {
    if (!result || !undoSnapshot) return;
    setResult({
      ...result,
      mode: undoSnapshot.previousMode,
      points: undoSnapshot.points,
    });
    setQuestions(undoSnapshot.questions);
    setLastReplyText(undoSnapshot.lastReplyText);
    setUncoveredParts(undoSnapshot.uncoveredParts);
    setReplySummary(null);
    setUndoSnapshot(null);
    setActiveRange(null);
    setStatusAnnouncement("Reverted client reply update.");
  }

  function handleAddUncoveredAsPoint(part: UncoveredPart) {
    if (!result) return;
    const newPoint: Point = {
      id: `user-${part.id}`,
      topic: "other",
      statement: part.text,
      label: "unclear",
      source: "user",
      reasons: ["Added by you — not yet confirmed in writing by the client."],
      editedByUser: true,
    };
    setResult({
      ...result,
      points: [...result.points, newPoint],
    });
    setUncoveredParts((prev) => prev.filter((u) => u.id !== part.id));
  }

  // Counts for summary (user-edited / marked-confirmed / user-added items counted separately)
  const isUserModified = (p: Point) =>
    p.source === "user" || p.editedByUser || Boolean(p.userMarkedConfirmed);
  const clientConfirmedPoints =
    result?.points.filter((p) => p.label === "confirmed" && !isUserModified(p)) ?? [];
  const editedByUserCount =
    result?.points.filter((p) => isUserModified(p)).length ?? 0;
  const confirmedCount = clientConfirmedPoints.length;
  const unclearCount =
    result?.points.filter((p) => p.label === "unclear" && !isUserModified(p)).length ?? 0;
  const missingCount = result?.points.filter((p) => p.label === "missing").length ?? 0;
  const noProjectDetails =
    result !== null && confirmedCount === 0 && unclearCount === 0 && editedByUserCount === 0;

  const notIncludedPoints = clientConfirmedPoints.filter((p) => isNotIncludedPoint(p));
  const includedConfirmedPoints = clientConfirmedPoints.filter((p) => !isNotIncludedPoint(p));
  const toDeliverPoints = includedConfirmedPoints.filter(
    (p) => p.topic === "pages" || p.topic === "features",
  );
  const agreedDetailPoints = includedConfirmedPoints.filter(
    (p) => p.topic !== "pages" && p.topic !== "features",
  );
  const userAddedOrEditedPoints =
    result?.points.filter((p) => isUserModified(p)) ?? [];

  const visibleQuestions = showAllQuestions ? questions : questions.slice(0, 7);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
      <div className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </div>

      {!result ? (
        <section className="mx-auto max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Turn a vague request into a clear brief
          </h1>
          <p className="mt-2 text-base text-slate-600">
            Paste your client&apos;s message. See what&apos;s confirmed, what&apos;s unclear and
            what to ask.
          </p>

          <div className="mt-6">
            <label
              htmlFor="client-request-input"
              className="block text-sm font-medium text-slate-800"
            >
              Client&apos;s message
            </label>
            <textarea
              id="client-request-input"
              rows={8}
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              disabled={isLoading}
              placeholder="Paste the WhatsApp message, email, or chat from your client here…"
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-100"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {trimmedLength.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
                {trimmedLength > 0 && trimmedLength < MIN_CHARS
                  ? ` (at least ${MIN_CHARS} needed)`
                  : ""}
              </span>
              {trimmedLength > MAX_CHARS && (
                <span className="font-medium text-rose-700">
                  Over the {MAX_CHARS.toLocaleString()} character limit
                </span>
              )}
            </div>
          </div>

          {replySummary && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950"
            >
              <span>
                Reply applied: {replySummary.answered} answered, {replySummary.stillUnclear}{" "}
                still unclear, {replySummary.stillMissing} still missing.
              </span>
              {undoSnapshot && (
                <button
                  type="button"
                  onClick={handleUndoReply}
                  className="rounded border border-indigo-300 bg-white px-3 py-1 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                >
                  Undo
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              {errorMsg}
            </div>
          )}

          {isLoading && (
            <div
              role="status"
              className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900"
            >
              Checking the client&apos;s words…
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void runReview(inputText)}
              disabled={isLoading}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? "Reviewing…" : "Review request"}
            </button>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Try an example
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setInputText(ex.text);
                    setErrorMsg(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-700 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            Emails and phone numbers are hidden before review. Please remove other private
            details. We don&apos;t save your message, but Google may use text sent to its free AI
            service to improve its products.
          </p>
        </section>
      ) : (
        <div className="space-y-5">
          {/* Top summary & Start over bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {confirmedCount} confirmed,{" "}
                {editedByUserCount > 0 ? `${editedByUserCount} edited by you, ` : ""}
                {unclearCount} unclear, {missingCount} missing
              </p>
              <p className="text-xs text-slate-500">
                Review unclear and missing items before replying to your client.
              </p>
            </div>

            {!confirmStartOver ? (
              <button
                type="button"
                onClick={() => setConfirmStartOver(true)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                Start over
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-700">Clear this review?</span>
                <button
                  type="button"
                  onClick={executeStartOver}
                  className="rounded bg-rose-700 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  Yes, clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmStartOver(false)}
                  className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Keep
                </button>
              </div>
            )}
          </div>

          {/* Notices */}
          {result.mode === "basic" && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <span>
                AI review is unavailable right now, so this is a basic check. You can edit it or
                try again.
              </span>
              <button
                type="button"
                onClick={() => void runReview(reviewedText)}
                disabled={isLoading}
                className="rounded bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-950"
              >
                {isLoading ? "Trying…" : "Try again"}
              </button>
            </div>
          )}

          {!result.isWebsiteProject && (
            <div
              role="status"
              className="rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-800"
            >
              This doesn&apos;t look like a website request, so some checklist items may not apply.
              You can still review and edit the points below.
            </div>
          )}

          {noProjectDetails && (
            <div
              role="status"
              className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700"
            >
              No specific project details were found in this message. Use the Questions tab to ask
              for the basics.
            </div>
          )}

          {replySummary && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950"
            >
              <span>
                Reply applied: {replySummary.answered} answered, {replySummary.stillUnclear}{" "}
                still unclear, {replySummary.stillMissing} still missing.
              </span>
              {undoSnapshot && (
                <button
                  type="button"
                  onClick={handleUndoReply}
                  className="rounded border border-indigo-300 bg-white px-3 py-1 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
                >
                  Undo
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              {errorMsg}
            </div>
          )}

          {/* Responsive split: results first on mobile, side-by-side on desktop */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Results (right on desktop, first on mobile) */}
            <section className="order-1 lg:order-2 lg:col-span-7 space-y-4">
              {/* Tabs + Copy bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div role="tablist" aria-label="Review sections" className="flex gap-1.5">
                  {(
                    [
                      { id: "brief", label: "Brief" },
                      { id: "checklist", label: "Checklist" },
                      { id: "questions", label: `Questions (${questions.length})` },
                    ] as Array<{ id: TabId; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setCopyStatus("idle");
                        setManualCopyText(null);
                      }}
                      className={`rounded-lg px-3.5 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        activeTab === tab.id
                          ? "bg-blue-700 text-white"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const text =
                      activeTab === "brief"
                        ? formatBriefForCopy(result.points)
                        : activeTab === "checklist"
                          ? formatChecklistForCopy(result.points)
                          : formatQuestionsForCopy(visibleQuestions);
                    void handleCopy(text);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-blue-700 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  {copyStatus === "copied"
                    ? "Copied!"
                    : activeTab === "brief"
                      ? "Copy brief"
                      : activeTab === "checklist"
                        ? "Copy checklist"
                        : questions.length > 7
                          ? showAllQuestions
                            ? `Copy all ${questions.length} questions`
                            : "Copy top 7 questions"
                          : "Copy questions"}
                </button>
              </div>

              {manualCopyText && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-amber-950">
                      Automatic copy was blocked. Press Ctrl+C (or Cmd+C) to copy:
                    </p>
                    <button
                      type="button"
                      onClick={() => setManualCopyText(null)}
                      className="text-xs font-medium text-amber-900 underline"
                    >
                      Close
                    </button>
                  </div>
                  <textarea
                    ref={manualCopyRef}
                    readOnly
                    rows={6}
                    value={manualCopyText}
                    className="w-full rounded border border-amber-300 bg-white p-2.5 text-xs text-slate-900"
                  />
                </div>
              )}

              {/* BRIEF TAB */}
              {activeTab === "brief" && (
                <div className="space-y-5">
                  {TOPIC_ORDER.map((topic) => {
                    const group = result.points.filter((p) => p.topic === topic);
                    if (group.length === 0) return null;
                    return (
                      <div key={topic} className="space-y-2.5">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {TOPIC_LABELS[topic]}
                        </h3>
                        <div className="space-y-2.5">
                          {group.map((point) => (
                            <PointCard
                              key={point.id}
                              point={point}
                              onHighlightQuote={handleHighlightQuote}
                              onUpdatePoint={handleUpdatePoint}
                              onDeletePoint={handleDeletePoint}
                              onFillMissing={handleFillMissing}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}

                  {uncoveredParts.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Not used in the brief
                      </h3>
                      <ul className="space-y-2">
                        {uncoveredParts.map((part) => (
                          <li
                            key={part.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
                          >
                            <span className="break-words">&ldquo;{part.text}&rdquo;</span>
                            <button
                              type="button"
                              onClick={() => handleAddUncoveredAsPoint(part)}
                              className="shrink-0 font-semibold text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded px-1 py-0.5"
                            >
                              Add as a point
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {!addingPoint ? (
                    <button
                      type="button"
                      onClick={() => setAddingPoint(true)}
                      className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:border-blue-700 hover:text-blue-700"
                    >
                      + Add a point
                    </button>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Add a point (marked &ldquo;Added by you&rdquo;)
                      </h4>
                      <div>
                        <label
                          htmlFor="new-point-topic"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Topic
                        </label>
                        <select
                          id="new-point-topic"
                          value={newPointTopic}
                          onChange={(e) => setNewPointTopic(e.target.value as Topic)}
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                        >
                          {TOPIC_ORDER.map((t) => (
                            <option key={t} value={t}>
                              {TOPIC_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="new-point-statement"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Detail
                        </label>
                        <input
                          id="new-point-statement"
                          type="text"
                          value={newPointStatement}
                          onChange={(e) => setNewPointStatement(e.target.value)}
                          placeholder="e.g. Client wants dark green branding"
                          className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleAddCustomPoint}
                          className="rounded bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                        >
                          Add point
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingPoint(false);
                            setNewPointStatement("");
                          }}
                          className="rounded border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CHECKLIST TAB */}
              {activeTab === "checklist" && (
                <div className="space-y-5">
                  {clientConfirmedPoints.length === 0 && userAddedOrEditedPoints.length === 0 ? (
                    <div className="rounded-lg border border-slate-200 bg-white p-6 text-center">
                      <p className="text-sm font-medium text-slate-800">
                        No confirmed deliverables yet.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Only items backed by the client&apos;s exact words appear here.
                      </p>
                    </div>
                  ) : (
                    <>
                      {toDeliverPoints.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            To deliver
                          </h3>
                          <ul className="space-y-2">
                            {toDeliverPoints.map((p) => (
                              <li key={p.id} className="flex items-start gap-2.5 text-sm text-slate-900">
                                <span
                                  aria-hidden="true"
                                  className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded border-2 border-slate-400 bg-white"
                                />
                                <span>{p.statement}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {agreedDetailPoints.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Content and other agreed details
                          </h3>
                          <ul className="space-y-2">
                            {agreedDetailPoints.map((p) => (
                              <li key={p.id} className="flex items-start gap-2.5 text-sm text-slate-900">
                                <span
                                  aria-hidden="true"
                                  className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded border-2 border-slate-400 bg-white"
                                />
                                <span>{p.statement}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {notIncludedPoints.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Not included
                          </h3>
                          <ul className="space-y-2">
                            {notIncludedPoints.map((p) => (
                              <li key={p.id} className="text-sm text-slate-900">
                                {p.statement}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {userAddedOrEditedPoints.length > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Added or edited by you
                          </h3>
                          <ul className="space-y-2">
                            {userAddedOrEditedPoints.map((p) => (
                              <li key={p.id} className="flex items-start gap-2.5 text-sm text-slate-900">
                                <span
                                  aria-hidden="true"
                                  className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded border-2 border-slate-400 bg-white"
                                />
                                <span>
                                  {p.statement}{" "}
                                  <span className="text-xs text-slate-500">
                                    (
                                    {p.source === "user"
                                      ? "Added by you"
                                      : p.userMarkedConfirmed
                                        ? "Marked confirmed by you"
                                        : "Edited by you"}
                                    )
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* QUESTIONS TAB */}
              {activeTab === "questions" && (
                <div className="space-y-3">
                  {questions.length === 0 ? (
                    <div className="rounded-lg border border-slate-200 bg-white p-6 text-center">
                      <p className="text-sm font-medium text-slate-800">
                        No open questions — everything is covered.
                      </p>
                    </div>
                  ) : (
                    <>
                      <ol className="space-y-2.5">
                        {visibleQuestions.map((q, idx) => (
                          <li
                            key={q.id}
                            className="rounded-lg border border-slate-200 bg-white p-3.5"
                          >
                            {editingQuestionId === q.id ? (
                              <div className="space-y-2">
                                <input
                                  type="text"
                                  value={draftQuestionText}
                                  onChange={(e) => setDraftQuestionText(e.target.value)}
                                  aria-label="Edit question"
                                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveQuestionEdit(q.id)}
                                    className="rounded bg-blue-700 px-3 py-1 text-xs font-semibold text-white"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingQuestionId(null)}
                                    className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                <p className="text-sm text-slate-900">
                                  <span className="mr-2 font-semibold text-slate-500">
                                    {idx + 1}.
                                  </span>
                                  {q.question}
                                </p>
                                <div className="flex shrink-0 items-center gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => handleMoveQuestion(idx, -1)}
                                    disabled={idx === 0}
                                    aria-label={`Move question ${idx + 1} up`}
                                    className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveQuestion(idx, 1)}
                                    disabled={idx === questions.length - 1}
                                    aria-label={`Move question ${idx + 1} down`}
                                    className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                                  >
                                    ↓
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingQuestionId(q.id);
                                      setDraftQuestionText(q.question);
                                    }}
                                    className="font-medium text-slate-600 hover:text-blue-700"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveQuestion(q.id)}
                                    className="font-medium text-slate-500 hover:text-rose-700"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            )}
                          </li>
                        ))}
                      </ol>

                      {questions.length > 7 && (
                        <button
                          type="button"
                          onClick={() => setShowAllQuestions((v) => !v)}
                          className="text-xs font-semibold text-blue-700 hover:underline"
                        >
                          {showAllQuestions
                            ? "Show top 7 questions"
                            : `Show all ${questions.length} questions`}
                        </button>
                      )}
                    </>
                  )}

                  {!addingQuestion ? (
                    <button
                      type="button"
                      onClick={() => setAddingQuestion(true)}
                      className="mt-2 block rounded-lg border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-700 hover:text-blue-700"
                    >
                      + Add a question
                    </button>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
                      <label
                        htmlFor="new-question-input"
                        className="block text-xs font-medium text-slate-700"
                      >
                        New question
                      </label>
                      <input
                        id="new-question-input"
                        type="text"
                        value={newQuestionText}
                        onChange={(e) => setNewQuestionText(e.target.value)}
                        placeholder="e.g. Do you need multi-language support?"
                        className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-900"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleAddQuestion}
                          className="rounded bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Add question
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingQuestion(false);
                            setNewQuestionText("");
                          }}
                          className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Add the client's reply section below the questions */}
                  <div className="mt-6 rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Add the client&apos;s reply
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Paste what your client replied. Confirmed answers will update the brief,
                        and your own edits won&apos;t be overwritten.
                      </p>
                    </div>
                    <label htmlFor="client-reply-input" className="sr-only">
                      Client&apos;s reply
                    </label>
                    <textarea
                      id="client-reply-input"
                      rows={4}
                      value={replyDraft}
                      onChange={(e) => {
                        setReplyDraft(e.target.value);
                        if (replyError) setReplyError(null);
                      }}
                      disabled={isUpdatingReply}
                      placeholder="Paste the client's reply here…"
                      className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-100"
                    />
                    {replyError && (
                      <div
                        role="alert"
                        className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
                      >
                        {replyError}
                      </div>
                    )}
                    {isUpdatingReply && (
                      <div
                        role="status"
                        className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900"
                      >
                        Checking the client&apos;s reply…
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleApplyReply()}
                      disabled={isUpdatingReply}
                      className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
                    >
                      {isUpdatingReply ? "Updating…" : "Update brief from reply"}
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Original message (left on desktop, second/collapsible on mobile) */}
            <div className="order-2 lg:order-1 lg:col-span-5">
              <OriginalMessagePanel
                originalText={reviewedText}
                replyText={lastReplyText || undefined}
                activeRange={activeRange}
                mobileOpen={mobileOriginalOpen}
                onToggleMobile={() => setMobileOriginalOpen((v) => !v)}
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
