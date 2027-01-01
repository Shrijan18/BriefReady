import type { Point, UncoveredPart } from "./types";

const GREETING_OR_FILLER_REGEX =
  /^(?:hi+|hello+|hey+|good\s+(?:morning|afternoon|evening|night|day)|have\s+a\s+(?:nice|good)\s+(?:day|week|weekend)|thanks?(?:\s+you)?(?:\s+so\s+much|\s+a\s+lot)?|thank\s+you|good\s+question|sounds?\s+good|nice,?\s*thanks?|okay|ok|sure|please)[!.,\s]*$/i;

const DETAIL_HINT_REGEX =
  /\b(?:website|site|web|page|pages|home|about|contact|menu|blog|shop|store|gallery|pricing|services|form|button|whatsapp|payment|booking|calendar|login|cart|checkout|order|photo|photos|image|images|logo|text|content|write|domain|hosting|server|budget|cost|price|rs|inr|rupees|deadline|launch|live|date|jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|september|oct|october|nov|november|dec|december|approve|approval|style|design|modern|simple|audience|customers|users|nahi|chahiye|bhej|dunga|likh|banwani|banana)\b|\d{2,}/i;

const LEADING_JOINERS_REGEX =
  /^(?:[,;:\s]+|(?:and|or|but|also|please|aur|bhi)\b)+/i;
const TRAILING_JOINERS_REGEX =
  /(?:[,;:\s]+|(?:and|or|but|also|please|aur|bhi)\b)+$/i;

function cleanRemainder(raw: string): { text: string; offsetStart: number } {
  let s = raw;
  let offsetStart = 0;

  while (true) {
    const m = s.match(LEADING_JOINERS_REGEX);
    if (!m || m[0].length === 0) break;
    offsetStart += m[0].length;
    s = s.slice(m[0].length);
  }

  while (true) {
    const m = s.match(TRAILING_JOINERS_REGEX);
    if (!m || m[0].length === 0) break;
    s = s.slice(0, s.length - m[0].length);
  }

  return { text: s.trim(), offsetStart };
}

/**
 * Splits text into sentence/clause spans, subtracts all quoted spans, and
 * returns any remaining chunks of 3+ words (or >= 2 words if it clearly looks
 * like a project detail) that are not greetings/filler.
 */
export function findUncoveredParts(text: string, points: Point[]): UncoveredPart[] {
  const coveredSpans = points
    .filter((p) => p.start !== undefined && p.end !== undefined && p.end > p.start)
    .map((p) => ({ start: p.start!, end: p.end! }))
    .sort((a, b) => a.start - b.start);

  const results: UncoveredPart[] = [];
  const regex = /[^.!?\n;]+[.!?]?/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const leading = raw.indexOf(trimmed);
    const segStart = match.index + leading;
    const segEnd = segStart + trimmed.length;

    if (GREETING_OR_FILLER_REGEX.test(trimmed)) continue;

    // Subtract any quoted spans overlapping this segment
    let cursor = segStart;
    const slices: Array<{ start: number; end: number }> = [];

    for (const span of coveredSpans) {
      if (span.end <= cursor) continue;
      if (span.start >= segEnd) break;
      if (span.start > cursor) {
        slices.push({ start: cursor, end: Math.min(span.start, segEnd) });
      }
      cursor = Math.max(cursor, Math.min(span.end, segEnd));
    }
    if (cursor < segEnd) {
      slices.push({ start: cursor, end: segEnd });
    }

    for (const slice of slices) {
      const sliceText = text.slice(slice.start, slice.end);
      const { text: cleaned, offsetStart } = cleanRemainder(sliceText);
      if (!cleaned || GREETING_OR_FILLER_REGEX.test(cleaned)) continue;

      const words = cleaned.split(/\s+/).filter(Boolean);
      const isDetail = looksLikeProjectDetail(cleaned);
      // Require >= 3 words (or >= 2 words if it's an entire unquoted detail sentence)
      const minWords = slice.start === segStart && slice.end === segEnd ? 2 : 3;
      if (words.length < minWords || cleaned.length < 8) continue;
      if (!isDetail && words.length < 4) continue;

      const start = slice.start + offsetStart;
      const end = start + cleaned.length;
      results.push({
        id: `uncovered-${start}-${end}`,
        text: cleaned,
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
