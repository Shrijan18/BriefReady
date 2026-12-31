import { NextRequest, NextResponse } from "next/server";
import { callGeminiForAnalysisWithMeta, callGeminiForReplyWithMeta } from "@/lib/ai/gemini";
import { buildAnalyseResult } from "@/lib/engine/pipeline";
import { runQuoteCheck } from "@/lib/engine/quoteCheck";
import { redactSensitiveInfo } from "@/lib/engine/redact";
import { applyClientReply } from "@/lib/engine/replyUpdate";
import { ReplyRequestSchema, type Point } from "@/lib/engine/types";
import { findUncoveredParts, looksLikeProjectDetail } from "@/lib/engine/uncovered";
import { checkRateLimit } from "@/lib/rateLimit";

export const maxDuration = 30;

const MIN_REPLY_CHARS = 2;
const MAX_CHARS = 6000;

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const startMs = Date.now();
  const ip = getClientIp(request);
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many requests. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
      },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = ReplyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please send valid reply data." }, { status: 400 });
  }

  const trimmedReply = parsed.data.replyText.trim();
  if (trimmedReply.length < MIN_REPLY_CHARS) {
    return NextResponse.json(
      { error: "Please paste the client's reply before updating." },
      { status: 400 },
    );
  }

  if (trimmedReply.length > MAX_CHARS) {
    return NextResponse.json(
      { error: `Reply is too long. Please keep it under ${MAX_CHARS} characters.` },
      { status: 400 },
    );
  }

  // Server-side safety net: hide emails and phone numbers without changing character positions.
  // Never log client text.
  const safeReply = redactSensitiveInfo(parsed.data.replyText);
  const safeOriginal = redactSensitiveInfo(parsed.data.originalText);

  let workingPoints: Point[] = parsed.data.existingPoints;
  let workingQuestions = parsed.data.openQuestions;
  let upgradedFromBasic = false;

  const wasBasic =
    parsed.data.previousMode === "basic" ||
    workingPoints.some((p) => p.id.startsWith("basic-"));

  if (wasBasic && safeOriginal.trim().length >= 20) {
    const { response: aiOriginal, errorStatus: origErr } =
      await callGeminiForAnalysisWithMeta(safeOriginal, { totalBudgetMs: 12_000 });

    if (!aiOriginal) {
      const elapsedMs = Date.now() - startMs;
      console.info(
        `[reply] model=none mode=unavailable durationMs=${elapsedMs} errorStatus=${origErr ?? "none"}`,
      );
      return NextResponse.json({
        mode: "unavailable",
        points: parsed.data.existingPoints,
        questions: parsed.data.openQuestions,
      });
    }

    const fullOriginal = buildAnalyseResult(safeOriginal, aiOriginal);
    const preservedUserPoints = workingPoints.filter(
      (p) => p.editedByUser || p.source === "user" || p.userMarkedConfirmed,
    );
    const preservedTopics = new Set(preservedUserPoints.map((p) => p.topic));

    workingPoints = [
      ...fullOriginal.points.filter((p) => !preservedTopics.has(p.topic) || p.label !== "missing"),
      ...preservedUserPoints,
    ];
    workingQuestions = fullOriginal.questions;
    upgradedFromBasic = true;
  }

  const confirmedPoints = workingPoints.filter(
    (p) => p.label === "confirmed" && !p.userMarkedConfirmed,
  );
  const remainingBudget = Math.max(5_000, 24_500 - (Date.now() - startMs));

  const { response: aiReply, modelUsed, errorStatus } = await callGeminiForReplyWithMeta(
    {
      originalText: safeOriginal,
      replyText: safeReply,
      openQuestions: workingQuestions,
      confirmedPoints,
    },
    { totalBudgetMs: remainingBudget },
  );

  const elapsedMs = Date.now() - startMs;
  const statusTag = errorStatus !== undefined ? ` errorStatus=${errorStatus}` : "";

  if (!aiReply) {
    console.info(`[reply] model=none mode=unavailable durationMs=${elapsedMs}${statusTag}`);
    return NextResponse.json({
      mode: "unavailable",
      points: parsed.data.existingPoints,
      questions: parsed.data.openQuestions,
    });
  }

  // Second AI pass if any project-like detail in the reply was skipped, inside the 25s limit
  let mergedAiReply = aiReply;
  const replyChecked = runQuoteCheck(
    safeReply,
    aiReply.answers.map((a) => ({ topic: a.topic, statement: a.statement, quote: a.quote })),
    { source: "reply", skipUncoveredVague: true },
  );
  const replyUncovered = findUncoveredParts(safeReply, replyChecked).filter((u) =>
    looksLikeProjectDetail(u.text),
  );
  const remainingAfterReply = 24_500 - (Date.now() - startMs);

  if (replyUncovered.length > 0 && remainingAfterReply > 3_500) {
    const { response: secondReply } = await callGeminiForReplyWithMeta(
      {
        originalText: safeOriginal,
        replyText: replyUncovered.map((u) => u.text).join("\n"),
        openQuestions: workingQuestions,
        confirmedPoints,
      },
      { totalBudgetMs: Math.min(8_000, remainingAfterReply) },
    );
    if (secondReply && secondReply.answers.length > 0) {
      mergedAiReply = {
        answers: [...aiReply.answers, ...secondReply.answers],
      };
    }
  }

  console.info(`[reply] model=${modelUsed} mode=full durationMs=${Date.now() - startMs}${statusTag}`);
  const updated = applyClientReply({
    replyText: safeReply,
    existingPoints: workingPoints,
    openQuestions: workingQuestions,
    aiReply: mergedAiReply,
  });

  return NextResponse.json({
    mode: "full",
    upgradedFromBasic,
    ...updated,
  });
}
