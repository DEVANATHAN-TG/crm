import { withAuth } from "@/server/auth/withAuth";
import { getDealsBoard } from "@/server/services/deal.service";
import { ok } from "@/server/utils/apiResponse";

export const GET = withAuth(async (req, _context, auth) => {
  const pipelineId = req.nextUrl.searchParams.get("pipelineId")?.trim() || undefined;
  const board = await getDealsBoard(auth, pipelineId);
  return ok(board);
});
