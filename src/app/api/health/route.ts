import mongoose from "mongoose";
import { ok } from "@/server/utils/apiResponse";
import { apiHandler } from "@/server/utils/handler";

export const GET = apiHandler(async () => {
  const dbStatus = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  return ok({
    status: "ok",
    db: dbStatus,
  });
});
