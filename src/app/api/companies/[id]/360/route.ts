import { withAuth } from "@/server/auth/withAuth";
import { Company360Tab, getCompany360 } from "@/server/services/company.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";

const VALID_TABS: readonly Company360Tab[] = ["contacts", "deals", "tasks", "activity"];

export const GET = withAuth<{ id: string }>(async (req, context, auth) => {
  const { id } = await context.params;
  const tabParam = req.nextUrl.searchParams.get("tab") ?? "contacts";

  if (!VALID_TABS.includes(tabParam as Company360Tab)) {
    throw new ValidationError("tab must be one of: contacts, deals, tasks, activity");
  }

  const result = await getCompany360(auth, id, tabParam as Company360Tab);
  return ok(result);
});
