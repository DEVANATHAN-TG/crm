import { apiClient, PaginationMeta } from '@/lib/api/client';
import { TaskItem } from '@/types/crm';

import { TaskSegmentKey } from '@/lib/taskSegments';

export type TaskSegment = TaskSegmentKey;

export type BackendTaskStatus =
  | 'Pending'
  | 'InProgress'
  | 'Completed'
  | 'Cancelled';

export type BackendTaskRelatedEntityType =
  | 'Lead'
  | 'Company'
  | 'Contact'
  | 'Deal';

export interface ResolvedRelatedEntityDto {
  type: BackendTaskRelatedEntityType;
  id: string;
  label: string;
}

export interface BackendTaskDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  taskTitle: string;
  taskType: 'Task' | 'FollowUp';
  description?: string | null;
  relatedEntityType?: BackendTaskRelatedEntityType | null;
  relatedEntityId?: string | null;
  relatedEntity?: ResolvedRelatedEntityDto | null;
  assignedEmployeeId: string;
  createdBy: string;
  createdByUser?: { id: string; fullName: string } | null;
  dueAt: string;
  remindAt?: string | null;
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  status: BackendTaskStatus;
  completedAt?: string | null;
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskWithMeta {
  task: TaskItem;
  version: number;
  relatedEntity?: ResolvedRelatedEntityDto | null;
  createdByUser?: { id: string; fullName: string } | null;
}

export interface CalendarTaskItemDto {
  id: string;
  title: string;
  dueAt: string;
  priority: TaskItem['priority'];
  status: BackendTaskStatus;
  taskType: TaskItem['taskType'];
  assignee: { id: string; fullName: string } | null;
  relatedLabel: string | null;
  isOverdue: boolean;
  version: number;
}

export interface TasksCalendarResponse {
  timeZone: string;
  days: Record<string, { total: number; items: CalendarTaskItemDto[] }>;
}

export interface ListTasksParams {
  page?: number;
  limit?: number;
  segment?: TaskSegment;
  status?: TaskItem['status'] | BackendTaskStatus;
  priority?: TaskItem['priority'];
  taskType?: TaskItem['taskType'];
  assignedEmployeeId?: string;
  relatedEntityType?: BackendTaskRelatedEntityType;
  relatedEntityId?: string;
  isArchived?: boolean;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateTaskPayload {
  taskTitle: string;
  taskType?: 'Task' | 'FollowUp';
  description?: string;
  relatedEntityType?: BackendTaskRelatedEntityType | null;
  relatedEntityId?: string | null;
  assignedEmployeeId?: string | null;
  dueAt: string;
  remindAt?: string | null;
  priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
  status?: BackendTaskStatus;
}

export interface UpdateTaskPayload {
  taskTitle?: string;
  taskType?: 'Task' | 'FollowUp';
  description?: string | null;
  relatedEntityType?: BackendTaskRelatedEntityType | null;
  relatedEntityId?: string | null;
  assignedEmployeeId?: string | null;
  dueAt?: string;
  remindAt?: string | null;
  priority?: 'Low' | 'Normal' | 'High' | 'Urgent';
  status?: BackendTaskStatus;
  expectedVersion: number;
}

export function toBackendTaskStatus(
  status: TaskItem['status'] | BackendTaskStatus
): BackendTaskStatus {
  if (status === 'In Progress') return 'InProgress';
  return status;
}

export function fromBackendTaskStatus(
  status: BackendTaskStatus
): TaskItem['status'] {
  if (status === 'InProgress') return 'In Progress';
  return status;
}

export function mapTaskDto(dto: BackendTaskDto): TaskWithMeta {
  return {
    task: {
      id: dto.id ?? dto._id ?? '',
      workspaceId: String(dto.workspaceId),
      taskTitle: dto.taskTitle,
      taskType: dto.taskType,
      description: dto.description ?? undefined,
      relatedEntityType: dto.relatedEntityType ?? undefined,
      relatedEntityId: dto.relatedEntityId
        ? String(dto.relatedEntityId)
        : undefined,
      assignedEmployeeId: String(dto.assignedEmployeeId),
      dueAt: dto.dueAt,
      remindAt: dto.remindAt ?? undefined,
      priority: dto.priority,
      status: fromBackendTaskStatus(dto.status),
      completedAt: dto.completedAt ?? undefined,
      isArchived: dto.isArchived,
      createdAt: dto.createdAt,
    },
    version: dto.version ?? 0,
    relatedEntity: dto.relatedEntity ?? null,
    createdByUser: dto.createdByUser ?? null,
  };
}

export const tasksApi = {
  listTasks: async (
    params: ListTasksParams = {},
    signal?: AbortSignal
  ): Promise<{ items: BackendTaskDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.segment) qs.set('segment', params.segment);
    if (params.status) qs.set('status', toBackendTaskStatus(params.status));
    if (params.priority) qs.set('priority', params.priority);
    if (params.taskType) qs.set('taskType', params.taskType);
    if (params.assignedEmployeeId) {
      qs.set('assignedEmployeeId', params.assignedEmployeeId);
    }
    if (params.relatedEntityType) {
      qs.set('relatedEntityType', params.relatedEntityType);
    }
    if (params.relatedEntityId) {
      qs.set('relatedEntityId', params.relatedEntityId);
    }
    if (params.isArchived !== undefined) {
      qs.set('isArchived', String(params.isArchived));
    }
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<BackendTaskDto[]>(
      `/api/tasks${query ? `?${query}` : ''}`,
      { signal }
    );

    return {
      items: data,
      meta: meta ?? {
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        total: data.length,
        totalPages: 1,
      },
    };
  },

  getSegmentCounts: (
    params: {
      priority?: TaskItem['priority'];
      taskType?: TaskItem['taskType'];
      assignedEmployeeId?: string;
    } = {},
    signal?: AbortSignal
  ) => {
    const qs = new URLSearchParams();
    if (params.priority) qs.set('priority', params.priority);
    if (params.taskType) qs.set('taskType', params.taskType);
    if (params.assignedEmployeeId) {
      qs.set('assignedEmployeeId', params.assignedEmployeeId);
    }
    const query = qs.toString();
    return apiClient.get<Record<TaskSegmentKey, number>>(
      `/api/tasks/segment-counts${query ? `?${query}` : ''}`,
      { signal }
    );
  },

  getCalendar: (
    params: {
      from: string;
      to: string;
      status?: TaskItem['status'] | BackendTaskStatus;
      priority?: TaskItem['priority'];
      taskType?: TaskItem['taskType'];
      assignedEmployeeId?: string;
    },
    signal?: AbortSignal
  ) => {
    const qs = new URLSearchParams();
    qs.set('from', params.from);
    qs.set('to', params.to);
    if (params.status) qs.set('status', toBackendTaskStatus(params.status));
    if (params.priority) qs.set('priority', params.priority);
    if (params.taskType) qs.set('taskType', params.taskType);
    if (params.assignedEmployeeId) {
      qs.set('assignedEmployeeId', params.assignedEmployeeId);
    }
    return apiClient.get<TasksCalendarResponse>(
      `/api/tasks/calendar?${qs.toString()}`,
      { signal }
    );
  },

  getTask: (id: string) => apiClient.get<BackendTaskDto>(`/api/tasks/${id}`),

  createTask: (body: CreateTaskPayload) =>
    apiClient.post<BackendTaskDto>('/api/tasks', body),

  updateTask: (id: string, body: UpdateTaskPayload) =>
    apiClient.patch<BackendTaskDto>(`/api/tasks/${id}`, body),

  completeTask: (id: string) =>
    apiClient.post<BackendTaskDto>(`/api/tasks/${id}/complete`),

  cancelTask: (id: string) =>
    apiClient.post<BackendTaskDto>(`/api/tasks/${id}/cancel`),

  reopenTask: (id: string) =>
    apiClient.post<BackendTaskDto>(`/api/tasks/${id}/reopen`),

  archiveTask: (id: string) =>
    apiClient.post<BackendTaskDto>(`/api/tasks/${id}/archive`),

  restoreTask: (id: string) =>
    apiClient.post<BackendTaskDto>(`/api/tasks/${id}/restore`),
};
