import { Types } from "mongoose";
import { AuthContext } from "@/server/auth/withAuth";
import {
  Deal,
  IPipelineDocument,
  IPipelineStageDocument,
  Pipeline,
  PipelineStage,
  StageCategory,
} from "@/server/models";
import { hasAction, hasAuthority, requireAction } from "@/server/rbac";
import { writeAuditLog } from "@/server/utils/audit";
import { buildDiff } from "@/server/utils/diff";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { updateWithVersion } from "@/server/utils/optimisticUpdate";
import { withTransaction } from "@/server/utils/transaction";

function assertValidObjectId(id: string, label = "ID"): void {
  if (!Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
}

function requirePipelineWrite(ctx: AuthContext): void {
  const allowed =
    hasAuthority(ctx.permissions, "Manage Pipeline Configuration") ||
    hasAction(ctx.permissions, "Pipelines", "Configure") ||
    hasAction(ctx.permissions, "Pipelines", "Edit");
  if (!allowed) {
    throw new ForbiddenError("Missing permission to modify pipelines or stages");
  }
}

function normalizeProbability(category: StageCategory, probability: number): number {
  if (category === "Won") return 100;
  if (category === "Lost") return 0;
  return Math.max(0, Math.min(100, probability));
}

export interface StageWithMetrics {
  id: string;
  pipelineId: string;
  stageName: string;
  stageOrder: number;
  stageCategory: StageCategory;
  probability: number;
  version: number;
  activeDealCount: number;
  openValue: number;
}

export interface PipelineWithStages {
  id: string;
  pipelineName: string;
  isDefault: boolean;
  isActive: boolean;
  version: number;
  stages: StageWithMetrics[];
}

export async function listPipelines(
  ctx: AuthContext
): Promise<PipelineWithStages[]> {
  requireAction(ctx, "Pipelines", "View");

  const workspaceObjectId = new Types.ObjectId(ctx.workspaceId);

  const [pipelines, stages, dealStats] = await Promise.all([
    Pipeline.find({ workspaceId: ctx.workspaceId, isArchived: false })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean(),
    PipelineStage.find({ workspaceId: ctx.workspaceId, isArchived: false })
      .sort({ stageOrder: 1 })
      .lean(),
    Deal.aggregate<{
      _id: Types.ObjectId;
      activeDealCount: number;
      openValue: number;
    }>([
      { $match: { workspaceId: workspaceObjectId, isArchived: false } },
      {
        $group: {
          _id: "$dealStageId",
          activeDealCount: { $sum: 1 },
          openValue: {
            $sum: {
              $cond: [
                { $eq: ["$closureStatus", "Open"] },
                { $toDouble: "$dealValue" },
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const statsByStage = new Map(
    dealStats.map((s) => [
      s._id.toString(),
      { activeDealCount: s.activeDealCount, openValue: s.openValue },
    ])
  );

  const stagesByPipeline = new Map<string, StageWithMetrics[]>();
  for (const stage of stages) {
    const pId = stage.pipelineId.toString();
    const sId = stage._id.toString();
    const metrics = statsByStage.get(sId) ?? { activeDealCount: 0, openValue: 0 };

    const list = stagesByPipeline.get(pId) ?? [];
    list.push({
      id: sId,
      pipelineId: pId,
      stageName: stage.stageName,
      stageOrder: stage.stageOrder,
      stageCategory: stage.stageCategory,
      probability: stage.probability,
      version: stage.version,
      activeDealCount: metrics.activeDealCount,
      openValue: metrics.openValue,
    });
    stagesByPipeline.set(pId, list);
  }

  return pipelines.map((p) => {
    const id = p._id.toString();
    return {
      id,
      pipelineName: p.pipelineName,
      isDefault: p.isDefault,
      isActive: p.isActive,
      version: p.version,
      stages: stagesByPipeline.get(id) ?? [],
    };
  });
}

export async function createPipeline(
  ctx: AuthContext,
  pipelineName: string
): Promise<{ pipeline: IPipelineDocument; stages: IPipelineStageDocument[] }> {
  requirePipelineWrite(ctx);

  const existing = await Pipeline.findOne({
    workspaceId: ctx.workspaceId,
    pipelineName,
    isArchived: false,
  }).lean();
  if (existing) {
    throw new ConflictError("An active pipeline with this name already exists");
  }

  return withTransaction(async (session) => {
    const [pipeline] = await Pipeline.create(
      [
        {
          workspaceId: ctx.workspaceId,
          pipelineName,
          isDefault: false,
          isActive: true,
        },
      ],
      { session, ordered: true }
    );

    const stages = await PipelineStage.create(
      [
        {
          workspaceId: ctx.workspaceId,
          pipelineId: pipeline._id,
          stageName: "Qualification",
          stageOrder: 1,
          stageCategory: "Open",
          probability: 25,
        },
        {
          workspaceId: ctx.workspaceId,
          pipelineId: pipeline._id,
          stageName: "Closed Won",
          stageOrder: 2,
          stageCategory: "Won",
          probability: 100,
        },
        {
          workspaceId: ctx.workspaceId,
          pipelineId: pipeline._id,
          stageName: "Closed Lost",
          stageOrder: 3,
          stageCategory: "Lost",
          probability: 0,
        },
      ],
      { session, ordered: true }
    );

    await writeAuditLog(
      {
        ctx,
        action: "PIPELINE_CREATED",
        targetCollection: "pipelines",
        targetId: pipeline._id,
        newValue: { pipelineName: pipeline.pipelineName },
      },
      session
    );

    return { pipeline, stages };
  });
}

export async function updatePipeline(
  ctx: AuthContext,
  pipelineId: string,
  input: {
    pipelineName?: string;
    isDefault?: boolean;
    isActive?: boolean;
    expectedVersion: number;
  }
): Promise<IPipelineDocument> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");

  const existing = await Pipeline.findOne({
    _id: pipelineId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  });
  if (!existing) {
    throw new NotFoundError("Pipeline not found");
  }

  if (input.pipelineName && input.pipelineName !== existing.pipelineName) {
    const dup = await Pipeline.findOne({
      workspaceId: ctx.workspaceId,
      pipelineName: input.pipelineName,
      isArchived: false,
      _id: { $ne: pipelineId },
    }).lean();
    if (dup) {
      throw new ConflictError("An active pipeline with this name already exists");
    }
  }

  const updateFields: Record<string, unknown> = {};
  if (input.pipelineName !== undefined) updateFields.pipelineName = input.pipelineName;
  if (input.isDefault !== undefined) updateFields.isDefault = input.isDefault;
  if (input.isActive !== undefined) updateFields.isActive = input.isActive;

  return withTransaction(async (session) => {
    if (input.isDefault === true) {
      await Pipeline.updateMany(
        {
          workspaceId: ctx.workspaceId,
          isDefault: true,
          isArchived: false,
          _id: { $ne: pipelineId },
        },
        { $set: { isDefault: false } },
        { session }
      );
    }

    const updated = await updateWithVersion<IPipelineDocument>(
      Pipeline,
      { _id: pipelineId, workspaceId: ctx.workspaceId, isArchived: false },
      input.expectedVersion,
      updateFields,
      session
    );

    const beforeObj = existing.toObject() as unknown as Record<string, unknown>;
    const afterObj = updated.toObject() as unknown as Record<string, unknown>;
    const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
      "pipelineName",
      "isDefault",
      "isActive",
    ]);

    await writeAuditLog(
      {
        ctx,
        action: "PIPELINE_UPDATED",
        targetCollection: "pipelines",
        targetId: updated._id,
        previousValue,
        newValue,
      },
      session
    );

    return updated;
  });
}

export async function archivePipeline(
  ctx: AuthContext,
  pipelineId: string
): Promise<IPipelineDocument> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");

  const pipeline = await Pipeline.findOne({
    _id: pipelineId,
    workspaceId: ctx.workspaceId,
  });
  if (!pipeline) {
    throw new NotFoundError("Pipeline not found");
  }

  if (pipeline.isDefault) {
    throw new ConflictError("Default pipeline cannot be archived");
  }

  const activeDealCount = await Deal.countDocuments({
    workspaceId: ctx.workspaceId,
    pipelineId,
    isArchived: false,
  });
  if (activeDealCount > 0) {
    throw new ConflictError("Cannot archive a pipeline that has active deals");
  }

  if (pipeline.isArchived) {
    return pipeline;
  }

  pipeline.isArchived = true;
  pipeline.archivedAt = new Date();
  pipeline.archivedBy = new Types.ObjectId(ctx.employeeId);
  pipeline.version += 1;
  await pipeline.save();

  await writeAuditLog({
    ctx,
    action: "PIPELINE_ARCHIVED",
    targetCollection: "pipelines",
    targetId: pipeline._id,
    previousValue: { isArchived: false },
    newValue: { isArchived: true },
  });

  return pipeline;
}

export async function restorePipeline(
  ctx: AuthContext,
  pipelineId: string
): Promise<IPipelineDocument> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");

  const pipeline = await Pipeline.findOne({
    _id: pipelineId,
    workspaceId: ctx.workspaceId,
  });
  if (!pipeline) {
    throw new NotFoundError("Pipeline not found");
  }

  if (!pipeline.isArchived) {
    return pipeline;
  }

  const dup = await Pipeline.findOne({
    workspaceId: ctx.workspaceId,
    pipelineName: pipeline.pipelineName,
    isArchived: false,
    _id: { $ne: pipelineId },
  }).lean();
  if (dup) {
    throw new ConflictError("An active pipeline with this name already exists");
  }

  pipeline.isArchived = false;
  pipeline.archivedAt = null;
  pipeline.archivedBy = null;
  pipeline.version += 1;
  await pipeline.save();

  await writeAuditLog({
    ctx,
    action: "PIPELINE_RESTORED",
    targetCollection: "pipelines",
    targetId: pipeline._id,
    previousValue: { isArchived: true },
    newValue: { isArchived: false },
  });

  return pipeline;
}

export async function createPipelineStage(
  ctx: AuthContext,
  pipelineId: string,
  input: {
    stageName: string;
    stageOrder: number;
    stageCategory: StageCategory;
    probability: number;
  }
): Promise<IPipelineStageDocument> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");

  const pipeline = await Pipeline.findOne({
    _id: pipelineId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  }).lean();
  if (!pipeline) {
    throw new NotFoundError("Pipeline not found");
  }

  const dup = await PipelineStage.findOne({
    workspaceId: ctx.workspaceId,
    pipelineId,
    stageName: input.stageName,
    isArchived: false,
  }).lean();
  if (dup) {
    throw new ConflictError("A stage with this name already exists in the pipeline");
  }

  const probability = normalizeProbability(input.stageCategory, input.probability);

  const [stage] = await PipelineStage.create([
    {
      workspaceId: ctx.workspaceId,
      pipelineId,
      stageName: input.stageName,
      stageOrder: input.stageOrder,
      stageCategory: input.stageCategory,
      probability,
    },
  ]);

  await writeAuditLog({
    ctx,
    action: "PIPELINE_STAGE_CREATED",
    targetCollection: "pipeline_stages",
    targetId: stage._id,
    newValue: {
      pipelineId,
      stageName: stage.stageName,
      stageOrder: stage.stageOrder,
      stageCategory: stage.stageCategory,
      probability: stage.probability,
    },
  });

  return stage;
}

export async function updatePipelineStage(
  ctx: AuthContext,
  pipelineId: string,
  stageId: string,
  input: {
    stageName?: string;
    stageOrder?: number;
    stageCategory?: StageCategory;
    probability?: number;
    expectedVersion: number;
  }
): Promise<IPipelineStageDocument> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");
  assertValidObjectId(stageId, "stageId");

  const existing = await PipelineStage.findOne({
    _id: stageId,
    pipelineId,
    workspaceId: ctx.workspaceId,
    isArchived: false,
  });
  if (!existing) {
    throw new NotFoundError("Pipeline stage not found");
  }

  if (input.stageName && input.stageName !== existing.stageName) {
    const dup = await PipelineStage.findOne({
      workspaceId: ctx.workspaceId,
      pipelineId,
      stageName: input.stageName,
      isArchived: false,
      _id: { $ne: stageId },
    }).lean();
    if (dup) {
      throw new ConflictError("A stage with this name already exists in the pipeline");
    }
  }

  if (input.stageCategory && input.stageCategory !== existing.stageCategory) {
    const remainingOfOldCategory = await PipelineStage.countDocuments({
      workspaceId: ctx.workspaceId,
      pipelineId,
      stageCategory: existing.stageCategory,
      isArchived: false,
      _id: { $ne: stageId },
    });
    if (remainingOfOldCategory === 0) {
      throw new ConflictError(
        `Cannot change category of the last ${existing.stageCategory} stage in the pipeline`
      );
    }
  }

  const effectiveCategory = input.stageCategory ?? existing.stageCategory;
  const rawProbability = input.probability ?? existing.probability;
  const normalizedProbability = normalizeProbability(effectiveCategory, rawProbability);

  const updateFields: Record<string, unknown> = {
    probability: normalizedProbability,
  };
  if (input.stageName !== undefined) updateFields.stageName = input.stageName;
  if (input.stageOrder !== undefined) updateFields.stageOrder = input.stageOrder;
  if (input.stageCategory !== undefined) updateFields.stageCategory = input.stageCategory;

  const updated = await updateWithVersion<IPipelineStageDocument>(
    PipelineStage,
    { _id: stageId, pipelineId, workspaceId: ctx.workspaceId, isArchived: false },
    input.expectedVersion,
    updateFields
  );

  const beforeObj = existing.toObject() as unknown as Record<string, unknown>;
  const afterObj = updated.toObject() as unknown as Record<string, unknown>;
  const { previousValue, newValue } = buildDiff(beforeObj, afterObj, [
    "stageName",
    "stageOrder",
    "stageCategory",
    "probability",
  ]);

  await writeAuditLog({
    ctx,
    action: "PIPELINE_STAGE_UPDATED",
    targetCollection: "pipeline_stages",
    targetId: updated._id,
    previousValue,
    newValue,
  });

  return updated;
}

export async function reorderPipelineStages(
  ctx: AuthContext,
  pipelineId: string,
  orderedStageIds: string[]
): Promise<IPipelineStageDocument[]> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");

  const activeStages = await PipelineStage.find({
    workspaceId: ctx.workspaceId,
    pipelineId,
    isArchived: false,
  })
    .select("_id stageOrder")
    .lean();

  if (activeStages.length === 0) {
    throw new NotFoundError("Pipeline not found or has no active stages");
  }

  const activeIdSet = new Set(activeStages.map((s) => s._id.toString()));
  const uniqueRequested = new Set(orderedStageIds);

  if (
    uniqueRequested.size !== orderedStageIds.length ||
    orderedStageIds.length !== activeIdSet.size ||
    orderedStageIds.some((id) => !activeIdSet.has(id))
  ) {
    throw new ValidationError(
      "orderedStageIds must include every active stage in the pipeline exactly once"
    );
  }

  return withTransaction(async (session) => {
    for (let i = 0; i < orderedStageIds.length; i += 1) {
      await PipelineStage.updateOne(
        {
          _id: orderedStageIds[i],
          pipelineId,
          workspaceId: ctx.workspaceId,
          isArchived: false,
        },
        {
          $set: { stageOrder: i + 1 },
          $inc: { version: 1 },
        },
        { session }
      );
    }

    await writeAuditLog(
      {
        ctx,
        action: "PIPELINE_STAGES_REORDERED",
        targetCollection: "pipeline_stages",
        targetId: pipelineId,
        newValue: { orderedStageIds },
      },
      session
    );

    return PipelineStage.find({
      workspaceId: ctx.workspaceId,
      pipelineId,
      isArchived: false,
    })
      .sort({ stageOrder: 1 })
      .session(session);
  });
}

export async function archivePipelineStage(
  ctx: AuthContext,
  pipelineId: string,
  stageId: string
): Promise<IPipelineStageDocument> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");
  assertValidObjectId(stageId, "stageId");

  const stage = await PipelineStage.findOne({
    _id: stageId,
    pipelineId,
    workspaceId: ctx.workspaceId,
  });
  if (!stage) {
    throw new NotFoundError("Pipeline stage not found");
  }

  if (stage.isArchived) {
    return stage;
  }

  const [activeDealsCount, otherStagesInCategory] = await Promise.all([
    Deal.countDocuments({
      workspaceId: ctx.workspaceId,
      dealStageId: stageId,
      isArchived: false,
    }),
    PipelineStage.countDocuments({
      workspaceId: ctx.workspaceId,
      pipelineId,
      stageCategory: stage.stageCategory,
      isArchived: false,
      _id: { $ne: stageId },
    }),
  ]);

  if (activeDealsCount > 0) {
    throw new ConflictError("Cannot archive a stage that has active deals");
  }
  if (otherStagesInCategory === 0) {
    throw new ConflictError(
      `Cannot archive the last ${stage.stageCategory} stage in the pipeline`
    );
  }

  stage.isArchived = true;
  stage.archivedAt = new Date();
  stage.archivedBy = new Types.ObjectId(ctx.employeeId);
  stage.version += 1;
  await stage.save();

  await writeAuditLog({
    ctx,
    action: "PIPELINE_STAGE_ARCHIVED",
    targetCollection: "pipeline_stages",
    targetId: stage._id,
    previousValue: { isArchived: false },
    newValue: { isArchived: true },
  });

  return stage;
}

export async function restorePipelineStage(
  ctx: AuthContext,
  pipelineId: string,
  stageId: string
): Promise<IPipelineStageDocument> {
  requirePipelineWrite(ctx);
  assertValidObjectId(pipelineId, "pipelineId");
  assertValidObjectId(stageId, "stageId");

  const stage = await PipelineStage.findOne({
    _id: stageId,
    pipelineId,
    workspaceId: ctx.workspaceId,
  });
  if (!stage) {
    throw new NotFoundError("Pipeline stage not found");
  }

  if (!stage.isArchived) {
    return stage;
  }

  const dup = await PipelineStage.findOne({
    workspaceId: ctx.workspaceId,
    pipelineId,
    stageName: stage.stageName,
    isArchived: false,
    _id: { $ne: stageId },
  }).lean();
  if (dup) {
    throw new ConflictError("An active stage with this name already exists in the pipeline");
  }

  stage.isArchived = false;
  stage.archivedAt = null;
  stage.archivedBy = null;
  stage.version += 1;
  await stage.save();

  await writeAuditLog({
    ctx,
    action: "PIPELINE_STAGE_RESTORED",
    targetCollection: "pipeline_stages",
    targetId: stage._id,
    previousValue: { isArchived: true },
    newValue: { isArchived: false },
  });

  return stage;
}
