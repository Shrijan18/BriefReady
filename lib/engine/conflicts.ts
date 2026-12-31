import { findUncertainMatches, findVagueMatches } from "./lexicon";
import { findQuoteInText, NEGATIVE_REGEX, stripTrailingPeriod } from "./quoteCheck";
import type { AISuggestedConflict, Point } from "./types";

const PAGE_NAMES_REGEX =
  /\b(?:home|about|contact|menu|pricing|services|blog|gallery|faq|trainers|courses|fees|products|projects|testimonials|team|portfolio)\b/gi;

const ONE_PAGE_REGEX = /\b(?:one|single)[\s-]*page\b/i;
const DRAFT_MILESTONE_REGEX = /\b(?:first\s+draft|draft|mockup|prototype|preview|first\s+version)\b/i;
const VAGUE_URGENCY_REGEX = /\b(?:asap|urgent|soon|quickly|quick|fast|jaldi|jaldi\s+se)\b/i;

const CLIENT_PROVIDES_TEXT_REGEX =
  /\b(?:i\s+will|i'll|we\s+will|we'll|client\s+will|main)\b.*\b(?:send|provide|write|give|bhej)\b/i;
const BUILDER_WRITES_TEXT_REGEX =
  /\b(?:you|builder|freelancer|aap)\b.*\b(?:write|create|do\s+it|likh)\b|\bplease\s+write\b/i;

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function extractNormalizedDate(value: string): string | null {
  // Match "20 January", "20 Jan", "January 20", "15-01-2027", "15/01"
  const dayMonth = value.match(
    /\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i,
  );
  if (dayMonth) {
    const day = Number(dayMonth[1]);
    const month = MONTHS[dayMonth[2].toLowerCase()];
    if (day && month) return `${day}-${month}`;
  }

  const monthDay = value.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/i,
  );
  if (monthDay) {
    const month = MONTHS[monthDay[1].toLowerCase()];
    const day = Number(monthDay[2]);
    if (day && month) return `${day}-${month}`;
  }

  const numeric = value.match(/\b(\d{1,2})[-/](\d{1,2})(?:[-/]\d{2,4})?\b/);
  if (numeric) {
    return `${Number(numeric[1])}-${Number(numeric[2])}`;
  }

  return null;
}

function linkConflict(pointA: Point, pointB: Point, reason: string): void {
  const quoteA = stripTrailingPeriod(pointA.quote ?? pointA.statement);
  const quoteB = stripTrailingPeriod(pointB.quote ?? pointB.statement);
  const question = `You mentioned "${quoteA}" and also "${quoteB}". Which one should we follow?`;

  pointA.label = "unclear";
  pointB.label = "unclear";

  // Keep only one reason per conflict, not duplicates
  if (pointA.reasons.length === 0) pointA.reasons.push(reason);
  if (pointB.reasons.length === 0) pointB.reasons.push(reason);

  pointA.conflictWith = Array.from(new Set([...(pointA.conflictWith ?? []), pointB.id]));
  pointB.conflictWith = Array.from(new Set([...(pointB.conflictWith ?? []), pointA.id]));

  pointA.question = question;
  pointB.question = question;
}

function countDistinctPageNames(text: string): number {
  const matches = text.toLowerCase().match(PAGE_NAMES_REGEX);
  return matches ? new Set(matches).size : 0;
}

/**
 * Detects rule-based conflicts and validates AI-suggested conflicts.
 * Also resolves false conflicts (ASAP + specific date, same date in two formats,
 * negated client text + builder writes it).
 */
export function applyConflictAlerts(
  text: string,
  points: Point[],
  aiConflicts: AISuggestedConflict[] = [],
): Point[] {
  const cloned: Point[] = points.map((p) => ({
    ...p,
    reasons: [...p.reasons],
    conflictWith: p.conflictWith ? [...p.conflictWith] : undefined,
  }));

  // If a Confirmed deadline with a specific date exists, suppress vague ASAP/jaldi deadline points
  // so we don't flag a conflict or ask for the deadline again.
  const hasConfirmedDateDeadline = cloned.some(
    (p) =>
      p.topic === "deadline" &&
      p.label === "confirmed" &&
      extractNormalizedDate(`${p.quote ?? ""} ${p.statement}`) !== null,
  );
  const filtered = hasConfirmedDateDeadline
    ? cloned.filter(
        (p) =>
          !(
            p.topic === "deadline" &&
            p.label === "unclear" &&
            VAGUE_URGENCY_REGEX.test(`${p.quote ?? ""} ${p.statement}`) &&
            extractNormalizedDate(`${p.quote ?? ""} ${p.statement}`) === null &&
            findUncertainMatches(`${p.quote ?? ""}`).length === 0
          ),
      )
    : cloned;

  // Rule 1: "one-page" / "single-page" site with 2+ named separate pages
  const onePagePoints = filtered.filter(
    (p) => p.topic === "pages" && ONE_PAGE_REGEX.test(`${p.quote ?? ""} ${p.statement}`),
  );
  const multiNamedPagePoints = filtered.filter(
    (p) =>
      p.topic === "pages" &&
      countDistinctPageNames(`${p.quote ?? ""} ${p.statement}`) >= 2,
  );
  for (const op of onePagePoints) {
    for (const mp of multiNamedPagePoints) {
      if (op.id !== mp.id) {
        linkConflict(
          op,
          mp,
          "A one-page website conflicts with having multiple separate pages.",
        );
      }
    }
  }

  // Rule 2: Two genuinely different launch deadlines (ignoring draft milestones, ASAP, and same date)
  const launchDeadlines = filtered.filter(
    (p) =>
      p.topic === "deadline" &&
      p.label !== "missing" &&
      !DRAFT_MILESTONE_REGEX.test(`${p.quote ?? ""} ${p.statement}`) &&
      !(
        VAGUE_URGENCY_REGEX.test(`${p.quote ?? ""} ${p.statement}`) &&
        extractNormalizedDate(`${p.quote ?? ""} ${p.statement}`) === null
      ),
  );
  if (launchDeadlines.length >= 2) {
    for (let i = 0; i < launchDeadlines.length; i++) {
      for (let j = i + 1; j < launchDeadlines.length; j++) {
        const a = launchDeadlines[i];
        const b = launchDeadlines[j];
        const dateA = extractNormalizedDate(`${a.quote ?? ""} ${a.statement}`);
        const dateB = extractNormalizedDate(`${b.quote ?? ""} ${b.statement}`);
        if (dateA && dateB && dateA === dateB) {
          continue; // Same actual date (e.g. "20 January" and "20 Jan") -> no conflict
        }
        if ((a.quote ?? a.statement).toLowerCase() !== (b.quote ?? b.statement).toLowerCase()) {
          linkConflict(a, b, "Two different deadlines were mentioned.");
        }
      }
    }
  }

  // Rule 3: Client providing content AND asking builder to write it (check negatives first!)
  const textPoints = filtered.filter((p) => p.topic === "content_text" && p.label !== "missing");
  const clientText = textPoints.filter((p) => {
    const combined = `${p.quote ?? ""} ${p.statement}`;
    if (NEGATIVE_REGEX.test(combined)) return false; // e.g. "We will not write the text" -> NOT client providing text
    return CLIENT_PROVIDES_TEXT_REGEX.test(combined);
  });
  const builderText = textPoints.filter((p) =>
    BUILDER_WRITES_TEXT_REGEX.test(`${p.quote ?? ""} ${p.statement}`),
  );
  for (const ct of clientText) {
    for (const bt of builderText) {
      if (ct.id !== bt.id) {
        linkConflict(
          ct,
          bt,
          "Unclear whether the client or the builder is writing the text.",
        );
      }
    }
  }

  // AI-suggested conflicts: accept only if both quotes exist in text and do not overlap.
  // If a point for either valid quote is missing, create it.
  for (let i = 0; i < aiConflicts.length; i++) {
    const conflict = aiConflicts[i];
    const matchA = findQuoteInText(text, conflict.quoteA);
    const matchB = findQuoteInText(text, conflict.quoteB);
    if (!matchA || !matchB) continue;

    const overlaps = matchA.start < matchB.end && matchA.end > matchB.start;
    if (overlaps) continue;

    // Guard against false AI conflict on identical dates
    const dateA = extractNormalizedDate(matchA.quote);
    const dateB = extractNormalizedDate(matchB.quote);
    if (dateA && dateB && dateA === dateB) continue;

    let ptA: Point | undefined = filtered.find(
      (p) =>
        p.start !== undefined &&
        p.end !== undefined &&
        p.start <= matchA.end &&
        p.end >= matchA.start,
    );
    let ptB: Point | undefined = filtered.find(
      (p) =>
        p.id !== ptA?.id &&
        p.start !== undefined &&
        p.end !== undefined &&
        p.start <= matchB.end &&
        p.end >= matchB.start,
    );

    if (!ptA) {
      const vague = findVagueMatches(matchA.quote);
      ptA = {
        id: `conflict-pt-${filtered.length + 1}`,
        topic: ptB?.topic ?? vague[0]?.topic ?? "other",
        statement: matchA.quote,
        label: "unclear",
        source: "request",
        quote: matchA.quote,
        start: matchA.start,
        end: matchA.end,
        reasons: [],
        editedByUser: false,
      };
      filtered.push(ptA);
    }

    if (!ptB) {
      const vague = findVagueMatches(matchB.quote);
      ptB = {
        id: `conflict-pt-${filtered.length + 1}`,
        topic: ptA.topic ?? vague[0]?.topic ?? "other",
        statement: matchB.quote,
        label: "unclear",
        source: "request",
        quote: matchB.quote,
        start: matchB.start,
        end: matchB.end,
        reasons: [],
        editedByUser: false,
      };
      filtered.push(ptB);
    }

    linkConflict(ptA, ptB, conflict.reason);
  }

  return filtered;
}
