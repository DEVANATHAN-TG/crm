import { withAuth } from "@/server/auth/withAuth";
import { restoreCompany } from "@/server/services/company.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const restored = await restoreCompany(auth, id);
  return ok(restored);
});
