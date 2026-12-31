import type { Topic } from "@/lib/engine/types";

export const TOPIC_ORDER: Topic[] = [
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
];

export const TOPIC_LABELS: Record<Topic, string> = {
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
