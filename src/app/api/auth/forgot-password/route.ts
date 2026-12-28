import { generateOneTimeToken } from "@/server/auth/tokens";
import { AuthAccount } from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { apiHandler } from "@/server/utils/handler";
import { forgotPasswordSchema } from "@/server/validators/auth";

const GENERIC_RESPONSE = {
  message: "If an active account exists for that email, a password reset link has been sent.",
};

export const POST = apiHandler(async (req) => {
  const body: unknown = await req.json();
  const input = forgotPasswordSchema.parse(body);

  const authAccount = await AuthAccount.findOne({
    email: input.email,
    accountStatus: "Active",
  });

  if (!authAccount) {
    return ok(GENERIC_RESPONSE);
  }

  const { rawToken, tokenHash, expiresAt } = generateOneTimeToken();
  authAccount.resetTokenHash = tokenHash;
  authAccount.resetExpiresAt = expiresAt;
  await authAccount.save();

  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const resetLink = `${appUrl}/reset-password?token=${rawToken}`;

  // TODO: Integrate transactional email service to send password reset link
  console.log("[AUTH] Password reset link:", resetLink);

  // Security guard: NEVER expose reset links in production responses
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.EXPOSE_DEV_LINKS === "true"
  ) {
    return ok({
      ...GENERIC_RESPONSE,
      devResetUrl: resetLink,
    });
  }

  return ok(GENERIC_RESPONSE);
});
