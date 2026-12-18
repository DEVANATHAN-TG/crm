import { z } from "zod";

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");

const validDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date format");

export const TASK_TYPE_VALUES = ["Task", "FollowUp"] as const;
export const TASK_RELATED_ENTITY_TYPES = ["Lead", "Company", "Contact", "Deal"] as const;
export const TASK_PRIORITY_VALUES = ["Low", "Normal", "High", "Urgent"] as const;
export const TASK_STATUS_VALUES = [
  "Pending",
  "InProgress",
  "Completed",
  "Cancelled",
] as const;

export const createTaskSchema = z
  .object({
    taskTitle: z.string().trim().min(1, "Task title is required").max(200),
    taskType: z.enum(TASK_TYPE_VALUES).optional(),
    description: z.string().trim().max(2000).optional(),
    relatedEntityType: z.enum(TASK_RELATED_ENTITY_TYPES).optional().nullable(),
    relatedEntityId: objectIdString.optional().nullable(),
    assignedEmployeeId: objectIdString.optional().nullable(),
    dueAt: validDateString,
    remindAt: validDateString.optional().nullable(),
    priority: z.enum(TASK_PRIORITY_VALUES).optional(),
    status: z.enum(TASK_STATUS_VALUES).optional(),
  })
  .refine(
    (data) => (data.relatedEntityType == null) === (data.relatedEntityId == null),
    {
      message: "relatedEntityType and relatedEntityId must be provided together",
      path: ["relatedEntityType"],
    }
  )
  .refine(
    (data) => {
      if (!data.remindAt) return true;
      return Date.parse(data.remindAt) <= Date.parse(data.dueAt);
    },
    {
      message: "remindAt must be less than or equal to dueAt",
      path: ["remindAt"],
    }
  );

export const updateTaskSchema = z
  .object({
    taskTitle: z.string().trim().min(1).max(200).optional(),
    taskType: z.enum(TASK_TYPE_VALUES).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    relatedEntityType: z.enum(TASK_RELATED_ENTITY_TYPES).optional().nullable(),
    relatedEntityId: objectIdString.optional().nullable(),
    assignedEmployeeId: objectIdString.optional().nullable(),
    dueAt: validDateString.optional(),
    remindAt: validDateString.optional().nullable(),
    priority: z.enum(TASK_PRIORITY_VALUES).optional(),
    status: z.enum(TASK_STATUS_VALUES).optional(),
    expectedVersion: z.number().int().min(0),
  })
  .refine(
    (data) => {
      const hasType = data.relatedEntityType !== undefined;
      const hasId = data.relatedEntityId !== undefined;
      if (!hasType && !hasId) return true;
      return (data.relatedEntityType == null) === (data.relatedEntityId == null);
    },
    {
      message: "relatedEntityType and relatedEntityId must be provided together",
      path: ["relatedEntityType"],
    }
  );

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
