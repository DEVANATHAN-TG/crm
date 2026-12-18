import { withAuth } from "@/server/auth/withAuth";
import { setPrimaryContact } from "@/server/services/contact.service";
import { ok } from "@/server/utils/apiResponse";

export const POST = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const updated = await setPrimaryContact(auth, id);
  return ok(updated);
});
