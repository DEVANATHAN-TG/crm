import { withAuth } from "@/server/auth/withAuth";
import { getContactById, updateContact } from "@/server/services/contact.service";
import { ok } from "@/server/utils/apiResponse";
import { updateContactSchema } from "@/server/validators/customer";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const contact = await getContactById(auth, id);
  return ok(contact);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateContactSchema.parse(body);

  const updated = await updateContact(auth, id, input);
  return ok(updated);
});
