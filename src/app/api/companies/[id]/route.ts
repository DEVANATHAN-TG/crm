import { withAuth } from "@/server/auth/withAuth";
import { getCompanyById, updateCompany } from "@/server/services/company.service";
import { ok } from "@/server/utils/apiResponse";
import { updateCompanySchema } from "@/server/validators/customer";

export const GET = withAuth<{ id: string }>(async (_req, context, auth) => {
  const { id } = await context.params;
  const result = await getCompanyById(auth, id);
  return ok(result);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = updateCompanySchema.parse(body);

  const updated = await updateCompany(auth, id, input);
  return ok(updated);
});
