import { NextRequest, NextResponse } from "next/server";
import { callGeminiForAnalysisWithMeta } from "@/lib/ai/gemini";
import { runBasicMode } from "@/lib/engine/basicMode";
import { buildAnalyseResult } from "@/lib/engine/pipeline";
import { runQuoteCheck } from "@/lib/engine/quoteCheck";
import { redactSensitiveInfo } from "@/lib/engine/redact";
import { AnalyseRequestSchema } from "@/lib/engine/types";
import { findUncoveredParts, looksLikeProjectDetail } from "@/lib/engine/uncovered";
import { checkRateLimit } from "@/lib/rateLimit";

export const maxDuration = 30;

const MIN_CHARS = 20;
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

  const parsed = AnalyseRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please send a valid text field." }, { status: 400 });
  }

  const trimmed = parsed.data.text.trim();
  if (trimmed.length < MIN_CHARS) {
    return NextResponse.json(
      { error: `Please enter at least ${MIN_CHARS} characters so there is enough detail to review.` },
      { status: 400 },
    );
  }

  if (trimmed.length > MAX_CHARS) {
    return NextResponse.json(
      { error: `Message is too long. Please keep it under ${MAX_CHARS} characters.` },
      { status: 400 },
    );
  }

  // Server-side safety net: hide emails and phone numbers without changing character positions.
  // Never log client text.
  const safeText = redactSensitiveInfo(parsed.data.text);

  const { response: aiResponse, modelUsed, errorStatus } =
    await callGeminiForAnalysisWithMeta(safeText);
  const elapsedMs = Date.now() - startMs;
  const statusTag = errorStatus !== undefined ? ` errorStatus=${errorStatus}` : "";

  if (!aiResponse) {
    console.info(`[analyse] model=none mode=basic durationMs=${elapsedMs}${statusTag}`);
    return NextResponse.json(runBasicMode(safeText));
  }

  // Second AI pass for any project-like details the first pass skipped, inside the 25s limit
  let mergedAiResponse = aiResponse;
  const initialChecked = runQuoteCheck(safeText, aiResponse.points);
  const initialUncovered = findUncoveredParts(safeText, initialChecked).filter((u) =>
    looksLikeProjectDetail(u.text),
  );
  const remainingMs = 24_500 - (Date.now() - startMs);

  if (initialUncovered.length > 0 && remainingMs > 3_500) {
    const secondPrompt = initialUncovered.map((u) => u.text).join("\n");
    const { response: secondAi } = await callGeminiForAnalysisWithMeta(secondPrompt, {
      totalBudgetMs: Math.min(8_000, remainingMs),
    });
    if (secondAi && secondAi.points.length > 0) {
      mergedAiResponse = {
        isWebsiteProject: aiResponse.isWebsiteProject || secondAi.isWebsiteProject,
        points: [...aiResponse.points, ...secondAi.points],
        conflicts: [...aiResponse.conflicts, ...secondAi.conflicts],
      };
    }
  }

  console.info(`[analyse] model=${modelUsed} mode=full durationMs=${Date.now() - startMs}${statusTag}`);
  return NextResponse.json(buildAnalyseResult(safeText, mergedAiResponse));
}
