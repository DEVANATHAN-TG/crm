import { ClientSession, Document, Model } from "mongoose";
import { ConflictError } from "@/server/utils/errors";

export async function updateWithVersion<T extends Document>(
  model: Model<T>,
  filter: Record<string, unknown>,
  expectedVersion: number,
  update: Record<string, unknown>,
  session?: ClientSession
): Promise<T> {
  const hasOperators = Object.keys(update).some((key) => key.startsWith("$"));

  const updatePayload: Record<string, unknown> = hasOperators
    ? {
        ...update,
        $inc: {
          ...((update.$inc as Record<string, number> | undefined) ?? {}),
          version: 1,
        },
      }
    : {
        $set: update,
        $inc: { version: 1 },
      };

  const updated = await model
    .findOneAndUpdate(
      {
        ...filter,
        version: expectedVersion,
      },
      updatePayload,
      {
        new: true,
        runValidators: true,
        session,
      }
    )
    .exec();

  if (!updated) {
    throw new ConflictError(
      "Record was modified by another request or does not exist",
      undefined,
      "VERSION_CONFLICT"
    );
  }

  return updated;
}
