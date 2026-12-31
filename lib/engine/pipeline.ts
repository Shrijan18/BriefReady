import { addMissingTopicPoints, buildQuestions } from "./checklist";
import { runQuoteCheck } from "./quoteCheck";
import type { AIResponse, AnalyseResult } from "./types";

/**
 * Runs the pure rules engine on a validated AI response and returns the final
 * AnalyseResult. No React, network, or environment access.
 */
export function buildAnalyseResult(text: string, aiResponse: AIResponse): AnalyseResult {
  const checkedPoints = runQuoteCheck(text, aiResponse.points);
  const allPoints = addMissingTopicPoints(checkedPoints);
  const questions = buildQuestions(allPoints);

  return {
    mode: "full",
    isWebsiteProject: aiResponse.isWebsiteProject,
    points: allPoints,
    questions,
  };
}
