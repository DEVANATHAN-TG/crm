import { withAuth } from "@/server/auth/withAuth";
import { reopenTask } from "@/server/services/task.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const task = await reopenTask(auth, id);
  return ok(task);
});
