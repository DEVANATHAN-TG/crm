import { withAuth } from "@/server/auth/withAuth";
import { InteractionEntityType } from "@/server/models";
import {
  createInteraction,
  listInteractions,
} from "@/server/services/interaction.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { parsePagination } from "@/server/utils/pagination";
import { createInteractionSchema } from "@/server/validators/interaction";

const VALID_ENTITY_TYPES: readonly InteractionEntityType[] = ["Lead", "Company"];

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const entityTypeParam = searchParams.get("entityType")?.trim();
  const entityId = searchParams.get("entityId")?.trim();

  if (
    !entityTypeParam ||
    !VALID_ENTITY_TYPES.includes(entityTypeParam as InteractionEntityType)
  ) {
    throw new ValidationError("entityType must be Lead or Company");
  }
  if (!entityId) {
    throw new ValidationError("entityId is required");
  }

  const { items, total } = await listInteractions(auth, pagination, {
    entityType: entityTypeParam as InteractionEntityType,
    entityId,
  });

  return ok(items, 200, {
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.ceil(total / pagination.limit),
  });
});

export const POST = withAuth(async (req, _context, auth) => {
  const body: unknown = await req.json();
  const input = createInteractionSchema.parse(body);

  const interaction = await createInteraction(auth, input);
  return ok(interaction, 201);
});
