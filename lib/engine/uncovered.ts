import type { Point, UncoveredPart } from "./types";

const GREETING_OR_FILLER_REGEX =
  /^(?:hi+|hello+|hey+|good\s+(?:morning|afternoon|evening|night|day)|have\s+a\s+(?:nice|good)\s+(?:day|week|weekend)|thanks?(?:\s+you)?(?:\s+so\s+much|\s+a\s+lot)?|thank\s+you|good\s+question|sounds?\s+good|nice,?\s*thanks?|okay|ok|sure|please|mujhe\s+chahiye)[!.,\s]*$/i;

const HAND_BACK_FRAGMENT_REGEX =
  /\b(?:aap\s+decide\s+karo|aap\s+dekh\s+lo|jo\s+theek\s+lage|you\s+decide|up\s+to\s+you|anything\s+is\s+fine|whichever\s+is\s+better)\b/i;

const DETAIL_HINT_REGEX =
  /\b(?:website|site|web|page|pages|home|about|contact|menu|blog|shop|store|gallery|pricing|services|form|button|whatsapp|payment|booking|calendar|login|cart|checkout|order|photo|photos|image|images|logo|text|content|write|domain|hosting|server|budget|cost|price|rs|inr|rupees|deadline|launch|live|date|jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|september|oct|october|nov|november|dec|december|approve|approval|style|design|modern|simple|audience|customers|users|nahi|chahiye|bhej|dunga|likh|banwani|banana)\b|\d{2,}/i;

const LEADING_FILLER_REGEX =
  /^(?:[,;:\s]+|(?:hi+|hello+|hey+|and|or|but|also|please|aur|bhi)\b|(?:i|we)\s+(?:need|want)(?:\s+(?:a|an|the))?\b|please\s+(?:make|add|create|build)\b|mujhe\s+chahiye\b)+/i;
const TRAILING_FILLER_REGEX =
  /(?:[,;:\s.!?]+|(?:and|or|but|also|please|aur|bhi)\b|mujhe\s+chahiye\b)+$/i;

function cleanRemainder(raw: string): { text: string; offsetStart: number } {
  let s = raw;
  let offsetStart = 0;

  while (true) {
    const m = s.match(LEADING_FILLER_REGEX);
    if (!m || m[0].length === 0) break;
    offsetStart += m[0].length;
    s = s.slice(m[0].length);
  }

  while (true) {
    const m = s.match(TRAILING_FILLER_REGEX);
    if (!m || m[0].length === 0) break;
    s = s.slice(0, s.length - m[0].length);
  }

  return { text: s.trim(), offsetStart };
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[\p{L}\p{N}_]/u.test(ch));
}

/**
 * Splits text into sentence/clause spans, subtracts all quoted spans without
 * ever cutting a word, strips greetings/filler from both ends, and returns
 * remaining chunks of 3+ words that look like a real project detail.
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
    if (HAND_BACK_FRAGMENT_REGEX.test(trimmed)) continue;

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
      let sStart = slice.start;
      let sEnd = slice.end;

      // Never cut a word at a slice boundary
      if (sStart > 0 && isWordChar(text[sStart - 1]) && isWordChar(text[sStart])) {
        while (sStart < sEnd && isWordChar(text[sStart])) sStart++;
      }
      if (sEnd < text.length && isWordChar(text[sEnd - 1]) && isWordChar(text[sEnd])) {
        while (sEnd > sStart && isWordChar(text[sEnd - 1])) sEnd--;
      }
      if (sEnd <= sStart) continue;

      const sliceText = text.slice(sStart, sEnd);
      const { text: cleaned, offsetStart } = cleanRemainder(sliceText);
      if (!cleaned || GREETING_OR_FILLER_REGEX.test(cleaned)) continue;
      if (HAND_BACK_FRAGMENT_REGEX.test(cleaned)) continue;
      if (!looksLikeProjectDetail(cleaned)) continue;

      const words = cleaned.split(/\s+/).filter(Boolean);
      const isWholeSegment = sStart === segStart && sEnd === segEnd;
      const minWords = isWholeSegment ? 2 : 3;
      if (words.length < minWords || cleaned.length < 8) continue;

      const start = sStart + offsetStart;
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
