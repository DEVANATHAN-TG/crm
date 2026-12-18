import crypto from "crypto";
import { Workspace } from "@/server/models";

const MAX_SLUG_LENGTH = 40;

export function slugify(name: string): string {
  const normalized = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");

  return normalized || "workspace";
}

export function appendRandomSlugSuffix(baseSlug: string): string {
  const suffix = crypto.randomBytes(3).toString("hex").slice(0, 4);
  const maxBaseLen = MAX_SLUG_LENGTH - suffix.length - 1;
  const trimmedBase = baseSlug.slice(0, maxBaseLen).replace(/-+$/g, "") || "workspace";
  return `${trimmedBase}-${suffix}`;
}

export async function generateUniqueSlug(name: string): Promise<string> {
  const base = slugify(name);

  const baseExists = await Workspace.exists({ slug: base });
  if (!baseExists) {
    return base;
  }

  for (let i = 2; i <= 5; i += 1) {
    const suffix = `-${i}`;
    const candidate = `${base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, "") || "workspace"}${suffix}`;
    const exists = await Workspace.exists({ slug: candidate });
    if (!exists) {
      return candidate;
    }
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = appendRandomSlugSuffix(base);
    const exists = await Workspace.exists({ slug: candidate });
    if (!exists) {
      return candidate;
    }
  }

  return appendRandomSlugSuffix(base);
}
