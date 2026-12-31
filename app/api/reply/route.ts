import { NextRequest, NextResponse } from "next/server";
import { callGeminiForReplyWithMeta } from "@/lib/ai/gemini";
import { redactSensitiveInfo } from "@/lib/engine/redact";
import { applyClientReply } from "@/lib/engine/replyUpdate";
import { ReplyRequestSchema } from "@/lib/engine/types";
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

  const confirmedPoints = parsed.data.existingPoints.filter((p) => p.label === "confirmed");

  const { response: aiReply, modelUsed, errorStatus } = await callGeminiForReplyWithMeta({
    originalText: safeOriginal,
    replyText: safeReply,
    openQuestions: parsed.data.openQuestions,
    confirmedPoints,
  });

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

  console.info(`[reply] model=${modelUsed} mode=full durationMs=${elapsedMs}${statusTag}`);
  const updated = applyClientReply({
    replyText: safeReply,
    existingPoints: parsed.data.existingPoints,
    openQuestions: parsed.data.openQuestions,
    aiReply,
  });

  return NextResponse.json({
    mode: "full",
    ...updated,
  });
}
