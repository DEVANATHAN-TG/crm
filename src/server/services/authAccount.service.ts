import { ClientSession } from "mongoose";
import { generateOneTimeToken } from "@/server/auth/tokens";
import { AuthAccount, Employee } from "@/server/models";
import { ConflictError, NotFoundError } from "@/server/utils/errors";

export interface ActivationLinkResult {
  activationLink: string;
  expiresAt: Date;
}

export interface CreateActivationLinkOptions {
  workspaceId?: string;
  session?: ClientSession;
  allowReset?: boolean;
}

export async function createActivationLink(
  employeeId: string,
  options?: CreateActivationLinkOptions
): Promise<ActivationLinkResult> {
  const employeeQuery: Record<string, unknown> = {
    _id: employeeId,
    isArchived: false,
  };
  if (options?.workspaceId) {
    employeeQuery.workspaceId = options.workspaceId;
  }

  const employee = await Employee.findOne(employeeQuery).session(options?.session ?? null);
  if (!employee) {
    throw new NotFoundError("Employee not found");
  }

  const { rawToken, tokenHash, expiresAt } = generateOneTimeToken();

  const existingAccount = await AuthAccount.findOne({
    employeeId: employee._id,
    workspaceId: employee.workspaceId,
  }).session(options?.session ?? null);

  if (!existingAccount) {
    await AuthAccount.create(
      [
        {
          workspaceId: employee.workspaceId,
          employeeId: employee._id,
          email: employee.email,
          accountStatus: "Pending",
          activationTokenHash: tokenHash,
          activationExpiresAt: expiresAt,
        },
      ],
      options?.session ? { session: options.session, ordered: true } : undefined
    );
  } else {
    if (existingAccount.accountStatus !== "Pending" && !options?.allowReset) {
      throw new ConflictError("Activation link can only be generated for pending accounts");
    }
    if (options?.allowReset && existingAccount.accountStatus !== "Pending") {
      existingAccount.accountStatus = "Pending";
      existingAccount.sessionVersion += 1;
    }
    existingAccount.activationTokenHash = tokenHash;
    existingAccount.activationExpiresAt = expiresAt;
    await existingAccount.save({ session: options?.session });
  }

  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const activationLink = `${appUrl}/activate?token=${rawToken}`;

  return {
    activationLink,
    expiresAt,
  };
}
