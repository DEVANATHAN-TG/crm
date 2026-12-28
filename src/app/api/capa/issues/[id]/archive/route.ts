import { withAuth } from "@/server/auth/withAuth";
import { archiveIssue } from "@/server/services/issue.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const archived = await archiveIssue(auth, id);
  return ok(archived);
});
