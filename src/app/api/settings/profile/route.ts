import { withAuth } from "@/server/auth/withAuth";
import { getOwnProfile, updateOwnProfile } from "@/server/services/settings.service";
import { ok } from "@/server/utils/apiResponse";
import { updateProfileSchema } from "@/server/validators/settings";

export const GET = withAuth(async (_req, _context, auth) => {
  const profile = await getOwnProfile(auth);
  return ok(profile);
});

export const PATCH = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = updateProfileSchema.parse(body);

  const updated = await updateOwnProfile(auth, input);
  return ok(updated);
});
