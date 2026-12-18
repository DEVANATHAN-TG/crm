import { z } from "zod";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

const validDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date format");

export const createInteractionSchema = z.object({
  entityType: z.enum(["Lead", "Company"]),
  entityId: objectIdString,
  contactId: objectIdString.optional().nullable(),
  dealId: objectIdString.optional().nullable(),
  channel: z.enum(["Call", "Email", "Meeting", "WhatsApp", "Note"]),
  direction: z.enum(["Outbound", "Inbound", "Internal"]),
  summary: z.string().trim().min(1, "Summary is required").max(4000),
  occurredAt: validDateString.optional(),
});

export type CreateInteractionInput = z.infer<typeof createInteractionSchema>;
