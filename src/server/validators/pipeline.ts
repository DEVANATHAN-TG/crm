import { z } from "zod";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

export const createPipelineSchema = z.object({
  pipelineName: z.string().trim().min(1, "Pipeline name is required").max(80),
});

export const updatePipelineSchema = z.object({
  pipelineName: z.string().trim().min(1).max(80).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  expectedVersion: z.number().int().min(0),
});

export const createStageSchema = z.object({
  stageName: z.string().trim().min(1, "Stage name is required").max(80),
  stageOrder: z.number().int().min(1),
  stageCategory: z.enum(["Open", "Won", "Lost"]),
  probability: z.number().min(0).max(100),
});

export const updateStageSchema = z.object({
  stageName: z.string().trim().min(1).max(80).optional(),
  stageOrder: z.number().int().min(1).optional(),
  stageCategory: z.enum(["Open", "Won", "Lost"]).optional(),
  probability: z.number().min(0).max(100).optional(),
  expectedVersion: z.number().int().min(0),
});

export const reorderStagesSchema = z.object({
  orderedStageIds: z.array(objectIdString).min(1),
});
