import { withAuth } from "@/server/auth/withAuth";
import { TaskPriority, TaskType } from "@/server/models";
import { getTaskSegmentCounts } from "@/server/services/task.service";
import { ok } from "@/server/utils/apiResponse";
import { ValidationError } from "@/server/utils/errors";
import {
  TASK_PRIORITY_VALUES,
  TASK_TYPE_VALUES,
} from "@/server/validators/task";

export const GET = withAuth(async (req, _context, auth) => {
  const sp = req.nextUrl.searchParams;
  const priorityParam = sp.get("priority")?.trim();
  const taskTypeParam = sp.get("taskType")?.trim();
  const assignedEmployeeId = sp.get("assignedEmployeeId")?.trim() || undefined;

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

  const counts = await getTaskSegmentCounts(auth, {
    priority,
    taskType,
    assignedEmployeeId,
  });

  return ok(counts);
});
