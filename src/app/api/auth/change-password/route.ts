import { hashPassword, verifyPassword } from "@/server/auth/password";
import { setSessionCookie, signToken } from "@/server/auth/session";
import { withAuth } from "@/server/auth/withAuth";
import { AuthAccount } from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { UnauthorizedError } from "@/server/utils/errors";
import { changePasswordSchema } from "@/server/validators/auth";

export const POST = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = changePasswordSchema.parse(body);

  const authAccount = await AuthAccount.findOne({
    employeeId: auth.employeeId,
    workspaceId: auth.workspaceId,
  }).select("+passwordHash");

  if (!authAccount) {
    throw new UnauthorizedError("Authentication required");
  }

  const isCurrentValid = await verifyPassword(
    authAccount.passwordHash ?? "",
    input.currentPassword
  );
  if (!isCurrentValid) {
    throw new UnauthorizedError("Current password is incorrect", "INVALID_CURRENT_PASSWORD");
  }

  authAccount.passwordHash = await hashPassword(input.newPassword);
  authAccount.sessionVersion += 1;
  await authAccount.save();

  const token = await signToken({
    employeeId: auth.employeeId,
    workspaceId: auth.workspaceId,
    sessionVersion: authAccount.sessionVersion,
  });

  const response = ok({ changed: true });
  setSessionCookie(response, token);

  return response;
});
