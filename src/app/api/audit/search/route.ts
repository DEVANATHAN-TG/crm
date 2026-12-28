import { withAuth } from "@/server/auth/withAuth";
import {
  AuditEntityType,
  searchAuditEntities,
} from "@/server/services/auditExplorer.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";

const VALID_ENTITY_TYPES: readonly AuditEntityType[] = [
  "Lead",
  "Employee",
  "Company",
  "Deal",
  "Issue",
  "Capa",
];

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const entityType = searchParams.get("entityType")?.trim();
  const q = searchParams.get("q")?.trim() ?? "";

  if (
    !entityType ||
    !VALID_ENTITY_TYPES.includes(entityType as AuditEntityType)
  ) {
    throw new ValidationError(
      "entityType must be Lead, Employee, Company, Deal, Issue, or Capa"
    );
  }

  const results = await searchAuditEntities(
    auth,
    entityType as AuditEntityType,
    q
  );

  return ok(results);
});
