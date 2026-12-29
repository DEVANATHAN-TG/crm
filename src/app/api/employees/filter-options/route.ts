import { withAuth } from "@/server/auth/withAuth";
import { Employee } from "@/server/models";
import { getAllowedEmployeeIds, requireAction } from "@/server/rbac";
import { ModuleKey } from "@/server/types/rbac";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";

const ALLOWED_FILTER_MODULES: readonly ModuleKey[] = [
  "Leads",
  "Customers",
  "Deals",
  "Tasks",
  "Capa",
  "Reports",
  "Dashboard",
  "Employees",
];

export const GET = withAuth(async (req, _context, auth) => {
  const moduleParam = req.nextUrl.searchParams.get("module")?.trim() as
    | ModuleKey
    | undefined;

  if (!moduleParam || !ALLOWED_FILTER_MODULES.includes(moduleParam)) {
    throw new ValidationError(
      `Invalid module. Expected one of: ${ALLOWED_FILTER_MODULES.join(", ")}`
    );
  }

  requireAction(auth, moduleParam, "View");

  const allowedIds = await getAllowedEmployeeIds(auth, moduleParam);
  const docs = await Employee.find({
    _id: { $in: allowedIds },
    workspaceId: auth.workspaceId,
    isArchived: false,
  })
    .select("_id fullName")
    .sort({ fullName: 1 })
    .lean();

  const items = docs
    .map((d) => ({
      id: d._id.toString(),
      fullName: d.fullName,
      isMe: d._id.toString() === auth.employeeId,
    }))
    .sort((a, b) => {
      if (a.isMe && !b.isMe) return -1;
      if (!a.isMe && b.isMe) return 1;
      return a.fullName.localeCompare(b.fullName);
    });

  return ok(items);
});
