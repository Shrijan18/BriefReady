import type { Topic } from "./types";

export interface LexiconEntry {
  phrase: string;
  kind: "vague" | "uncertain";
  topic: Topic;
  reason: string;
  question?: string;
}

export interface LexiconMatch {
  phrase: string;
  matchedText: string;
  start: number;
  end: number;
  kind: "vague" | "uncertain";
  topic: Topic;
  reason: string;
  question?: string;
}

const STYLE_QUESTION = "Can you share two or three websites whose style you like?";
const DEADLINE_QUESTION = "What is the latest date the site must be live?";
const SCOPE_QUESTION = "What exact items or details should be included here?";

function styleReason(word: string): string {
  return `People picture different things when they say "${word}".`;
}

const STYLE_VAGUE_WORDS = [
  "modern",
  "simple",
  "clean",
  "nice",
  "good",
  "attractive",
  "professional",
  "premium",
  "stylish",
  "unique",
  "creative",
  "basic",
  "standard",
  "normal",
  "user-friendly",
  "eye-catching",
  "simple sa",
  "accha sa",
  "acha sa",
  "badhiya",
  "mast",
  "sundar",
  "normal sa",
];

const DEADLINE_VAGUE_WORDS = [
  "quickly",
  "quick",
  "soon",
  "ASAP",
  "urgent",
  "fast",
  "jaldi se",
  "jitna jaldi ho sake",
  "jaldi",
];

const SCOPE_VAGUE_WORDS = ["etc", "some", "few", "many", "thoda", "kuch"];

export const UNCERTAIN_PHRASES = [
  "maybe",
  "perhaps",
  "probably",
  "possibly",
  "if possible",
  "not sure",
  "I think",
  "around",
  "approximately",
  "or something",
  "or so",
  "we'll see",
  "tentatively",
  "ideally",
  "roughly",
  "or maybe",
  "whichever is better",
  "whichever",
  "up to you",
  "you decide",
  "anything is fine",
  "your choice",
  "shayad",
  "ho sake to",
  "agar ho sake",
  "agar possible ho",
  "dekhte hain",
  "pata nahi",
  "lagbhag",
  "ke aas paas",
  "aas paas",
  "ke karib",
  "karib karib",
  "andazan",
  "aap dekh lo",
  "aap decide karo",
  "jo theek lage",
  "aap batao",
  "baad mein bataunga",
  "baad me batata hu",
  "baad mein batata hu",
  "baad me bataunga",
];

export const VAGUE_ENTRIES: LexiconEntry[] = [
  ...STYLE_VAGUE_WORDS.map((phrase) => ({
    phrase,
    kind: "vague" as const,
    topic: "style" as const,
    reason: styleReason(phrase),
    question: STYLE_QUESTION,
  })),
  ...DEADLINE_VAGUE_WORDS.map((phrase) => ({
    phrase,
    kind: "vague" as const,
    topic: "deadline" as const,
    reason: "This isn't a date.",
    question: DEADLINE_QUESTION,
  })),
  ...SCOPE_VAGUE_WORDS.map((phrase) => ({
    phrase,
    kind: "vague" as const,
    topic: "other" as const,
    reason: "This is vague and leaves the exact scope open to guesswork.",
    question: SCOPE_QUESTION,
  })),
];

export const UNCERTAIN_ENTRIES: LexiconEntry[] = UNCERTAIN_PHRASES.map((phrase) => ({
  phrase,
  kind: "uncertain" as const,
  topic: "other" as const,
  reason: `The client wrote "${phrase}", which is uncertain.`,
}));

// Phrases where vague words like "good" or "nice" are polite greetings/thanks, not project requirements.
const GREETING_EXCLUSIONS: RegExp[] = [
  /\bgood\s+morning\b/gi,
  /\bgood\s+afternoon\b/gi,
  /\bgood\s+evening\b/gi,
  /\bgood\s+night\b/gi,
  /\bgood\s+day\b/gi,
  /\bgood\s+luck\b/gi,
  /\bhave\s+a\s+(?:nice|good)\s+(?:day|week|weekend|evening|time)\b/gi,
  /\bnice\s+to\s+meet\s+you\b/gi,
  /\bnice\s+talking\s+to\s+you\b/gi,
  /\bgood\s+question\b/gi,
  /\bsounds\s+good\b/gi,
  /\bnice,?\s+thanks\b/gi,
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getExcludedSpans(text: string): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = [];
  for (const pattern of GREETING_EXCLUSIONS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      spans.push({ start: match.index, end: match.index + match[0].length });
    }
  }
  return spans;
}

function isInsideSpan(start: number, end: number, spans: Array<{ start: number; end: number }>): boolean {
  return spans.some((span) => start >= span.start && end <= span.end);
}

function findEntriesInText(
  text: string,
  entries: LexiconEntry[],
  excludedSpans: Array<{ start: number; end: number }>,
): LexiconMatch[] {
  // Sort longest phrases first so "jaldi se" matches before "jaldi", "simple sa" before "simple"
  const sorted = [...entries].sort((a, b) => b.phrase.length - a.phrase.length);
  const matches: LexiconMatch[] = [];

  for (const entry of sorted) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegex(entry.phrase)}(?![\\p{L}\\p{N}_])`, "giu");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (isInsideSpan(start, end, excludedSpans)) {
        continue;
      }
      // Skip if covered by an already-matched longer phrase
      const overlapsExisting = matches.some((m) => start < m.end && end > m.start);
      if (overlapsExisting) {
        continue;
      }
      matches.push({
        phrase: entry.phrase,
        matchedText: match[0],
        start,
        end,
        kind: entry.kind,
        topic: entry.topic,
        reason: entry.reason,
        question: entry.question,
      });
    }
  }

  return matches.sort((a, b) => a.start - b.start);
}

export function findVagueMatches(text: string): LexiconMatch[] {
  const excluded = getExcludedSpans(text);
  return findEntriesInText(text, VAGUE_ENTRIES, excluded);
}

export function findUncertainMatches(text: string): LexiconMatch[] {
  return findEntriesInText(text, UNCERTAIN_ENTRIES, []);
}
