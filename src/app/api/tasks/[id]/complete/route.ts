import { withAuth } from "@/server/auth/withAuth";
import { completeTask } from "@/server/services/task.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const task = await completeTask(auth, id);
  return ok(task);
});
