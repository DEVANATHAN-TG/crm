import { withAuth } from "@/server/auth/withAuth";
import { getTaskById, updateTask } from "@/server/services/task.service";
import { ok } from "@/server/utils/apiResponse";
import { updateTaskSchema } from "@/server/validators/task";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const task = await getTaskById(auth, id);
  return ok(task);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateTaskSchema.parse(body);

  const updated = await updateTask(auth, id, input);
  return ok(updated);
});
