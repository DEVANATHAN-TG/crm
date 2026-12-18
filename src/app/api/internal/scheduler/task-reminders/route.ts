import { runReminderSweep } from "@/server/services/reminder.service";
import { ok } from "@/server/utils/apiResponse";
import { UnauthorizedError } from "@/server/utils/errors";
import { apiHandler } from "@/server/utils/handler";

/**
 * Trigger this endpoint periodically from a scheduler:
 * - Vercel Cron: configure in `vercel.json` (`"path": "/api/internal/scheduler/task-reminders"`, `"schedule": "* * * * *"`)
 *   or call from a lightweight cron worker (`node-cron`) sending `x-cron-secret: process.env.CRON_SECRET`.
 */
export const POST = apiHandler(async (req) => {
  const expectedSecret = process.env.CRON_SECRET;
  const providedSecret = req.headers.get("x-cron-secret");

  if (!expectedSecret || providedSecret !== expectedSecret) {
    throw new UnauthorizedError("Invalid cron secret");
  }

  const result = await runReminderSweep();
  return ok(result);
});
