import { withAuth } from "@/server/auth/withAuth";
import { ClosureStatus } from "@/server/models";
import { getDealsBoard } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";

const VALID_CLOSURE_STATUSES: readonly ClosureStatus[] = ["Open", "Won", "Lost"];

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pipelineId = searchParams.get("pipelineId")?.trim() || undefined;
  const perStageParam = searchParams.get("perStage");
  const parsedPerStage = perStageParam ? Number(perStageParam) : undefined;
  const perStage =
    parsedPerStage && Number.isFinite(parsedPerStage) ? parsedPerStage : 12;

  const expectedClosingDate =
    searchParams.get("expectedClosingDate")?.trim() || undefined;
  const assignedEmployeeId =
    searchParams.get("assignedEmployeeId")?.trim() || undefined;
  const closureStatusParam = searchParams.get("closureStatus")?.trim();

  let closureStatus: ClosureStatus | undefined;
  if (closureStatusParam) {
    if (!VALID_CLOSURE_STATUSES.includes(closureStatusParam as ClosureStatus)) {
      throw new ValidationError("Invalid closureStatus filter");
    }
    closureStatus = closureStatusParam as ClosureStatus;
  }

  const board = await getDealsBoard(auth, pipelineId, perStage, {
    expectedClosingDate,
    closureStatus,
    assignedEmployeeId,
  });
  return ok(board);
});
