import { apiClient } from '@/lib/api/client';
import { StageCategory } from '@/types/crm';

export interface PipelineStageApiDto {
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

export interface PipelineApiDto {
  id: string;
  pipelineName: string;
  isDefault: boolean;
  isActive: boolean;
  version: number;
  stages: PipelineStageApiDto[];
}

export interface CreateStagePayload {
  stageName: string;
  stageOrder: number;
  stageCategory: StageCategory;
  probability: number;
}

export interface UpdateStagePayload {
  stageName?: string;
  stageOrder?: number;
  stageCategory?: StageCategory;
  probability?: number;
  expectedVersion: number;
}

export interface UpdatePipelinePayload {
  pipelineName?: string;
  isDefault?: boolean;
  isActive?: boolean;
  expectedVersion: number;
}

export const pipelinesApi = {
  listPipelines: () => apiClient.get<PipelineApiDto[]>('/api/pipelines'),

  createPipeline: (pipelineName: string) =>
    apiClient.post<unknown>('/api/pipelines', { pipelineName }),

  updatePipeline: (id: string, body: UpdatePipelinePayload) =>
    apiClient.patch<unknown>(`/api/pipelines/${id}`, body),

  archivePipeline: (id: string) =>
    apiClient.post<unknown>(`/api/pipelines/${id}/archive`),

  restorePipeline: (id: string) =>
    apiClient.post<unknown>(`/api/pipelines/${id}/restore`),

  createStage: (pipelineId: string, body: CreateStagePayload) =>
    apiClient.post<unknown>(`/api/pipelines/${pipelineId}/stages`, body),

  updateStage: (
    pipelineId: string,
    stageId: string,
    body: UpdateStagePayload
  ) =>
    apiClient.patch<unknown>(
      `/api/pipelines/${pipelineId}/stages/${stageId}`,
      body
    ),

  reorderStages: (pipelineId: string, orderedStageIds: string[]) =>
    apiClient.put<unknown>(`/api/pipelines/${pipelineId}/stages/reorder`, {
      orderedStageIds,
    }),

  archiveStage: (pipelineId: string, stageId: string) =>
    apiClient.post<unknown>(
      `/api/pipelines/${pipelineId}/stages/${stageId}/archive`
    ),

  restoreStage: (pipelineId: string, stageId: string) =>
    apiClient.post<unknown>(
      `/api/pipelines/${pipelineId}/stages/${stageId}/restore`
    ),
};
