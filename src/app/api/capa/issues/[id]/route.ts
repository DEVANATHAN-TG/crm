import { withAuth } from "@/server/auth/withAuth";
import { getIssueById, updateIssue } from "@/server/services/issue.service";
import { ok } from "@/server/utils/apiResponse";
import { updateIssueSchema } from "@/server/validators/capa";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const issue = await getIssueById(auth, id);
  return ok(issue);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateIssueSchema.parse(body);

  const updated = await updateIssue(auth, id, input);
  return ok(updated);
});
