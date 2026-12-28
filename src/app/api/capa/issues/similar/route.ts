import { withAuth } from "@/server/auth/withAuth";
import { findSimilarIssuesAndCapas } from "@/server/services/issue.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { issueCategoryEnum } from "@/server/validators/capa";

export const GET = withAuth(async (req, _context, auth) => {
  const sp = req.nextUrl.searchParams;
  const rawCategory = sp.get("category")?.trim();
  const parsed = issueCategoryEnum.safeParse(rawCategory);
  if (!parsed.success) {
    throw new ValidationError("Valid category query parameter is required");
  }

  const serviceType = sp.get("serviceType")?.trim() || undefined;
  const title = sp.get("title")?.trim() || undefined;
  const description = sp.get("description")?.trim() || undefined;

  const result = await findSimilarIssuesAndCapas(auth, {
    serviceType,
    category: parsed.data,
    title,
    description,
  });

  return ok(result);
});
