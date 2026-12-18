import { hashPassword } from "@/server/auth/password";
import { hashToken } from "@/server/auth/tokens";
import { AuthAccount } from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { apiHandler } from "@/server/utils/handler";
import { activateSchema } from "@/server/validators/auth";

export const POST = apiHandler(async (req) => {
  const body: unknown = await req.json();
  const input = activateSchema.parse(body);

  const tokenHash = hashToken(input.token);
  const authAccount = await AuthAccount.findOne({
    activationTokenHash: tokenHash,
    accountStatus: "Pending",
    activationExpiresAt: { $gt: new Date() },
  });

  if (!authAccount) {
    throw new ValidationError(
      "Invalid or expired activation token",
      undefined,
      "INVALID_ACTIVATION_TOKEN"
    );
  }

  authAccount.passwordHash = await hashPassword(input.password);
  authAccount.accountStatus = "Active";
  authAccount.activationTokenHash = null;
  authAccount.activationExpiresAt = null;
  authAccount.failedLoginAttempts = 0;
  authAccount.lockedUntil = null;
  await authAccount.save();

  return ok({ activated: true });
});
