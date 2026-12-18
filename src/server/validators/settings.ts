import { z } from "zod";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

const REQUIRED_LEAD_SOURCES = ["Website", "Referral", "Manual"] as const;

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const updateWorkspaceSettingsSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(120),
  logo: z
    .string()
    .trim()
    .refine(
      (val) => Buffer.byteLength(val, "utf8") <= 1024 * 1024,
      "Logo must be 1MB or smaller"
    )
    .optional()
    .nullable(),
  currencyCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Currency code must be a 3-letter ISO 4217 code"),
  timeZone: z
    .string()
    .trim()
    .min(1, "Time zone is required")
    .refine(isValidTimeZone, "Invalid IANA time zone"),
  leadSources: z
    .array(z.string().trim().min(1).max(60))
    .transform((arr) => Array.from(new Set(arr)))
    .refine(
      (arr) => REQUIRED_LEAD_SOURCES.every((req) => arr.includes(req)),
      "leadSources must include Website, Referral, and Manual"
    ),
  leadIntakeEmployeeId: objectIdString,
  confirmCurrencyChange: z.boolean().optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional().nullable(),
  notificationPreferences: z
    .object({
      leadAlerts: z.boolean().optional(),
      taskReminders: z.boolean().optional(),
      dealUpdates: z.boolean().optional(),
      systemAnnouncements: z.boolean().optional(),
    })
    .optional(),
});
