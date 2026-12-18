import { ClientSession, Types } from "mongoose";
import { CompanyHistory, DealHistory, LeadHistory } from "@/server/models";

export interface AppendLeadHistoryInput {
  workspaceId: string | Types.ObjectId;
  leadId: string | Types.ObjectId;
  actionType: string;
  previousValue?: unknown;
  newValue?: unknown;
  performedBy: string | Types.ObjectId;
}

export interface AppendCompanyHistoryInput {
  workspaceId: string | Types.ObjectId;
  companyId: string | Types.ObjectId;
  actionType: string;
  previousValue?: unknown;
  newValue?: unknown;
  performedBy: string | Types.ObjectId;
}

export interface AppendDealHistoryInput {
  workspaceId: string | Types.ObjectId;
  dealId: string | Types.ObjectId;
  eventType: string;
  fromStageId?: string | Types.ObjectId | null;
  toStageId?: string | Types.ObjectId | null;
  previousValue?: unknown;
  newValue?: unknown;
  changedBy: string | Types.ObjectId;
}

export async function appendLeadHistory(
  input: AppendLeadHistoryInput,
  session?: ClientSession
): Promise<void> {
  await LeadHistory.create(
    [
      {
        workspaceId: input.workspaceId,
        leadId: input.leadId,
        actionType: input.actionType,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
        performedBy: input.performedBy,
      },
    ],
    session ? { session, ordered: true } : undefined
  );
}

export async function appendCompanyHistory(
  input: AppendCompanyHistoryInput,
  session?: ClientSession
): Promise<void> {
  await CompanyHistory.create(
    [
      {
        workspaceId: input.workspaceId,
        companyId: input.companyId,
        actionType: input.actionType,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
        performedBy: input.performedBy,
      },
    ],
    session ? { session, ordered: true } : undefined
  );
}

export async function appendDealHistory(
  input: AppendDealHistoryInput,
  session?: ClientSession
): Promise<void> {
  await DealHistory.create(
    [
      {
        workspaceId: input.workspaceId,
        dealId: input.dealId,
        eventType: input.eventType,
        fromStageId: input.fromStageId ?? null,
        toStageId: input.toStageId ?? null,
        previousValue: input.previousValue ?? null,
        newValue: input.newValue ?? null,
        changedBy: input.changedBy,
      },
    ],
    session ? { session, ordered: true } : undefined
  );
}
