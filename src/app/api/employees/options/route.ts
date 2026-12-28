import { withAuth } from "@/server/auth/withAuth";
import { listEmployeeOptions } from "@/server/services/employee.service";
import { ALL_MODULES, ModuleKey } from "@/server/types/rbac";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const search = searchParams.get("search")?.trim() || undefined;
  const limitParam = searchParams.get("limit");
  const parsedLimit = limitParam ? Number(limitParam) : undefined;
  const moduleParam = searchParams.get("module")?.trim() || undefined;

  let scopedModule: ModuleKey | undefined;
  if (moduleParam) {
    if (!ALL_MODULES.includes(moduleParam as ModuleKey)) {
      throw new ValidationError(`Invalid module filter: ${moduleParam}`);
    }
    scopedModule = moduleParam as ModuleKey;
  }

  const options = await listEmployeeOptions(auth, {
    search,
    limit:
      parsedLimit && Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    module: scopedModule,
  });

  return ok(options);
});
