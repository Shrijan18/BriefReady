import { findQuoteInText, stripTrailingPeriod } from "./quoteCheck";
import type { AISuggestedConflict, Point } from "./types";

const PAGE_NAMES_REGEX =
  /\b(?:home|about|contact|menu|pricing|services|blog|gallery|faq|trainers|courses|fees|products|projects|testimonials|team|portfolio)\b/gi;

const ONE_PAGE_REGEX = /\b(?:one|single)[\s-]*page\b/i;
const DRAFT_MILESTONE_REGEX = /\b(?:first\s+draft|draft|mockup|prototype|preview|first\s+version)\b/i;
const CLIENT_PROVIDES_TEXT_REGEX =
  /\b(?:i\s+will|i'll|we\s+will|we'll|client\s+will|main)\b.*\b(?:send|provide|write|give|bhej)\b/i;
const BUILDER_WRITES_TEXT_REGEX =
  /\b(?:you|builder|freelancer|aap)\b.*\b(?:write|create|do\s+it|likh)\b|\bplease\s+write\b/i;

function linkConflict(pointA: Point, pointB: Point, reason: string): void {
  const quoteA = stripTrailingPeriod(pointA.quote ?? pointA.statement);
  const quoteB = stripTrailingPeriod(pointB.quote ?? pointB.statement);
  const question = `You mentioned "${quoteA}" and also "${quoteB}". Which one should we follow?`;

  pointA.label = "unclear";
  pointB.label = "unclear";

  if (!pointA.reasons.includes(reason)) pointA.reasons.push(reason);
  if (!pointB.reasons.includes(reason)) pointB.reasons.push(reason);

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
 * Both conflicting points become Unclear and share a conflict question.
 */
export function applyConflictAlerts(
  text: string,
  points: Point[],
  aiConflicts: AISuggestedConflict[] = [],
): Point[] {
  const cloned = points.map((p) => ({
    ...p,
    reasons: [...p.reasons],
    conflictWith: p.conflictWith ? [...p.conflictWith] : undefined,
  }));

  // Rule 1: "one-page" / "single-page" site with 2+ named separate pages
  const onePagePoints = cloned.filter(
    (p) =>
      p.topic === "pages" &&
      ONE_PAGE_REGEX.test(`${p.quote ?? ""} ${p.statement}`),
  );
  const multiNamedPagePoints = cloned.filter(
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

  // Rule 2: Two different deadlines (excluding draft/milestone vs live/launch)
  const launchDeadlines = cloned.filter(
    (p) =>
      p.topic === "deadline" &&
      p.label !== "missing" &&
      !DRAFT_MILESTONE_REGEX.test(`${p.quote ?? ""} ${p.statement}`),
  );
  if (launchDeadlines.length >= 2) {
    for (let i = 0; i < launchDeadlines.length; i++) {
      for (let j = i + 1; j < launchDeadlines.length; j++) {
        const a = launchDeadlines[i];
        const b = launchDeadlines[j];
        if ((a.quote ?? a.statement).toLowerCase() !== (b.quote ?? b.statement).toLowerCase()) {
          linkConflict(a, b, "Two different deadlines were mentioned.");
        }
      }
    }
  }

  // Rule 3: Client providing the content AND asking the builder to write it
  const textPoints = cloned.filter((p) => p.topic === "content_text" && p.label !== "missing");
  const clientText = textPoints.filter((p) =>
    CLIENT_PROVIDES_TEXT_REGEX.test(`${p.quote ?? ""} ${p.statement}`),
  );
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

  // AI-suggested conflicts: accept only if both quotes exist in text and do not overlap
  for (const conflict of aiConflicts) {
    const matchA = findQuoteInText(text, conflict.quoteA);
    const matchB = findQuoteInText(text, conflict.quoteB);
    if (!matchA || !matchB) continue;

    const overlaps = matchA.start < matchB.end && matchA.end > matchB.start;
    if (overlaps) continue;

    const ptA = cloned.find(
      (p) =>
        p.start !== undefined &&
        p.end !== undefined &&
        p.start <= matchA.end &&
        p.end >= matchA.start,
    );
    const ptB = cloned.find(
      (p) =>
        p.id !== ptA?.id &&
        p.start !== undefined &&
        p.end !== undefined &&
        p.start <= matchB.end &&
        p.end >= matchB.start,
    );

    if (ptA && ptB) {
      linkConflict(ptA, ptB, conflict.reason);
    }
  }

  return cloned;
}
