import { hashPassword } from "@/server/auth/password";
import { hashToken } from "@/server/auth/tokens";
import { AuthAccount } from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { apiHandler } from "@/server/utils/handler";
import { resetPasswordSchema } from "@/server/validators/auth";

export const POST = apiHandler(async (req) => {
  const body: unknown = await req.json();
  const input = resetPasswordSchema.parse(body);

  const tokenHash = hashToken(input.token);
  const authAccount = await AuthAccount.findOne({
    resetTokenHash: tokenHash,
    accountStatus: "Active",
    resetExpiresAt: { $gt: new Date() },
  });

  if (!authAccount) {
    throw new ValidationError("Invalid or expired reset token", undefined, "INVALID_RESET_TOKEN");
  }

  authAccount.passwordHash = await hashPassword(input.password);
  authAccount.resetTokenHash = null;
  authAccount.resetExpiresAt = null;
  authAccount.failedLoginAttempts = 0;
  authAccount.lockedUntil = null;
  authAccount.sessionVersion += 1;
  await authAccount.save();

  return ok({ reset: true });
});
