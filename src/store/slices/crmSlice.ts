import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  Company,
  Contact,
  CustomerInteraction,
  Deal,
  HistoryRecord,
  Lead,
  Pipeline,
  PipelineStage,
  SecurityAuditLog,
  TaskItem,
} from '@/types/crm';
import { MOCK_PIPELINES } from '@/lib/mock-data/core';
import {
  MOCK_COMPANIES,
  MOCK_CONTACTS,
  MOCK_DEALS,
  MOCK_LEADS,
  MOCK_TASKS,
} from '@/lib/mock-data/sales';
import {
  MOCK_AUDIT_LOGS,
  MOCK_HISTORIES,
  MOCK_INTERACTIONS,
} from '@/lib/mock-data/activity';

export interface CrmState {
  leads: Lead[];
  companies: Company[];
  contacts: Contact[];
  pipelines: Pipeline[];
  deals: Deal[];
  tasks: TaskItem[];
  histories: HistoryRecord[];
  interactions: CustomerInteraction[];
  auditLogs: SecurityAuditLog[];
}

const initialState: CrmState = {
  leads: MOCK_LEADS,
  companies: MOCK_COMPANIES,
  contacts: MOCK_CONTACTS,
  pipelines: MOCK_PIPELINES,
  deals: MOCK_DEALS,
  tasks: MOCK_TASKS,
  histories: MOCK_HISTORIES,
  interactions: MOCK_INTERACTIONS,
  auditLogs: MOCK_AUDIT_LOGS,
};

let auditSeq = MOCK_AUDIT_LOGS.length;

function nextAuditId(): string {
  auditSeq += 1;
  return `audit_${String(auditSeq).padStart(3, '0')}`;
}

const crmSlice = createSlice({
  name: 'crm',
  initialState,
  reducers: {
    // Leads
    addLead(state, action: PayloadAction<Lead>) {
      state.leads.unshift(action.payload);
    },
    updateLead(state, action: PayloadAction<Lead>) {
      const idx = state.leads.findIndex((l) => l.id === action.payload.id);
      if (idx !== -1) state.leads[idx] = action.payload;
    },
    toggleArchiveLead(state, action: PayloadAction<string>) {
      const lead = state.leads.find((l) => l.id === action.payload);
      if (lead) {
        lead.isArchived = !lead.isArchived;
        lead.updatedAt = new Date().toISOString();
      }
    },
    convertLeadAtomic(
      state,
      action: PayloadAction<{
        leadId: string;
        convertedAt: string;
        newCompany?: Company;
        existingCompanyId?: string;
        newContact: Contact;
        newDeal?: Deal;
      }>
    ) {
      const {
        leadId,
        convertedAt,
        newCompany,
        existingCompanyId,
        newContact,
        newDeal,
      } = action.payload;
      if (newCompany) state.companies.unshift(newCompany);
      state.contacts.unshift(newContact);
      if (newDeal) state.deals.unshift(newDeal);

      const lead = state.leads.find((l) => l.id === leadId);
      if (lead) {
        lead.leadStatus = 'Won';
        lead.convertedAt = convertedAt;
        lead.convertedCompanyId = newCompany?.id ?? existingCompanyId;
        lead.convertedContactId = newContact.id;
        lead.convertedDealId = newDeal?.id;
        lead.updatedAt = convertedAt;
      }
    },

    // Companies
    addCompany(state, action: PayloadAction<Company>) {
      state.companies.unshift(action.payload);
    },
    updateCompany(state, action: PayloadAction<Company>) {
      const idx = state.companies.findIndex((c) => c.id === action.payload.id);
      if (idx !== -1) state.companies[idx] = action.payload;
    },
    toggleArchiveCompany(state, action: PayloadAction<string>) {
      const company = state.companies.find((c) => c.id === action.payload);
      if (company) {
        company.isArchived = !company.isArchived;
        company.updatedAt = new Date().toISOString();
      }
    },

    // Contacts
    addContact(state, action: PayloadAction<Contact>) {
      if (action.payload.isPrimary) {
        for (const c of state.contacts) {
          if (c.companyId === action.payload.companyId) c.isPrimary = false;
        }
      }
      state.contacts.unshift(action.payload);
    },
    updateContact(state, action: PayloadAction<Contact>) {
      if (action.payload.isPrimary) {
        for (const c of state.contacts) {
          if (
            c.companyId === action.payload.companyId &&
            c.id !== action.payload.id
          ) {
            c.isPrimary = false;
          }
        }
      }
      const idx = state.contacts.findIndex((c) => c.id === action.payload.id);
      if (idx !== -1) state.contacts[idx] = action.payload;
    },
    toggleArchiveContact(state, action: PayloadAction<string>) {
      const contact = state.contacts.find((c) => c.id === action.payload);
      if (contact) {
        contact.isArchived = !contact.isArchived;
        contact.updatedAt = new Date().toISOString();
      }
    },
    setPrimaryContact(
      state,
      action: PayloadAction<{ companyId: string; contactId: string }>
    ) {
      const { companyId, contactId } = action.payload;
      for (const c of state.contacts) {
        if (c.companyId === companyId) {
          c.isPrimary = c.id === contactId;
        }
      }
    },

    // Pipelines & Stages
    addPipeline(state, action: PayloadAction<Pipeline>) {
      if (action.payload.isDefault) {
        for (const p of state.pipelines) p.isDefault = false;
      }
      state.pipelines.push(action.payload);
    },
    updatePipeline(state, action: PayloadAction<Pipeline>) {
      if (action.payload.isDefault) {
        for (const p of state.pipelines) {
          if (p.id !== action.payload.id) p.isDefault = false;
        }
      }
      const idx = state.pipelines.findIndex((p) => p.id === action.payload.id);
      if (idx !== -1) state.pipelines[idx] = action.payload;
    },
    toggleArchivePipeline(state, action: PayloadAction<string>) {
      const pipeline = state.pipelines.find((p) => p.id === action.payload);
      if (pipeline) pipeline.isArchived = !pipeline.isArchived;
    },
    addPipelineStage(
      state,
      action: PayloadAction<{ pipelineId: string; stage: PipelineStage }>
    ) {
      const pipeline = state.pipelines.find(
        (p) => p.id === action.payload.pipelineId
      );
      if (pipeline) pipeline.stages.push(action.payload.stage);
    },
    updatePipelineStage(
      state,
      action: PayloadAction<{ pipelineId: string; stage: PipelineStage }>
    ) {
      const pipeline = state.pipelines.find(
        (p) => p.id === action.payload.pipelineId
      );
      if (!pipeline) return;
      const idx = pipeline.stages.findIndex(
        (s) => s.id === action.payload.stage.id
      );
      if (idx !== -1) pipeline.stages[idx] = action.payload.stage;
    },
    reorderPipelineStages(
      state,
      action: PayloadAction<{ pipelineId: string; stages: PipelineStage[] }>
    ) {
      const pipeline = state.pipelines.find(
        (p) => p.id === action.payload.pipelineId
      );
      if (pipeline) pipeline.stages = action.payload.stages;
    },
    toggleArchivePipelineStage(
      state,
      action: PayloadAction<{ pipelineId: string; stageId: string }>
    ) {
      const pipeline = state.pipelines.find(
        (p) => p.id === action.payload.pipelineId
      );
      const stage = pipeline?.stages.find(
        (s) => s.id === action.payload.stageId
      );
      if (stage) stage.isArchived = !stage.isArchived;
    },

    // Deals
    addDeal(state, action: PayloadAction<Deal>) {
      state.deals.unshift(action.payload);
    },
    updateDeal(state, action: PayloadAction<Deal>) {
      const idx = state.deals.findIndex((d) => d.id === action.payload.id);
      if (idx !== -1) state.deals[idx] = action.payload;
    },
    moveDealStage(
      state,
      action: PayloadAction<{
        dealId: string;
        dealStageId: string;
        closureStatus?: Deal['closureStatus'];
        lostReason?: string;
        closedAt?: string;
        updatedAt?: string;
      }>
    ) {
      const deal = state.deals.find((d) => d.id === action.payload.dealId);
      if (!deal) return;
      deal.dealStageId = action.payload.dealStageId;
      if (action.payload.closureStatus !== undefined) {
        deal.closureStatus = action.payload.closureStatus;
      }
      deal.lostReason = action.payload.lostReason;
      deal.closedAt = action.payload.closedAt;
      deal.updatedAt = action.payload.updatedAt ?? new Date().toISOString();
    },
    toggleArchiveDeal(state, action: PayloadAction<string>) {
      const deal = state.deals.find((d) => d.id === action.payload);
      if (deal) {
        deal.isArchived = !deal.isArchived;
        deal.updatedAt = new Date().toISOString();
      }
    },

    // Tasks
    addTask(state, action: PayloadAction<TaskItem>) {
      state.tasks.unshift(action.payload);
    },
    updateTask(state, action: PayloadAction<TaskItem>) {
      const idx = state.tasks.findIndex((t) => t.id === action.payload.id);
      if (idx !== -1) state.tasks[idx] = action.payload;
    },
    toggleTaskComplete(
      state,
      action: PayloadAction<{ taskId: string; nowIso?: string }>
    ) {
      const task = state.tasks.find((t) => t.id === action.payload.taskId);
      if (!task) return;
      if (task.status === 'Completed') {
        task.status = 'Pending';
        task.completedAt = undefined;
      } else {
        task.status = 'Completed';
        task.completedAt = action.payload.nowIso ?? new Date().toISOString();
      }
    },
    toggleArchiveTask(state, action: PayloadAction<string>) {
      const task = state.tasks.find((t) => t.id === action.payload);
      if (task) task.isArchived = !task.isArchived;
    },

    // Histories, Interactions & Audit Logs (Append-Only)
    appendHistory(state, action: PayloadAction<HistoryRecord>) {
      state.histories.unshift(action.payload);
    },
    logInteraction(state, action: PayloadAction<CustomerInteraction>) {
      state.interactions.unshift(action.payload);
    },
    appendAuditLog(
      state,
      action: PayloadAction<
        Omit<SecurityAuditLog, 'id' | 'createdAt'> & {
          id?: string;
          createdAt?: string;
        }
      >
    ) {
      state.auditLogs.unshift({
        id: action.payload.id ?? nextAuditId(),
        createdAt: action.payload.createdAt ?? new Date().toISOString(),
        actorId: action.payload.actorId,
        action: action.payload.action,
        targetCollection: action.payload.targetCollection,
        targetId: action.payload.targetId,
        previousValue: action.payload.previousValue,
        newValue: action.payload.newValue,
      });
    },
  },
});

export const {
  addLead,
  updateLead,
  toggleArchiveLead,
  convertLeadAtomic,
  addCompany,
  updateCompany,
  toggleArchiveCompany,
  addContact,
  updateContact,
  toggleArchiveContact,
  setPrimaryContact,
  addPipeline,
  updatePipeline,
  toggleArchivePipeline,
  addPipelineStage,
  updatePipelineStage,
  reorderPipelineStages,
  toggleArchivePipelineStage,
  addDeal,
  updateDeal,
  moveDealStage,
  toggleArchiveDeal,
  addTask,
  updateTask,
  toggleTaskComplete,
  toggleArchiveTask,
  appendHistory,
  logInteraction,
  appendAuditLog,
} = crmSlice.actions;

export default crmSlice.reducer;
