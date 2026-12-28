import { ClientSession, Types } from "mongoose";
import { Counter } from "@/server/models/Counter";

export async function nextSequence(
  workspaceId: string | Types.ObjectId,
  key: string,
  session?: ClientSession
): Promise<number> {
  const wsId =
    typeof workspaceId === "string"
      ? new Types.ObjectId(workspaceId)
      : workspaceId;

  const doc = await Counter.findOneAndUpdate(
    { workspaceId: wsId, key },
    { $inc: { seq: 1 } },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      session,
    }
  ).exec();

  return doc.seq;
}

export function formatNumber(prefix: string, seq: number, width = 4): string {
  return `${prefix}-${String(seq).padStart(width, "0")}`;
}
