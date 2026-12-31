import { findUncertainMatches, findVagueMatches } from "./lexicon";
import type { AISuggestedPoint, Label, Point, Source } from "./types";

interface NormalizedText {
  normalized: string;
  normToOrigStart: number[];
  normToOrigEnd: number[];
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case "“":
    case "”":
      return '"';
    case "‘":
    case "’":
      return "'";
    case "—":
    case "–":
    case "−":
      return "-";
    default:
      return ch.toLowerCase();
  }
}

function buildNormalizedText(input: string): NormalizedText {
  let normalized = "";
  const normToOrigStart: number[] = [];
  const normToOrigEnd: number[] = [];
  let inWhitespace = false;

  for (let i = 0; i < input.length; ) {
    const codePoint = input.codePointAt(i)!;
    const charLen = codePoint > 0xffff ? 2 : 1;
    const rawChar = input.slice(i, i + charLen);

    if (/\s/.test(rawChar)) {
      if (!inWhitespace && normalized.length > 0) {
        normalized += " ";
        normToOrigStart.push(i);
        normToOrigEnd.push(i + charLen);
        inWhitespace = true;
      }
    } else {
      inWhitespace = false;
      const norm = normalizeChar(rawChar);
      for (let j = 0; j < norm.length; j++) {
        normalized += norm[j];
        normToOrigStart.push(i);
        normToOrigEnd.push(i + charLen);
      }
    }
    i += charLen;
  }

  if (normalized.endsWith(" ")) {
    normalized = normalized.slice(0, -1);
    normToOrigStart.pop();
    normToOrigEnd.pop();
  }

  return { normalized, normToOrigStart, normToOrigEnd };
}

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[\p{L}\p{N}_]/u.test(ch);
}

export interface QuoteMatch {
  quote: string;
  start: number;
  end: number;
}

export function findQuoteInText(text: string, candidateQuote: string): QuoteMatch | null {
  const normTarget = buildNormalizedText(text);
  const normCandidate = buildNormalizedText(candidateQuote).normalized;

  if (!normCandidate) return null;

  let searchFrom = 0;
  while (searchFrom <= normTarget.normalized.length - normCandidate.length) {
    const idx = normTarget.normalized.indexOf(normCandidate, searchFrom);
    if (idx === -1) return null;

    const origStart = normTarget.normToOrigStart[idx];
    const origEnd = normTarget.normToOrigEnd[idx + normCandidate.length - 1];

    const firstNormChar = normCandidate[0];
    const lastNormChar = normCandidate[normCandidate.length - 1];
    const charBefore = origStart > 0 ? text[origStart - 1] : undefined;
    const charAfter = origEnd < text.length ? text[origEnd] : undefined;

    const startOk = !isWordChar(firstNormChar) || !isWordChar(charBefore);
    const endOk = !isWordChar(lastNormChar) || !isWordChar(charAfter);

    if (startOk && endOk) {
      return {
        quote: text.slice(origStart, origEnd),
        start: origStart,
        end: origEnd,
      };
    }

    searchFrom = idx + 1;
  }

  return null;
}

const NUMBER_WORD_LIST = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
  "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
  "hundred", "thousand", "lakh", "lakhs", "crore", "crores", "million",
  "first", "second", "third", "fourth", "fifth",
  "january", "jan", "february", "feb", "march", "mar", "april", "apr", "may",
  "june", "jun", "july", "jul", "august", "aug", "september", "sep", "sept",
  "october", "oct", "november", "nov", "december", "dec",
];

const NUMBER_OR_DATE_REGEX = new RegExp(
  `\\b(?:\\d+(?:[.,:/-]\\d+)*|${NUMBER_WORD_LIST.join("|")})\\b`,
  "gi",
);

function extractNumberAndDateTokens(value: string): string[] {
  const matches = value.toLowerCase().match(NUMBER_OR_DATE_REGEX);
  return matches ?? [];
}

function hasInventedNumberOrDate(statement: string, quote: string): boolean {
  const stmtTokens = extractNumberAndDateTokens(statement);
  if (stmtTokens.length === 0) return false;
  const quoteTokens = new Set(extractNumberAndDateTokens(quote));
  return stmtTokens.some((token) => !quoteTokens.has(token));
}

const NEGATIVE_REGEX =
  /\b(?:no|not|don't|dont|doesn't|doesnt|didn't|didnt|won't|wont|can't|cant|cannot|without|never|neither|nor|nahi|nahin|na|mat)\b/i;

function lostNegative(statement: string, quote: string): boolean {
  return NEGATIVE_REGEX.test(quote) && !NEGATIVE_REGEX.test(statement);
}

const CLAUSE_BREAK_REGEX = /[.!?\n;,]/;

function getClauseBounds(text: string, start: number, end: number): { clauseStart: number; clauseEnd: number } {
  let clauseStart = start;
  while (clauseStart > 0 && !CLAUSE_BREAK_REGEX.test(text[clauseStart - 1])) {
    clauseStart--;
  }

  let clauseEnd = end;
  while (clauseEnd < text.length && !CLAUSE_BREAK_REGEX.test(text[clauseEnd])) {
    clauseEnd++;
  }

  return { clauseStart, clauseEnd };
}

function findTrailingUncertainReason(text: string, end: number): string | null {
  const after = text.slice(end);
  const leadingPunctuation = after.match(/^[\s,:-]*/)?.[0] ?? "";
  const rest = after.slice(leadingPunctuation.length);
  if (!rest) return null;

  const uncertainInRest = findUncertainMatches(rest);
  const directFollow = uncertainInRest.find((m) => m.start === 0);
  return directFollow ? directFollow.reason : null;
}

function makeId(prefix: string, index: number): string {
  return `${prefix}-${index + 1}`;
}

export interface RunQuoteCheckOptions {
  source?: Source;
  conflictQuotes?: Set<string>;
}

export function runQuoteCheck(
  text: string,
  suggestedPoints: AISuggestedPoint[],
  options: RunQuoteCheckOptions = {},
): Point[] {
  const source: Source = options.source ?? "request";
  const conflictQuotes = options.conflictQuotes ?? new Set<string>();
  const checked: Point[] = [];

  for (let i = 0; i < suggestedPoints.length; i++) {
    const suggestion = suggestedPoints[i];
    const match = findQuoteInText(text, suggestion.quote);

    // Rule 2: Quote not found -> remove the point
    if (!match) {
      continue;
    }

    let statement = suggestion.statement.trim();

    // Rule 3: New numbers or dates -> replace with client's exact words
    if (hasInventedNumberOrDate(statement, match.quote)) {
      statement = match.quote;
    }

    // Rule 4: Lost negative -> replace with client's exact words
    if (lostNegative(statement, match.quote)) {
      statement = match.quote;
    }

    const reasons: string[] = [];
    let question: string | undefined;

    // Rule 5a: Vague or uncertain words inside the quote itself
    const vagueInQuote = findVagueMatches(match.quote);
    for (const v of vagueInQuote) {
      if (!reasons.includes(v.reason)) reasons.push(v.reason);
      if (!question && v.question) question = v.question;
    }

    const uncertainInQuote = findUncertainMatches(match.quote);
    for (const u of uncertainInQuote) {
      if (!reasons.includes(u.reason)) reasons.push(u.reason);
    }

    // Rule 5b: Check the rest of the same clause and directly following phrase for UNCERTAIN words only
    const { clauseStart, clauseEnd } = getClauseBounds(text, match.start, match.end);
    const clauseText = text.slice(clauseStart, clauseEnd);
    const uncertainInClause = findUncertainMatches(clauseText);
    for (const u of uncertainInClause) {
      if (!reasons.includes(u.reason)) reasons.push(u.reason);
    }

    const trailingReason = findTrailingUncertainReason(text, match.end);
    if (trailingReason && !reasons.includes(trailingReason)) {
      reasons.push(trailingReason);
    }

    // Rule 6: Conflict check
    const inConflict = conflictQuotes.has(match.quote);
    if (inConflict) {
      reasons.push("This conflicts with another part of the client's message.");
    }

    // Rule 7: Label decision
    const label: Label = reasons.length > 0 ? "unclear" : "confirmed";

    checked.push({
      id: makeId("pt", checked.length),
      topic: suggestion.topic,
      statement,
      label,
      source,
      quote: match.quote,
      start: match.start,
      end: match.end,
      reasons,
      question,
      editedByUser: false,
    });
  }

  // Add an Unclear point for any vague word in the text that no point covers
  const allVague = findVagueMatches(text);
  for (const vague of allVague) {
    const isCovered = checked.some(
      (p) =>
        p.start !== undefined &&
        p.end !== undefined &&
        vague.start >= p.start &&
        vague.end <= p.end,
    );
    if (!isCovered) {
      checked.push({
        id: makeId("vague", checked.length),
        topic: vague.topic,
        statement: `Unclear wording: "${vague.matchedText}"`,
        label: "unclear",
        source,
        quote: vague.matchedText,
        start: vague.start,
        end: vague.end,
        reasons: [vague.reason],
        question: vague.question,
        editedByUser: false,
      });
    }
  }

  // Merge duplicates that share a topic and overlapping quotes, keeping the more cautious label
  const merged = mergeOverlappingPoints(checked);
  return enforceConfirmedHasQuote(text, merged);
}

function mergeOverlappingPoints(points: Point[]): Point[] {
  const result: Point[] = [];

  for (const point of points) {
    const existingIdx = result.findIndex(
      (other) =>
        other.topic === point.topic &&
        other.start !== undefined &&
        other.end !== undefined &&
        point.start !== undefined &&
        point.end !== undefined &&
        point.start < other.end &&
        point.end > other.start,
    );

    if (existingIdx === -1) {
      result.push(point);
      continue;
    }

    const existing = result[existingIdx];
    const labelPriority: Record<Label, number> = {
      missing: 0,
      unclear: 1,
      confirmed: 2,
    };

    const keepLabel =
      labelPriority[point.label] < labelPriority[existing.label]
        ? point.label
        : existing.label;

    const combinedReasons = Array.from(new Set([...existing.reasons, ...point.reasons]));
    const keepLongerQuote =
      (point.quote?.length ?? 0) > (existing.quote?.length ?? 0) ? point : existing;

    result[existingIdx] = {
      ...existing,
      label: keepLabel,
      quote: keepLongerQuote.quote,
      start: keepLongerQuote.start,
      end: keepLongerQuote.end,
      reasons: combinedReasons,
      question: existing.question ?? point.question,
    };
  }

  return result;
}

/**
 * Final safety guard: no point may have label "confirmed" unless it has a
 * quote that is genuinely present in the source text.
 */
export function enforceConfirmedHasQuote(text: string, points: Point[]): Point[] {
  return points.map((point) => {
    if (point.label !== "confirmed") {
      return point;
    }
    if (!point.quote || point.quote.trim().length === 0) {
      return {
        ...point,
        label: "unclear",
        reasons: Array.from(
          new Set([...point.reasons, "No matching quote was found in the client's message."]),
        ),
      };
    }

    const match = findQuoteInText(text, point.quote);
    if (!match) {
      return {
        ...point,
        label: "unclear",
        reasons: Array.from(
          new Set([...point.reasons, "The quote could not be verified in the client's message."]),
        ),
      };
    }

    return {
      ...point,
      quote: match.quote,
      start: match.start,
      end: match.end,
    };
  });
}
