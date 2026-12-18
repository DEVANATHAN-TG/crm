import { withAuth } from "@/server/auth/withAuth";
import { archiveTask } from "@/server/services/task.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const task = await archiveTask(auth, id);
  return ok(task);
});
