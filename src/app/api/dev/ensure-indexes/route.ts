// TEMPORARY - DELETE later
import { withAuth } from "@/server/auth/withAuth";
import {
  AuthAccount,
  Company,
  CompanyHistory,
  Contact,
  CustomerInteraction,
  Deal,
  DealHistory,
  Employee,
  Lead,
  LeadHistory,
  Notification,
  Pipeline,
  PipelineStage,
  ReportingHierarchy,
  SecurityAuditLog,
  Task,
  UserPermission,
  Workspace,
} from "@/server/models";
import { ok } from "@/server/utils/apiResponse";
import { NotFoundError } from "@/server/utils/errors";

const ALL_MODELS = [
  Workspace,
  Employee,
  AuthAccount,
  UserPermission,
  ReportingHierarchy,
  SecurityAuditLog,
  Lead,
  LeadHistory,
  Company,
  CompanyHistory,
  Contact,
  Pipeline,
  PipelineStage,
  Deal,
  DealHistory,
  Task,
  CustomerInteraction,
  Notification,
] as const;

const INDEX_CONFLICT_CODES = new Set([85, 86]);
const MAX_CONFLICT_RETRIES = 5;

function getMongoErrorCode(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === "number" ? code : undefined;
  }
  return undefined;
}

function extractConflictingIndexName(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "indexName" in error) {
    const indexName = (error as { indexName: unknown }).indexName;
    if (typeof indexName === "string" && indexName.length > 0) {
      return indexName;
    }
  }

  const message = error instanceof Error ? error.message : String(error);
  const nameMatch = /name:\s*"([^"]+)"/.exec(message);
  if (nameMatch?.[1]) {
    return nameMatch[1];
  }

  const indexMatch = /index:\s*([^\s,]+)/.exec(message);
  if (indexMatch?.[1]) {
    return indexMatch[1];
  }

  return null;
}

async function syncModelIndexesWithConflictRecovery(
  model: (typeof ALL_MODELS)[number],
  dropped: string[]
): Promise<string[]> {
  const isDev = process.env.NODE_ENV === "development";
  const collectionName = model.collection.collectionName;

  for (let attempt = 0; attempt <= MAX_CONFLICT_RETRIES; attempt++) {
    try {
      await model.syncIndexes();
      const indexes = await model.collection.indexes();
      return indexes.map((idx) => idx.name ?? "unnamed");
    } catch (error: unknown) {
      const code = getMongoErrorCode(error);
      if (!code || !INDEX_CONFLICT_CODES.has(code) || !isDev || attempt === MAX_CONFLICT_RETRIES) {
        throw error;
      }

      const conflictingName = extractConflictingIndexName(error);
      if (!conflictingName || conflictingName === "_id_") {
        throw error;
      }

      await model.collection.dropIndex(conflictingName);
      dropped.push(`${collectionName}.${conflictingName}`);
    }
  }

  return [];
}

export const GET = withAuth(async () => {
  if (process.env.NODE_ENV === "production") {
    throw new NotFoundError("Not found");
  }

  const results: Record<string, string[] | { error: string }> = {};
  const dropped: string[] = [];

  for (const model of ALL_MODELS) {
    const collectionName = model.collection.collectionName;
    try {
      results[collectionName] = await syncModelIndexesWithConflictRecovery(model, dropped);
    } catch (error: unknown) {
      const code = getMongoErrorCode(error);
      if (code && INDEX_CONFLICT_CODES.has(code) && process.env.NODE_ENV !== "development") {
        throw error;
      }
      console.error(`[ENSURE_INDEXES] Failed for ${collectionName}:`, error);
      results[collectionName] = {
        error: error instanceof Error ? error.message : "Unknown index sync error",
      };
    }
  }

  return ok({
    ...results,
    dropped,
  });
});
