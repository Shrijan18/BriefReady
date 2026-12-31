import { isNotIncludedPoint } from "@/lib/engine/quoteCheck";
import type { Label, Point, QuestionItem } from "@/lib/engine/types";
import { TOPIC_LABELS, TOPIC_ORDER } from "@/lib/topics";

const LABEL_NAMES: Record<Label, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
};

function pointTag(point: Point): string {
  const parts: string[] = [];
  if (point.source === "reply") parts.push("From the client's reply");
  if (point.source === "user") parts.push("Added by you");
  else if (point.userMarkedConfirmed) parts.push("Marked confirmed by you");
  else if (point.editedByUser) parts.push("Edited by you");
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}

/**
 * Formats the Brief tab into plain text suitable for WhatsApp and email.
 * No markdown symbols. Keeps labels, "To be confirmed", "Added by you", and "Edited by you".
 */
export function formatBriefForCopy(points: Point[]): string {
  const lines: string[] = ["PROJECT BRIEF", ""];

  for (const topic of TOPIC_ORDER) {
    const group = points.filter((p) => p.topic === topic);
    if (group.length === 0) continue;

    lines.push(`${TOPIC_LABELS[topic]}:`);
    for (const point of group) {
      const label = point.userMarkedConfirmed
        ? "Marked confirmed by you"
        : point.editedByUser && point.originalStatement
          ? "Edited by you"
          : LABEL_NAMES[point.label];
      const tag =
        point.userMarkedConfirmed || (point.editedByUser && point.originalStatement)
          ? ""
          : pointTag(point);
      lines.push(`  [${label}${tag}] ${point.statement}`);
      if (point.quote) {
        lines.push(`  Client said: "${point.quote}"`);
      }
      if (point.reasons.length > 0) {
        lines.push(`  Note: ${point.reasons.join(" ")}`);
      }
    }
    lines.push("");
  }

  return lines.join("\n").trim();
}

/**
 * Formats the Deliverables Checklist (Confirmed points only) into plain text.
 */
export function formatChecklistForCopy(points: Point[]): string {
  const confirmed = points.filter((p) => p.label === "confirmed" && !p.userMarkedConfirmed);
  const userEditedOrAdded = points.filter(
    (p) => p.source === "user" || p.editedByUser || p.userMarkedConfirmed,
  );

  if (confirmed.length === 0 && userEditedOrAdded.length === 0) {
    return "DELIVERABLES CHECKLIST\n\nNo confirmed deliverables yet.";
  }

  const notIncluded = confirmed.filter((p) => isNotIncludedPoint(p));
  const included = confirmed.filter((p) => !isNotIncludedPoint(p));
  const toDeliver = included.filter((p) => p.topic === "pages" || p.topic === "features");
  const agreedDetails = included.filter(
    (p) => p.topic !== "pages" && p.topic !== "features",
  );

  const lines: string[] = ["DELIVERABLES CHECKLIST", ""];

  if (toDeliver.length > 0) {
    lines.push("To deliver:");
    toDeliver.forEach((p) => {
      lines.push(`☐ ${p.statement}${pointTag(p)}`);
    });
    lines.push("");
  }

  if (agreedDetails.length > 0) {
    lines.push("Content and other agreed details:");
    agreedDetails.forEach((p) => {
      lines.push(`☐ ${p.statement}${pointTag(p)}`);
    });
    lines.push("");
  }

  if (notIncluded.length > 0) {
    lines.push("Not included:");
    notIncluded.forEach((p) => {
      lines.push(`  ${p.statement}${pointTag(p)}`);
    });
    lines.push("");
  }

  if (userEditedOrAdded.length > 0) {
    lines.push("Added or edited by you:");
    userEditedOrAdded.forEach((p) => {
      lines.push(`☐ ${p.statement}${pointTag(p)}`);
    });
    lines.push("");
  }

  return lines.join("\n").trim();
}

/**
 * Formats the Questions tab into a friendly, ready-to-send message with a numbered list.
 */
export function formatQuestionsForCopy(questions: QuestionItem[]): string {
  if (questions.length === 0) {
    return "Hi, everything looks clear! No open questions right now.";
  }

  const lines: string[] = [
    "Hi, thanks for sharing the details! Before I get started, could you help clarify a few quick things?",
    "",
  ];

  questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. ${q.question}`);
  });

  lines.push("");
  lines.push("Once you share these, I can confirm the plan and next steps.");

  return lines.join("\n");
}
