import { withAuth } from "@/server/auth/withAuth";
import {
  TaskPriority,
  TaskRelatedEntityType,
  TaskStatus,
  TaskType,
} from "@/server/models";
import {
  createTask,
  listTasks,
  TaskSegment,
} from "@/server/services/task.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import { parsePagination } from "@/server/utils/pagination";
import {
  createTaskSchema,
  TASK_PRIORITY_VALUES,
  TASK_RELATED_ENTITY_TYPES,
  TASK_STATUS_VALUES,
  TASK_TYPE_VALUES,
} from "@/server/validators/task";

const VALID_SEGMENTS: readonly TaskSegment[] = [
  "all",
  "today",
  "upcoming",
  "overdue",
  "completed",
  "my",
  "assignedToMe",
];

export const GET = withAuth(async (req, _context, auth) => {
  const searchParams = req.nextUrl.searchParams;
  const pagination = parsePagination(searchParams);

  const segmentParam = searchParams.get("segment")?.trim();
  const statusParam = searchParams.get("status")?.trim();
  const priorityParam = searchParams.get("priority")?.trim();
  const taskTypeParam = searchParams.get("taskType")?.trim();
  const assignedEmployeeId = searchParams.get("assignedEmployeeId")?.trim() || undefined;
  const relatedEntityTypeParam = searchParams.get("relatedEntityType")?.trim();
  const relatedEntityId = searchParams.get("relatedEntityId")?.trim() || undefined;
  const isArchivedParam = searchParams.get("isArchived");
  const dateFrom = searchParams.get("dateFrom")?.trim() || undefined;
  const dateTo = searchParams.get("dateTo")?.trim() || undefined;

  let segment: TaskSegment | undefined;
  if (segmentParam) {
    if (!VALID_SEGMENTS.includes(segmentParam as TaskSegment)) {
      throw new ValidationError("Invalid segment filter");
    }
    segment = segmentParam as TaskSegment;
  }

  let status: TaskStatus | undefined;
  if (statusParam) {
    if (!TASK_STATUS_VALUES.includes(statusParam as TaskStatus)) {
      throw new ValidationError("Invalid status filter");
    }
    status = statusParam as TaskStatus;
  }

  let priority: TaskPriority | undefined;
  if (priorityParam) {
    if (!TASK_PRIORITY_VALUES.includes(priorityParam as TaskPriority)) {
      throw new ValidationError("Invalid priority filter");
    }
    priority = priorityParam as TaskPriority;
  }

  let taskType: TaskType | undefined;
  if (taskTypeParam) {
    if (!TASK_TYPE_VALUES.includes(taskTypeParam as TaskType)) {
      throw new ValidationError("Invalid taskType filter");
    }
    taskType = taskTypeParam as TaskType;
  }

  let relatedEntityType: TaskRelatedEntityType | undefined;
  if (relatedEntityTypeParam) {
    if (!TASK_RELATED_ENTITY_TYPES.includes(relatedEntityTypeParam as TaskRelatedEntityType)) {
      throw new ValidationError("Invalid relatedEntityType filter");
    }
    relatedEntityType = relatedEntityTypeParam as TaskRelatedEntityType;
  }

  let isArchived: boolean | undefined;
  if (isArchivedParam === "true") isArchived = true;
  else if (isArchivedParam === "false") isArchived = false;

  const { items, total } = await listTasks(auth, pagination, {
    segment,
    status,
    priority,
    taskType,
    assignedEmployeeId,
    relatedEntityType,
    relatedEntityId,
    isArchived,
    dateFrom,
    dateTo,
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
  const input = createTaskSchema.parse(body);

  const task = await createTask(auth, input);
  return ok(task, 201);
});
