import { withAuth } from "@/server/auth/withAuth";
import { getEmployeeHierarchy } from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";

export const GET = withAuth(async (_req, _context, auth) => {
  const hierarchy = await getEmployeeHierarchy(auth);
  return ok(hierarchy);
});
