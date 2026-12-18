import { Schema } from "mongoose";

function blockAppendOnlyMutation(this: unknown): never {
  throw new Error("This collection is append-only and cannot be modified or deleted");
}

export function applyAppendOnlyHooks(schema: Schema): void {
  schema.pre(
    [
      "updateOne",
      "updateMany",
      "findOneAndUpdate",
      "deleteOne",
      "deleteMany",
      "findOneAndDelete",
    ],
    blockAppendOnlyMutation
  );
}
