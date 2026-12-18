import { Task } from "@/server/models";
import { createNotification } from "@/server/services/notification.service";

export interface ReminderSweepResult {
  processed: number;
  created: number;
  skipped: number;
}

export async function runReminderSweep(): Promise<ReminderSweepResult> {
  const now = new Date();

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

  return {
    processed: dueTasks.length,
    created,
    skipped,
  };
}
