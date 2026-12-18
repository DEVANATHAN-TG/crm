import { z } from "zod";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

export const LEAD_STATUS_VALUES = [
  "New",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Negotiation",
  "Won",
  "Lost",
] as const;

export function normalizePhoneNumber(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const hasPlus = trimmed.startsWith("+");
  const stripped = trimmed.replace(/[\s()-]+/g, "").replace(/^\++/, "");
  if (!stripped) return undefined;
  return hasPlus ? `+${stripped}` : stripped;
}

export const createLeadSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  emailAddress: z.string().trim().toLowerCase().email("Invalid email address"),
  phoneNumber: z
    .string()
    .trim()
    .min(5, "Phone number is required")
    .max(40)
    .transform((val) => normalizePhoneNumber(val) ?? val),
  companyName: z.string().trim().max(160).optional(),
  serviceInterested: z.string().trim().min(1, "Service interested is required").max(160),
  leadSource: z.string().trim().min(1, "Lead source is required").max(60),
  leadStatus: z.enum(LEAD_STATUS_VALUES).optional(),
  assignedEmployeeId: objectIdString.optional().nullable(),
  additionalNotes: z.string().trim().max(2000).optional(),
});

export const updateLeadSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  emailAddress: z.string().trim().toLowerCase().email("Invalid email address").optional(),
  phoneNumber: z
    .string()
    .trim()
    .min(5)
    .max(40)
    .transform((val) => normalizePhoneNumber(val) ?? val)
    .optional(),
  companyName: z.string().trim().max(160).optional().nullable(),
  serviceInterested: z.string().trim().min(1).max(160).optional(),
  leadSource: z.string().trim().min(1).max(60).optional(),
  leadStatus: z.enum(LEAD_STATUS_VALUES).optional(),
  assignedEmployeeId: objectIdString.optional().nullable(),
  additionalNotes: z.string().trim().max(2000).optional().nullable(),
  expectedVersion: z.number().int().min(0),
});

export const convertLeadSchema = z
  .object({
    company: z.discriminatedUnion("mode", [
      z.object({
        mode: z.literal("existing"),
        companyId: objectIdString,
      }),
      z.object({
        mode: z.literal("new"),
        companyName: z.string().trim().min(1, "Company name is required").max(160),
        industry: z.string().trim().max(100).optional(),
        website: z.string().trim().max(255).optional(),
      }),
    ]),
    contact: z
      .object({
        fullName: z.string().trim().min(2).max(120).optional(),
        email: z.string().trim().toLowerCase().email().optional(),
        phone: z.string().trim().max(40).optional(),
      })
      .optional(),
    createDeal: z.boolean(),
    deal: z
      .object({
        dealName: z.string().trim().min(1, "Deal name is required").max(160),
        pipelineId: objectIdString.optional(),
        dealStageId: objectIdString.optional(),
        serviceProduct: z.string().trim().max(160).optional(),
        dealValue: z.number().min(0, "Deal value must be >= 0"),
        expectedClosingDate: z.string().trim().optional().nullable(),
      })
      .optional(),
  })
  .refine((data) => !data.createDeal || Boolean(data.deal), {
    message: "deal details are required when createDeal is true",
    path: ["deal"],
  });

export const publicLeadSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  emailAddress: z.string().trim().toLowerCase().email("Invalid email address"),
  phoneNumber: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((val) => normalizePhoneNumber(val)),
  companyName: z.string().trim().max(160).optional(),
  serviceInterested: z.string().trim().min(1, "Service interested is required").max(160),
  additionalNotes: z.string().trim().max(2000).optional(),
});

export type CreateLeadInput = z.infer<typeof createLeadSchema>;
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>;
export type ConvertLeadInput = z.infer<typeof convertLeadSchema>;
export type PublicLeadInput = z.infer<typeof publicLeadSchema>;
