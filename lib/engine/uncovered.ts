import type { Point, UncoveredPart } from "./types";

const GREETING_OR_FILLER_REGEX =
  /^(?:hi+|hello+|hey+|good\s+(?:morning|afternoon|evening|night|day)|have\s+a\s+(?:nice|good)\s+(?:day|week|weekend)|thanks?(?:\s+you)?(?:\s+so\s+much|\s+a\s+lot)?|thank\s+you|good\s+question|sounds?\s+good|nice,?\s*thanks?|okay|ok|sure|please)[!.,\s]*$/i;

const DETAIL_HINT_REGEX =
  /\b(?:website|site|web|page|pages|home|about|contact|menu|blog|shop|store|gallery|pricing|services|form|button|whatsapp|payment|booking|login|cart|checkout|order|photo|photos|image|images|logo|text|content|write|domain|hosting|server|budget|cost|price|rs|inr|rupees|deadline|launch|live|date|jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|september|oct|october|nov|november|dec|december|approve|approval|style|design|modern|simple|audience|customers|users|nahi|chahiye|bhej|dunga|likh|banwani|banana)\b|\d{2,}/i;

/**
 * Splits text into sentence/clause spans and returns parts not covered by any
 * verified point quote. Ignores greetings, thanks, and very short fragments.
 */
export function findUncoveredParts(text: string, points: Point[]): UncoveredPart[] {
  const coveredSpans = points
    .filter((p) => p.start !== undefined && p.end !== undefined && p.end > p.start)
    .map((p) => ({ start: p.start!, end: p.end! }));

  const results: UncoveredPart[] = [];
  const regex = /[^.!?\n;]+[.!?]?/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const leading = raw.indexOf(trimmed);
    const start = match.index + leading;
    const end = start + trimmed.length;

    // Ignore greetings/thanks and very short fragments (< 8 chars or < 2 words)
    if (GREETING_OR_FILLER_REGEX.test(trimmed)) continue;
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    if (trimmed.length < 8 || wordCount < 2) continue;

    // Check if any point quote overlaps significantly with this segment
    const isCovered = coveredSpans.some((span) => {
      const overlapStart = Math.max(start, span.start);
      const overlapEnd = Math.min(end, span.end);
      if (overlapEnd <= overlapStart) return false;
      const overlapLen = overlapEnd - overlapStart;
      // Consider covered if the quote covers at least 40% of this segment or >= 10 chars
      return overlapLen >= Math.min(10, Math.floor(trimmed.length * 0.4));
    });

    if (!isCovered) {
      results.push({
        id: `uncovered-${start}-${end}`,
        text: trimmed,
        start,
        end,
      });
    }
  }

  return results;
}

export function looksLikeProjectDetail(fragment: string): boolean {
  return DETAIL_HINT_REGEX.test(fragment);
}
