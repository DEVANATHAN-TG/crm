import { withAuth } from "@/server/auth/withAuth";
import { listEmployeeOptions } from "@/server/services/employee.service";
import { ok } from "@/server/utils/apiResponse";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const search = searchParams.get("search")?.trim() || undefined;
  const limitParam = searchParams.get("limit");
  const parsedLimit = limitParam ? Number(limitParam) : undefined;

  const options = await listEmployeeOptions(auth, {
    search,
    limit:
      parsedLimit && Number.isFinite(parsedLimit) ? parsedLimit : undefined,
  });

  return ok(options);
});
