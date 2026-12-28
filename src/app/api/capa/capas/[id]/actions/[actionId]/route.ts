import { withAuth } from "@/server/auth/withAuth";
import {
  cancelCapaAction,
  updateCapaAction,
} from "@/server/services/capa.service";
import { ok } from "@/server/utils/apiResponse";
import { updateCapaActionSchema } from "@/server/validators/capa";

export const PATCH = withAuth<{ id: string; actionId: string }>(
  async (req, context, auth) => {
    const { id, actionId } = await context.params;
    const body: unknown = await req.json();
    const input = updateCapaActionSchema.parse(body);

    const updated = await updateCapaAction(auth, id, actionId, input);
    return ok(updated);
  }
);

export const DELETE = withAuth<{ id: string; actionId: string }>(
  async (_req, context, auth) => {
    const { id, actionId } = await context.params;
    const cancelled = await cancelCapaAction(auth, id, actionId);
    return ok(cancelled);
  }
);
