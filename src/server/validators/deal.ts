import { z } from "zod";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

export const dealValueSchema = z
  .union([z.number(), z.string().trim()])
  .transform((val, ctx) => {
    if (typeof val === "number") {
      if (!Number.isFinite(val) || val < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "dealValue must be a non-negative number",
        });
        return z.NEVER;
      }
      return val.toString();
    }

    if (!val || !/^\d+(\.\d+)?$/.test(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "dealValue must be a valid non-negative numeric value",
      });
      return z.NEVER;
    }

    const parsed = Number(val);
    if (!Number.isFinite(parsed) || parsed < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "dealValue must be a non-negative number",
      });
      return z.NEVER;
    }

    return val;
  });

const validDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date format");

export const createDealSchema = z.object({
  dealName: z.string().trim().min(1, "Deal name is required").max(160),
  companyId: objectIdString,
  contactId: objectIdString,
  pipelineId: objectIdString.optional(),
  dealStageId: objectIdString.optional(),
  sourceLeadId: objectIdString.optional().nullable(),
  serviceProduct: z.string().trim().min(1, "Service/product is required").max(160),
  dealValue: dealValueSchema,
  expectedClosingDate: validDateString,
  assignedEmployeeId: objectIdString.optional().nullable(),
  lostReason: z.string().trim().max(500).optional(),
});

export const updateDealSchema = z.object({
  dealName: z.string().trim().min(1).max(160).optional(),
  companyId: objectIdString.optional(),
  contactId: objectIdString.optional(),
  pipelineId: objectIdString.optional(),
  dealStageId: objectIdString.optional(),
  serviceProduct: z.string().trim().min(1).max(160).optional(),
  dealValue: dealValueSchema.optional(),
  expectedClosingDate: validDateString.optional(),
  assignedEmployeeId: objectIdString.optional().nullable(),
  expectedVersion: z.number().int().min(0),
});

export const moveDealStageSchema = z.object({
  dealStageId: objectIdString,
  lostReason: z.string().trim().max(500).optional().nullable(),
});

export const reopenDealSchema = z.object({
  dealStageId: objectIdString,
});

export type CreateDealInput = z.infer<typeof createDealSchema>;
export type UpdateDealInput = z.infer<typeof updateDealSchema>;
export type MoveDealStageInput = z.infer<typeof moveDealStageSchema>;
export type ReopenDealInput = z.infer<typeof reopenDealSchema>;
