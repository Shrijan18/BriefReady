import { addMissingTopicPoints, buildQuestions } from "./checklist";
import { applyConflictAlerts } from "./conflicts";
import { runQuoteCheck } from "./quoteCheck";
import type { AIResponse, AnalyseResult } from "./types";
import { findUncoveredParts } from "./uncovered";

/**
 * Runs the pure rules engine on a validated AI response and returns the final
 * AnalyseResult. No React, network, or environment access.
 */
export function buildAnalyseResult(text: string, aiResponse: AIResponse): AnalyseResult {
  const checkedPoints = runQuoteCheck(text, aiResponse.points);
  const withConflicts = applyConflictAlerts(text, checkedPoints, aiResponse.conflicts);
  const allPoints = addMissingTopicPoints(withConflicts);
  const questions = buildQuestions(allPoints);
  const uncoveredParts = findUncoveredParts(text, withConflicts);

  return {
    mode: "full",
    isWebsiteProject: aiResponse.isWebsiteProject,
    points: allPoints,
    questions,
    uncoveredParts,
  };
}
