import { z } from "zod";

export const LabelSchema = z.enum(["confirmed", "unclear", "missing"]);
export type Label = z.infer<typeof LabelSchema>;

export const SourceSchema = z.enum(["request", "reply", "user", "checklist"]);
export type Source = z.infer<typeof SourceSchema>;

export const TopicSchema = z.enum([
  "deadline",
  "pages",
  "features",
  "content_text",
  "content_images",
  "approver",
  "definition_of_done",
  "domain",
  "hosting",
  "style",
  "budget",
  "audience",
  "other",
]);
export type Topic = z.infer<typeof TopicSchema>;

export const PointSchema = z.object({
  id: z.string(),
  topic: TopicSchema,
  statement: z.string(),
  label: LabelSchema,
  source: SourceSchema,
  quote: z.string().optional(),
  replyQuote: z.string().optional(),
  start: z.number().int().nonnegative().optional(),
  end: z.number().int().nonnegative().optional(),
  reasons: z.array(z.string()),
  question: z.string().optional(),
  editedByUser: z.boolean(),
  originalStatement: z.string().optional(),
  userMarkedConfirmed: z.boolean().optional(),
  conflictWith: z.array(z.string()).optional(),
});
export type Point = z.infer<typeof PointSchema>;

export const QuestionItemSchema = z.object({
  id: z.string(),
  topic: TopicSchema,
  question: z.string(),
  priority: z.number().int().nonnegative(),
  pointId: z.string().optional(),
  isConflict: z.boolean().optional(),
});
export type QuestionItem = z.infer<typeof QuestionItemSchema>;

export const AnalyseRequestSchema = z.object({
  text: z.string(),
});
export type AnalyseRequest = z.infer<typeof AnalyseRequestSchema>;

export const AISuggestedPointSchema = z.object({
  topic: TopicSchema,
  statement: z.string().min(1),
  quote: z.string().min(1),
});
export type AISuggestedPoint = z.infer<typeof AISuggestedPointSchema>;

export const AISuggestedConflictSchema = z.object({
  quoteA: z.string().min(1),
  quoteB: z.string().min(1),
  reason: z.string().min(1),
});
export type AISuggestedConflict = z.infer<typeof AISuggestedConflictSchema>;

export const AIResponseSchema = z.object({
  isWebsiteProject: z.boolean(),
  points: z.array(AISuggestedPointSchema),
  conflicts: z.array(AISuggestedConflictSchema),
});
export type AIResponse = z.infer<typeof AIResponseSchema>;

export type AnalyseMode = "full" | "basic";

export interface UncoveredPart {
  id: string;
  text: string;
  start: number;
  end: number;
}

export interface AnalyseResult {
  mode: AnalyseMode;
  isWebsiteProject: boolean;
  points: Point[];
  questions: QuestionItem[];
  uncoveredParts?: UncoveredPart[];
}

export const ReplyRequestSchema = z.object({
  originalText: z.string(),
  replyText: z.string(),
  previousMode: z.enum(["full", "basic"]).optional(),
  openQuestions: z.array(
    z.object({
      id: z.string(),
      topic: TopicSchema,
      question: z.string(),
      pointId: z.string().optional(),
    }),
  ),
  existingPoints: z.array(PointSchema),
});
export type ReplyRequest = z.infer<typeof ReplyRequestSchema>;

export const AIReplyAnswerSchema = z.object({
  questionId: z.string().optional(),
  topic: TopicSchema,
  statement: z.string().min(1),
  quote: z.string().min(1),
  contradictsPointId: z.string().optional(),
});
export type AIReplyAnswer = z.infer<typeof AIReplyAnswerSchema>;

export const AIReplyResponseSchema = z.object({
  answers: z.array(AIReplyAnswerSchema),
});
export type AIReplyResponse = z.infer<typeof AIReplyResponseSchema>;

export interface ReplySummary {
  answered: number;
  stillUnclear: number;
  stillMissing: number;
}

export interface ReplyResult {
  mode: "full" | "unavailable";
  upgradedFromBasic?: boolean;
  points: Point[];
  questions: QuestionItem[];
  summary?: ReplySummary;
  uncoveredParts?: UncoveredPart[];
}
