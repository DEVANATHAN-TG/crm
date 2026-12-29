import { withAuth } from "@/server/auth/withAuth";
import { TaskPriority, TaskStatus, TaskType } from "@/server/models";
import { getTasksCalendar } from "@/server/services/task.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import {
  TASK_PRIORITY_VALUES,
  TASK_STATUS_VALUES,
  TASK_TYPE_VALUES,
} from "@/server/validators/task";

export const GET = withAuth(async (req, _context, auth) => {
  const sp = req.nextUrl.searchParams;
  const from = sp.get("from")?.trim() || "";
  const to = sp.get("to")?.trim() || "";
  const statusParam = sp.get("status")?.trim();
  const priorityParam = sp.get("priority")?.trim();
  const taskTypeParam = sp.get("taskType")?.trim();
  const assignedEmployeeId = sp.get("assignedEmployeeId")?.trim() || undefined;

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

  const data = await getTasksCalendar(auth, {
    from,
    to,
    status,
    priority,
    taskType,
    assignedEmployeeId,
  });

  return ok(data);
});
