import { CapaAction, Task } from "@/server/models";
import { createNotification } from "@/server/services/notification.service";

export interface ReminderSweepResult {
  processed: number;
  created: number;
  skipped: number;
  capaActionsProcessed: number;
  capaActionsCreated: number;
  capaActionsSkipped: number;
}

export async function runReminderSweep(): Promise<ReminderSweepResult> {
  const now = new Date();
  const soonThreshold = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const dueTasks = await Task.find({
    remindAt: { $lte: now },
    status: { $in: ["Pending", "InProgress"] },
    isArchived: false,
    lastReminderSentAt: null,
  });

  let created = 0;
  let skipped = 0;

  for (const task of dueTasks) {
    if (!task.remindAt) {
      skipped += 1;
      continue;
    }

    const deduplicationKey = `task:${task._id.toString()}:${task.remindAt.toISOString()}`;

    const notification = await createNotification({
      workspaceId: task.workspaceId,
      recipientEmployeeId: task.assignedEmployeeId,
      notificationType: "TaskReminder",
      severity: "Standard",
      title: "Task Reminder",
      message: `Reminder: "${task.taskTitle}" is due.`,
      linkUrl: "/tasks",
      deduplicationKey,
    });

    if (notification) {
      created += 1;
    } else {
      skipped += 1;
    }

    task.lastReminderSentAt = now;
    await task.save();
  }

  const dueCapaActions = await CapaAction.find({
    status: { $in: ["Pending", "InProgress"] },
    dueAt: { $lte: soonThreshold },
  }).lean();

  let capaActionsCreated = 0;
  let capaActionsSkipped = 0;

  for (const action of dueCapaActions) {
    const isOverdue = action.dueAt.getTime() < now.getTime();
    const bucket = isOverdue ? "overdue" : "soon";
    const deduplicationKey = `capaaction:${action._id.toString()}:${action.dueAt.toISOString()}:${bucket}`;

    const notification = await createNotification({
      workspaceId: action.workspaceId,
      recipientEmployeeId: action.assignedEmployeeId,
      notificationType: "CapaUpdate",
      severity: isOverdue ? "Critical" : "Standard",
      title: isOverdue ? "CAPA Action Overdue" : "CAPA Action Due Soon",
      message: isOverdue
        ? `Your ${action.actionType} action "${action.description}" is overdue.`
        : `Your ${action.actionType} action "${action.description}" is due within 24 hours.`,
      linkUrl: `/capa/${action.capaId.toString()}`,
      deduplicationKey,
    });

    if (notification) {
      capaActionsCreated += 1;
    } else {
      capaActionsSkipped += 1;
    }
  }

  return {
    processed: dueTasks.length,
    created,
    skipped,
    capaActionsProcessed: dueCapaActions.length,
    capaActionsCreated,
    capaActionsSkipped,
  };
}
