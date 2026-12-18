import { withAuth } from "@/server/auth/withAuth";
import {
  getWorkspaceSettings,
  updateWorkspaceSettings,
} from "@/server/services/settings.service";
import { ok } from "@/server/utils/apiResponse";
import { updateWorkspaceSettingsSchema } from "@/server/validators/settings";

export const GET = withAuth(async (_req, _context, auth) => {
  const settings = await getWorkspaceSettings(auth);
  return ok(settings);
});

export const PATCH = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = updateWorkspaceSettingsSchema.parse(body);

  const updated = await updateWorkspaceSettings(auth, input);
  return ok(updated);
});
