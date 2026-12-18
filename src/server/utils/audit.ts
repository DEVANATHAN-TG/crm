import { ClientSession, Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import { SecurityAuditLog } from "@/server/models";

export interface WriteAuditLogInput {
  ctx: AuthContext;
  action: string;
  targetCollection: string;
  targetId?: string | Types.ObjectId | null;
  previousValue?: unknown;
  newValue?: unknown;
}

export async function writeAuditLog(
  input: WriteAuditLogInput,
  session?: ClientSession
): Promise<void> {
  await SecurityAuditLog.create(
    [
      {
        workspaceId: input.ctx.workspaceId,
        actorId: input.ctx.employeeId,
        action: input.action,
        targetCollection: input.targetCollection,
        targetId: input.targetId ?? null,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
      },
    ],
    session ? { session, ordered: true } : undefined
  );
}
