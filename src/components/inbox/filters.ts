import { z } from "zod";

export const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;

export const filtersSchema = z.object({
  project: z.uuid().optional().catch(undefined),
  status: z.enum([...STATUSES, "all"]).catch("open"),
  priority: z.enum(PRIORITIES).optional().catch(undefined),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .catch(undefined)
    .transform((value) => value || undefined),
});

export type Filters = z.infer<typeof filtersSchema>;

export function likePattern(term: string) {
  const escaped = term.replace(/[\\%_]/g, "\\$&").replace(/["\\]/g, "\\$&");
  return `"*${escaped}*"`;
}
