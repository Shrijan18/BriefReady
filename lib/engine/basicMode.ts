import { addMissingTopicPoints, buildQuestions } from "./checklist";
import { findVagueMatches } from "./lexicon";
import type { AnalyseResult, Point, Topic } from "./types";

const TOPIC_KEYWORDS: Array<{ topic: Topic; label: string; patterns: RegExp[] }> = [
  {
    topic: "deadline",
    label: "Deadline mentioned",
    patterns: [/\b(?:deadline|launch|live|before|by|date|week|month|days?|diwali|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i],
  },
  {
    topic: "pages",
    label: "Pages mentioned",
    patterns: [/\b(?:pages?|home|about|menu|contact|gallery|blog|services|pricing|faq|landing)\b/i],
  },
  {
    topic: "features",
    label: "Features mentioned",
    patterns: [/\b(?:whatsapp|form|booking|order|cart|checkout|payment|login|search|map|button|gallery|chat)\b/i],
  },
  {
    topic: "content_text",
    label: "Site text mentioned",
    patterns: [/\b(?:text|copy|content|write|writeup|description|details)\b/i],
  },
  {
    topic: "content_images",
    label: "Photos or logo mentioned",
    patterns: [/\b(?:photos?|images?|pictures?|logo|videos?|media|pics)\b/i],
  },
  {
    topic: "approver",
    label: "Approver mentioned",
    patterns: [/\b(?:approve|approval|sign\s*off|review)\b/i],
  },
  {
    topic: "definition_of_done",
    label: "Completion criteria mentioned",
    patterns: [/\b(?:finished|complete|done|finalise|finalize|deliver)\b/i],
  },
  {
    topic: "domain",
    label: "Domain mentioned",
    patterns: [/\b(?:domain|godaddy|namecheap|dns|\.com|\.in)\b/i],
  },
  {
    topic: "hosting",
    label: "Hosting mentioned",
    patterns: [/\b(?:hosting|server|vercel|aws|hostinger)\b/i],
  },
  {
    topic: "style",
    label: "Style mentioned",
    patterns: [/\b(?:style|design|look|theme|color|colour|layout|font|reference)\b/i],
  },
  {
    topic: "budget",
    label: "Budget mentioned",
    patterns: [/\b(?:budget|cost|price|pricing|rs|inr|rupees?|usd|₹|\$)\b/i],
  },
  {
    topic: "audience",
    label: "Audience mentioned",
    patterns: [/\b(?:audience|customers?|visitors?|users?|clients?|students?|patients?|buyers?)\b/i],
  },
];

interface SentenceSpan {
  text: string;
  start: number;
  end: number;
}

function splitSentences(text: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  const regex = /[^.!?\n]+[.!?]?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const leadingSpaces = raw.indexOf(trimmed);
    const start = match.index + leadingSpaces;
    const end = start + trimmed.length;
    spans.push({ text: trimmed, start, end });
  }
  return spans;
}

/**
 * Fallback analysis when the AI is unavailable.
 * Never produces Confirmed points.
 */
export function runBasicMode(text: string): AnalyseResult {
  const points: Point[] = [];
  const vagueMatches = findVagueMatches(text);

  for (let i = 0; i < vagueMatches.length; i++) {
    const vague = vagueMatches[i];
    points.push({
      id: `basic-vague-${i + 1}`,
      topic: vague.topic,
      statement: `Unclear wording: "${vague.matchedText}"`,
      label: "unclear",
      source: "request",
      quote: vague.matchedText,
      start: vague.start,
      end: vague.end,
      reasons: [vague.reason],
      question: vague.question,
      editedByUser: false,
    });
  }

  const sentences = splitSentences(text);
  for (const config of TOPIC_KEYWORDS) {
    const matchedSentence = sentences.find((s) =>
      config.patterns.some((pattern) => pattern.test(s.text)),
    );
    if (!matchedSentence) continue;

    // Avoid duplicating a topic already covered by a vague match if it's the exact same span
    const alreadyHasTopic = points.some((p) => p.topic === config.topic);
    if (alreadyHasTopic) continue;

    points.push({
      id: `basic-kw-${config.topic}`,
      topic: config.topic,
      statement: `${config.label}: "${matchedSentence.text}"`,
      label: "unclear",
      source: "request",
      quote: matchedSentence.text,
      start: matchedSentence.start,
      end: matchedSentence.end,
      reasons: ["Found by simple word matching. Please check it."],
      question: "Please check this yourself",
      editedByUser: false,
    });
  }

  const withMissing = addMissingTopicPoints(points);
  const questions = buildQuestions(withMissing);

  return {
    mode: "basic",
    isWebsiteProject: true,
    points: withMissing,
    questions,
  };
}
