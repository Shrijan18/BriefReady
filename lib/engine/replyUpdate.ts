import { addMissingTopicPoints, buildQuestions } from "./checklist";
import { applyConflictAlerts } from "./conflicts";
import { findQuoteInText, runQuoteCheck } from "./quoteCheck";
import type {
  AIReplyResponse,
  Point,
  QuestionItem,
  ReplySummary,
  Topic,
  UncoveredPart,
} from "./types";
import { findUncoveredParts } from "./uncovered";

const TOPIC_DISPLAY: Record<Topic, string> = {
  deadline: "Deadline",
  pages: "Pages",
  features: "Features",
  content_text: "Website text",
  content_images: "Photos and logo",
  approver: "Approver",
  definition_of_done: "Definition of done",
  domain: "Domain",
  hosting: "Hosting",
  style: "Style",
  budget: "Budget",
  audience: "Audience",
  other: "Other details",
};

export interface ApplyReplyInput {
  replyText: string;
  existingPoints: Point[];
  openQuestions: Array<{
    id: string;
    topic: Topic;
    question: string;
    pointId?: string;
  }>;
  aiReply: AIReplyResponse;
}

export interface ApplyReplyOutput {
  points: Point[];
  questions: QuestionItem[];
  summary: ReplySummary;
  uncoveredParts: UncoveredPart[];
}

const HAND_BACK_REGEX =
  /\b(?:aap\s+decide\s+karo|aap\s+dekh\s+lo|jo\s+theek\s+lage|you\s+decide|up\s+to\s+you|anything\s+is\s+fine|whichever\s+is\s+better)\b/i;

const UNCERTAIN_WORDS_STRIP_REGEX =
  /\b(?:or\s+maybe|maybe|perhaps|probably|possibly|if\s+possible|tentatively|ideally|roughly|approximately|around|shayad|lagbhag)\b/gi;

function stripUncertainWords(statement: string): string {
  return statement
    .replace(UNCERTAIN_WORDS_STRIP_REGEX, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
}

function tokenizeWords(value: string): Set<string> {
  const tokens = value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const stop = new Set(["the", "a", "an", "and", "or", "is", "are", "only", "please", "website", "site"]);
  return new Set(tokens.filter((t) => !stop.has(t)));
}

function pickChosenConflictSide(sides: Point[], replyText: string): Point | null {
  const replyTokens = tokenizeWords(replyText);
  if (replyTokens.size === 0) return null;

  const scored = sides.map((side) => {
    const sideTokens = tokenizeWords(`${side.quote ?? ""} ${side.statement}`);
    let score = 0;
    for (const t of replyTokens) {
      if (sideTokens.has(t)) score++;
    }
    return { side, score };
  });

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0 || scored[0].score === 0) return null;
  if (scored.length > 1 && scored[0].score === scored[1].score) return null;
  return scored[0].side;
}

const SINGLE_ANSWER_TOPICS = new Set<Topic>([
  "deadline",
  "budget",
  "approver",
  "domain",
  "hosting",
  "style",
  "audience",
]);

/**
 * Pure rules engine for applying a client's reply to existing points.
 * - Quotes must exist in replyText.
 * - Never overwrites user-edited or user-added points.
 * - Contradictions with existing Confirmed points create a conflict instead of overwriting.
 */
export function applyClientReply({
  replyText,
  existingPoints,
  openQuestions,
  aiReply,
}: ApplyReplyInput): ApplyReplyOutput {
  // Run quote check against replyText (skip uncovered vague words so polite phrases like "Nice, thanks" create nothing)
  const checkedFromReply = runQuoteCheck(
    replyText,
    aiReply.answers.map((a) => ({
      topic: a.topic,
      statement: a.statement,
      quote: a.quote,
    })),
    { source: "reply", skipUncoveredVague: true },
  );

  // Build lookup from verified reply quote/topic back to AI metadata (questionId, contradictsPointId)
  const answerMetaByQuote = new Map<
    string,
    { questionId?: string; contradictsPointId?: string }
  >();
  for (const ans of aiReply.answers) {
    answerMetaByQuote.set(ans.quote.trim().toLowerCase(), {
      questionId: ans.questionId,
      contradictsPointId: ans.contradictsPointId,
    });
  }

  // Clone existing points (excluding checklist missing placeholders — we'll regenerate missing at the end)
  const updatedPoints: Point[] = existingPoints
    .filter((p) => p.label !== "missing")
    .map((p) => ({ ...p, reasons: [...p.reasons] }));

  let answeredCount = 0;

  for (let i = 0; i < checkedFromReply.length; i++) {
    const replyPoint = checkedFromReply[i];
    // If quoteCheck replaced an invalid statement with the raw quote, prefix with topic name
    if (replyPoint.quote && replyPoint.statement === replyPoint.quote) {
      replyPoint.statement = `${TOPIC_DISPLAY[replyPoint.topic]}: ${replyPoint.quote}`;
    }
    replyPoint.id = `reply-${Date.now()}-${i + 1}`;

    const meta = replyPoint.quote
      ? answerMetaByQuote.get(replyPoint.quote.trim().toLowerCase())
      : undefined;

    // Ignore replies that hand the decision back ("aap decide karo", "jo theek lage", etc.)
    if (HAND_BACK_REGEX.test(`${replyPoint.quote ?? ""} ${replyPoint.statement}`)) {
      continue;
    }

    // 1. Check if it contradicts an existing Confirmed point
    const explicitContradiction = meta?.contradictsPointId
      ? updatedPoints.find(
          (p) => p.id === meta.contradictsPointId && p.label === "confirmed",
        )
      : undefined;

    // Also check if there is already a different Confirmed point on a single-value topic
    const singleValueTopics: Topic[] = ["deadline", "approver", "domain", "hosting", "budget"];
    const implicitContradiction =
      !explicitContradiction && singleValueTopics.includes(replyPoint.topic)
        ? updatedPoints.find(
            (p) =>
              p.topic === replyPoint.topic &&
              p.label === "confirmed" &&
              p.quote?.toLowerCase() !== replyPoint.quote?.toLowerCase(),
          )
        : undefined;

    const contradicted = explicitContradiction ?? implicitContradiction;

    if (contradicted) {
      const conflictQ = `You mentioned "${contradicted.quote ?? contradicted.statement}" and also "${replyPoint.quote ?? replyPoint.statement}". Which one should we follow?`;

      // Never overwrite user-edited/added points' statement or source, only flag conflict
      contradicted.label = "unclear";
      contradicted.reasons = Array.from(
        new Set([
          ...contradicted.reasons,
          "Contradicts the client's reply.",
        ]),
      );
      contradicted.question = conflictQ;
      contradicted.conflictWith = Array.from(
        new Set([...(contradicted.conflictWith ?? []), replyPoint.id]),
      );

      replyPoint.label = "unclear";
      replyPoint.reasons = Array.from(
        new Set([
          ...replyPoint.reasons,
          "Contradicts an earlier confirmed detail.",
        ]),
      );
      replyPoint.question = conflictQ;
      replyPoint.conflictWith = [contradicted.id];

      updatedPoints.push(replyPoint);
      continue;
    }

    // 2. Check if this answers an existing point:
    // - By questionId -> pointId (works for any point, including follow-up questions on Confirmed points)
    // - Or by topic alone ONLY for single-answer topics
    const matchedQuestion = meta?.questionId
      ? openQuestions.find((q) => q.id === meta.questionId)
      : undefined;

    if (matchedQuestion?.pointId) {
      const targetPoint = updatedPoints.find((p) => p.id === matchedQuestion.pointId);
      if (targetPoint && targetPoint.conflictWith && targetPoint.conflictWith.length > 0) {
        // Resolving a conflict: if clear and we can tell which side was chosen,
        // keep that side's full statement & quote as Confirmed, attach replyQuote, and remove the other side.
        if (replyPoint.label === "confirmed") {
          const allConflictIds = [targetPoint.id, ...targetPoint.conflictWith];
          const conflictSides = updatedPoints.filter((p) => allConflictIds.includes(p.id));
          const chosen = pickChosenConflictSide(
            conflictSides,
            `${replyPoint.quote ?? ""} ${replyPoint.statement}`,
          );

          if (chosen) {
            for (let idx = updatedPoints.length - 1; idx >= 0; idx--) {
              if (allConflictIds.includes(updatedPoints[idx].id) && updatedPoints[idx].id !== chosen.id) {
                updatedPoints.splice(idx, 1);
              }
            }
            chosen.label = "confirmed";
            chosen.source = "reply";
            chosen.statement = stripUncertainWords(chosen.statement);
            chosen.replyQuote = replyPoint.quote;
            chosen.conflictWith = undefined;
            chosen.reasons = [];
            chosen.question = undefined;
            answeredCount++;
          }
        }
        continue;
      }

      if (targetPoint && targetPoint.label === "confirmed") {
        // Follow-up question on a Confirmed point (e.g. "What are the others?"):
        // clear its question, add the new reply point without overwriting, and count as answered.
        targetPoint.question = undefined;
        updatedPoints.push(replyPoint);
        if (replyPoint.label === "confirmed") {
          answeredCount++;
        }
        continue;
      }
    }

    const targetIdx = updatedPoints.findIndex((p) => {
      if (p.editedByUser || p.source === "user") return false;
      if (p.label !== "unclear") return false;
      if (matchedQuestion?.pointId && p.id === matchedQuestion.pointId) return true;
      return SINGLE_ANSWER_TOPICS.has(replyPoint.topic) && p.topic === replyPoint.topic;
    });

    if (targetIdx !== -1) {
      updatedPoints[targetIdx] = {
        ...replyPoint,
        id: updatedPoints[targetIdx].id,
      };
      if (replyPoint.label === "confirmed") {
        answeredCount++;
      }
      continue;
    }

    // 3. Avoid adding a duplicate if the exact same reply quote + topic already exists
    const alreadyExists = updatedPoints.some(
      (p) =>
        p.topic === replyPoint.topic &&
        p.quote?.toLowerCase() === replyPoint.quote?.toLowerCase(),
    );
    if (alreadyExists) {
      continue;
    }

    // Count as answered if it covers a previously missing topic OR adds a confirmed new detail
    if (replyPoint.label === "confirmed") {
      answeredCount++;
    }

    updatedPoints.push(replyPoint);
  }

  const withConflicts = applyConflictAlerts(replyText, updatedPoints);
  const withMissing = addMissingTopicPoints(withConflicts);
  const questions = buildQuestions(withMissing);

  const stillUnclear = withMissing.filter((p) => p.label === "unclear").length;
  const stillMissing = withMissing.filter((p) => p.label === "missing").length;

  // Compute uncovered parts ONLY against quotes located in replyText (never original request positions)
  const replySpans: Point[] = [];
  for (const p of withConflicts) {
    if (p.source !== "reply") continue;
    const candidate = p.replyQuote ?? p.quote;
    if (!candidate) continue;
    const match = findQuoteInText(replyText, candidate);
    if (match) {
      replySpans.push({ ...p, quote: match.quote, start: match.start, end: match.end });
    }
  }
  const uncoveredParts = findUncoveredParts(replyText, replySpans);

  return {
    points: withMissing,
    questions,
    summary: {
      answered: answeredCount,
      stillUnclear,
      stillMissing,
    },
    uncoveredParts,
  };
}
