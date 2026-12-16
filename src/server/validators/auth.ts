import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must be at most 128 characters");

export const signupSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Workspace slug must be at least 2 characters")
    .max(60, "Workspace slug must be at most 60 characters")
    .regex(/^[a-z0-9-]+$/, "Slug may only contain lowercase letters, numbers, and hyphens"),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  password: passwordSchema,
});

export const loginSchema = z.object({
  workspaceSlug: z.string().trim().toLowerCase().min(1, "Workspace slug is required"),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
