import { withAuth } from "@/server/auth/withAuth";
import { restoreContact } from "@/server/services/contact.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const restored = await restoreContact(auth, id);
  return ok(restored);
});
