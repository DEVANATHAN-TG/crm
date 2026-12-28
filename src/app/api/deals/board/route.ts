import { withAuth } from "@/server/auth/withAuth";
import { getDealsBoard } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pipelineId = searchParams.get("pipelineId")?.trim() || undefined;
  const perStageParam = searchParams.get("perStage");
  const parsedPerStage = perStageParam ? Number(perStageParam) : undefined;
  const perStage =
    parsedPerStage && Number.isFinite(parsedPerStage) ? parsedPerStage : 12;

  const board = await getDealsBoard(auth, pipelineId, perStage);
  return ok(board);
});
