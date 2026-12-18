import { withAuth } from "@/server/auth/withAuth";
import {
  manageLoginAccountStatus,
  provisionLoginAccount,
} from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";
import {
  loginAccountPatchSchema,
  loginAccountPostSchema,
} from "@/server/validators/employee";

export const POST = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = loginAccountPostSchema.parse(body);

  const result = await provisionLoginAccount(auth, id, input.action);
  return ok(result, 201);
});

export const PATCH = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const body: unknown = await req.json();
  const input = loginAccountPatchSchema.parse(body);

  const result = await manageLoginAccountStatus(auth, id, input.action);
  return ok(result);
});
