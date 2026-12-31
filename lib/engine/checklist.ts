import type { Point, QuestionItem, Topic } from "./types";

export interface ChecklistTopicConfig {
  topic: Topic;
  priority: number;
  missingQuestion: string;
}

export const CHECKLIST_TOPICS: ChecklistTopicConfig[] = [
  {
    topic: "deadline",
    priority: 1,
    missingQuestion: "What is the latest date the site must be live?",
  },
  {
    topic: "pages",
    priority: 2,
    missingQuestion: "Which pages do you need?",
  },
  {
    topic: "features",
    priority: 3,
    missingQuestion: "What should visitors be able to do on the site?",
  },
  {
    topic: "content_text",
    priority: 4,
    missingQuestion: "Who will provide the text for the site, and by when?",
  },
  {
    topic: "content_images",
    priority: 5,
    missingQuestion: "Who will provide the photos and logo?",
  },
  {
    topic: "approval",
    priority: 6,
    missingQuestion: "Who will approve the site, and what must work for you to call it finished?",
  },
  {
    topic: "domain_hosting",
    priority: 7,
    missingQuestion: "Do you already have a domain name and hosting?",
  },
  {
    topic: "style",
    priority: 8,
    missingQuestion: "Can you share two or three websites whose style you like?",
  },
  {
    topic: "budget",
    priority: 9,
    missingQuestion: "What budget have you set for this project?",
  },
  {
    topic: "audience",
    priority: 10,
    missingQuestion: "Who is the site mainly for?",
  },
];

const TOPIC_PRIORITY = new Map<Topic, number>(
  CHECKLIST_TOPICS.map((item) => [item.topic, item.priority]),
);

const TOPIC_MISSING_QUESTION = new Map<Topic, string>(
  CHECKLIST_TOPICS.map((item) => [item.topic, item.missingQuestion]),
);

export function addMissingTopicPoints(points: Point[]): Point[] {
  const coveredTopics = new Set<Topic>(
    points
      .filter((p) => p.label === "confirmed" || p.label === "unclear")
      .map((p) => p.topic),
  );

  const missingPoints: Point[] = [];
  for (const config of CHECKLIST_TOPICS) {
    if (!coveredTopics.has(config.topic)) {
      missingPoints.push({
        id: `missing-${config.topic}`,
        topic: config.topic,
        statement: "To be confirmed",
        label: "missing",
        source: "checklist",
        reasons: [],
        question: config.missingQuestion,
        editedByUser: false,
      });
    }
  }

  return [...points, ...missingPoints];
}

export function buildQuestions(points: Point[]): QuestionItem[] {
  const candidates: QuestionItem[] = [];

  for (const point of points) {
    if (point.label === "confirmed") continue;

    const isConflict = Boolean(point.conflictWith && point.conflictWith.length > 0);
    const priority = isConflict ? 0 : (TOPIC_PRIORITY.get(point.topic) ?? 11);

    let question = point.question?.trim();
    if (!question) {
      if (point.label === "missing") {
        question =
          TOPIC_MISSING_QUESTION.get(point.topic) ??
          `Could you share more details about ${point.topic.replace("_", " ")}?`;
      } else if (point.quote) {
        question = `You mentioned "${point.quote}". What exactly should this include?`;
      } else {
        question =
          TOPIC_MISSING_QUESTION.get(point.topic) ??
          `Could you clarify "${point.statement}"?`;
      }
    }

    candidates.push({
      id: `q-${point.id}`,
      topic: point.topic,
      question,
      priority,
      pointId: point.id,
      isConflict,
    });
  }

  candidates.sort((a, b) => a.priority - b.priority);

  // Deduplicate identical questions so the user never sees the same question twice
  const seen = new Set<string>();
  const unique: QuestionItem[] = [];
  for (const item of candidates) {
    const key = item.question.toLowerCase().trim();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  return unique;
}
