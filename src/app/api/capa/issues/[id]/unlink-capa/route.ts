import { withAuth } from "@/server/auth/withAuth";
import { unlinkIssueFromCapa } from "@/server/services/issue.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const issue = await unlinkIssueFromCapa(auth, id);
  return ok(issue);
});
