import { z } from "zod";
import { normalizePhoneNumber } from "@/server/validators/lead";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

const websiteSchema = z
  .string()
  .trim()
  .url("Website must be a valid URL")
  .refine(
    (val) => val.startsWith("http://") || val.startsWith("https://"),
    "Website must start with http:// or https://"
  );

export const createCompanySchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required").max(160),
  industry: z.string().trim().max(100).optional(),
  website: websiteSchema.optional(),
  assignedEmployeeId: objectIdString.optional().nullable(),
});

export const updateCompanySchema = z.object({
  companyName: z.string().trim().min(1).max(160).optional(),
  industry: z.string().trim().max(100).optional().nullable(),
  website: websiteSchema.optional().nullable(),
  assignedEmployeeId: objectIdString.optional().nullable(),
  expectedVersion: z.number().int().min(0),
});

export const createContactSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  phone: z
    .string()
    .trim()
    .min(5, "Phone number is required")
    .max(40)
    .transform((val) => normalizePhoneNumber(val) ?? val),
  companyId: objectIdString,
  assignedEmployeeId: objectIdString.optional().nullable(),
});

export const updateContactSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email("Invalid email address").optional(),
  phone: z
    .string()
    .trim()
    .min(5)
    .max(40)
    .transform((val) => normalizePhoneNumber(val) ?? val)
    .optional(),
  companyId: objectIdString.optional(),
  assignedEmployeeId: objectIdString.optional().nullable(),
  expectedVersion: z.number().int().min(0),
});

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CreateContactInput = z.infer<typeof createContactSchema>;
export type UpdateContactInput = z.infer<typeof updateContactSchema>;
