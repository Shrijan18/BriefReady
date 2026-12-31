import { NextRequest, NextResponse } from "next/server";
import { callGeminiForAnalysis } from "@/lib/ai/gemini";
import { runBasicMode } from "@/lib/engine/basicMode";
import { buildAnalyseResult } from "@/lib/engine/pipeline";
import { redactSensitiveInfo } from "@/lib/engine/redact";
import { AnalyseRequestSchema } from "@/lib/engine/types";
import { checkRateLimit } from "@/lib/rateLimit";

export const maxDuration = 60;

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

  const aiResponse = await callGeminiForAnalysis(safeText);
  if (!aiResponse) {
    return NextResponse.json(runBasicMode(safeText));
  }

  return NextResponse.json(buildAnalyseResult(safeText, aiResponse));
}
