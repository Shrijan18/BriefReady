import type { Topic } from "@/lib/engine/types";

export const TOPIC_ORDER: Topic[] = [
  "deadline",
  "pages",
  "features",
  "content_text",
  "content_images",
  "approval",
  "domain_hosting",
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
  approval: "Approval",
  domain_hosting: "Domain and hosting",
  style: "Style",
  budget: "Budget",
  audience: "Audience",
  other: "Other details",
};
