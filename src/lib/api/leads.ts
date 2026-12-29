import { apiClient, PaginationMeta } from '@/lib/api/client';
import { HistoryRecord, Lead, LeadStatus } from '@/types/crm';

export interface BackendLeadDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  fullName: string;
  emailAddress: string;
  phoneNumber?: string;
  companyName?: string;
  serviceInterested?: string;
  leadSource?: string;
  leadStatus: LeadStatus;
  createdBy: string;
  assignedEmployeeId?: string | null;
  assignedBy?: { id: string; fullName: string } | null;
  assignedAt?: string | null;
  additionalNotes?: string;
  convertedAt?: string | null;
  convertedCompanyId?: string | null;
  convertedContactId?: string | null;
  convertedDealId?: string | null;
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface BackendLeadHistoryDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  leadId: string;
  actionType: string;
  previousValue?: unknown;
  newValue?: unknown;
  performedBy: string;
  createdAt: string;
}

export interface LeadWithVersion {
  lead: Lead;
  version: number;
}

export interface ListLeadsParams {
  page?: number;
  limit?: number;
  search?: string;
  leadStatus?: LeadStatus;
  leadSource?: string;
  assignedEmployeeId?: string;
  isArchived?: boolean;
  sort?: string;
}

export interface CreateLeadPayload {
  fullName: string;
  emailAddress: string;
  phoneNumber: string;
  companyName?: string;
  serviceInterested: string;
  leadSource: string;
  leadStatus?: LeadStatus;
  assignedEmployeeId?: string | null;
  additionalNotes?: string;
}

export interface UpdateLeadPayload {
  fullName?: string;
  emailAddress?: string;
  phoneNumber?: string;
  companyName?: string | null;
  serviceInterested?: string;
  leadSource?: string;
  leadStatus?: LeadStatus;
  assignedEmployeeId?: string | null;
  additionalNotes?: string | null;
  expectedVersion: number;
}

export interface ConvertLeadPayload {
  company:
    | { mode: 'existing'; companyId: string }
    | { mode: 'new'; companyName: string; industry?: string; website?: string };
  contact?: { fullName?: string; email?: string; phone?: string };
  createDeal: boolean;
  deal?: {
    dealName: string;
    pipelineId?: string;
    dealStageId?: string;
    serviceProduct?: string;
    dealValue: number;
    expectedClosingDate?: string | null;
  };
}

export interface ConvertLeadResponse {
  lead: BackendLeadDto;
  company: { _id?: string; id?: string; companyName: string };
  contact: { _id?: string; id?: string; fullName: string };
  deal: { _id?: string; id?: string; dealName: string } | null;
}

export function extractId(obj?: { _id?: string; id?: string } | null): string {
  return obj?.id ?? obj?._id ?? '';
}

export function mapLeadDto(dto: BackendLeadDto): LeadWithVersion {
  return {
    lead: {
      id: extractId(dto),
      workspaceId: String(dto.workspaceId),
      fullName: dto.fullName,
      emailAddress: dto.emailAddress,
      phoneNumber: dto.phoneNumber,
      companyName: dto.companyName,
      serviceInterested: dto.serviceInterested ?? '',
      leadSource: dto.leadSource ?? 'Manual',
      leadStatus: dto.leadStatus,
      assignedEmployeeId: dto.assignedEmployeeId
        ? String(dto.assignedEmployeeId)
        : undefined,
      assignedBy: dto.assignedBy ?? null,
      assignedAt: dto.assignedAt ?? null,
      additionalNotes: dto.additionalNotes,
      createdBy: String(dto.createdBy),
      convertedAt: dto.convertedAt ?? undefined,
      convertedCompanyId: dto.convertedCompanyId
        ? String(dto.convertedCompanyId)
        : undefined,
      convertedContactId: dto.convertedContactId
        ? String(dto.convertedContactId)
        : undefined,
      convertedDealId: dto.convertedDealId
        ? String(dto.convertedDealId)
        : undefined,
      isArchived: dto.isArchived,
      createdAt: dto.createdAt,
      updatedAt: dto.updatedAt,
    },
    version: dto.version ?? 0,
  };
}

export function mapLeadHistoryDto(dto: BackendLeadHistoryDto): HistoryRecord {
  const stringifyVal = (val: unknown): string | undefined => {
    if (val === null || val === undefined) return undefined;
    if (typeof val === 'string') return val;
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  };

  return {
    id: extractId(dto),
    entityType: 'Lead',
    entityId: String(dto.leadId),
    actionType: dto.actionType,
    previousValue: stringifyVal(dto.previousValue),
    newValue: stringifyVal(dto.newValue),
    performedBy: String(dto.performedBy),
    createdAt: dto.createdAt,
  };
}

export const leadsApi = {
  listLeads: async (
    params: ListLeadsParams = {}
  ): Promise<{ items: BackendLeadDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.search) qs.set('search', params.search);
    if (params.leadStatus) qs.set('leadStatus', params.leadStatus);
    if (params.leadSource) qs.set('leadSource', params.leadSource);
    if (params.assignedEmployeeId) {
      qs.set('assignedEmployeeId', params.assignedEmployeeId);
    }
    if (params.isArchived !== undefined) {
      qs.set('isArchived', String(params.isArchived));
    }
    if (params.sort) qs.set('sort', params.sort);

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<BackendLeadDto[]>(
      `/api/leads${query ? `?${query}` : ''}`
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

  getLead: (id: string) =>
    apiClient.get<{
      lead: BackendLeadDto;
      histories: BackendLeadHistoryDto[];
      counts: { tasks: number; interactions: number };
    }>(`/api/leads/${id}`),

  createLead: (body: CreateLeadPayload) =>
    apiClient.post<BackendLeadDto>('/api/leads', body),

  updateLead: (id: string, body: UpdateLeadPayload) =>
    apiClient.patch<BackendLeadDto>(`/api/leads/${id}`, body),

  archiveLead: (id: string) =>
    apiClient.post<BackendLeadDto>(`/api/leads/${id}/archive`),

  restoreLead: (id: string) =>
    apiClient.post<BackendLeadDto>(`/api/leads/${id}/restore`),

  convertLead: (id: string, body: ConvertLeadPayload) =>
    apiClient.post<ConvertLeadResponse>(`/api/leads/${id}/convert`, body),
};
