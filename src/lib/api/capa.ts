import { apiClient, PaginationMeta } from '@/lib/api/client';

export type SupportIssueRequestType = 'Issue' | 'ChangeRequest';

export type SupportIssueCategory =
  | 'Domain'
  | 'HostingServer'
  | 'SSL'
  | 'Email'
  | 'Bug'
  | 'Performance'
  | 'Other';

export type ChangeRequestType =
  | 'ContentUpdate'
  | 'DesignChange'
  | 'NewFeature'
  | 'Configuration'
  | 'Integration'
  | 'Other';

export type SupportIssueSeverity = 'Low' | 'Medium' | 'High' | 'Critical';
export type ChangeRequestPriority = 'Low' | 'Normal' | 'High' | 'Urgent';

export type SupportIssueStatus =
  | 'Open'
  | 'Triaged'
  | 'InProgress'
  | 'Resolved'
  | 'Closed'
  | 'Reopened'
  | 'Submitted'
  | 'UnderReview'
  | 'Approved'
  | 'Rejected'
  | 'Completed';

export type SupportIssueChannel =
  | 'Call'
  | 'Email'
  | 'Meeting'
  | 'WhatsApp'
  | 'Portal'
  | 'Other';

export type CapaRootCauseCategory =
  | 'Code'
  | 'Config'
  | 'HostingProvider'
  | 'ThirdParty'
  | 'Process'
  | 'Training'
  | 'Design'
  | 'Other';

export type CapaStatus =
  | 'Open'
  | 'RootCauseAnalysis'
  | 'ActionPlanned'
  | 'InProgress'
  | 'Verification'
  | 'Closed'
  | 'Cancelled';

export type CapaEffectivenessResult = 'Effective' | 'NotEffective';
export type CapaActionType = 'Corrective' | 'Preventive';
export type CapaActionStatus = 'Pending' | 'InProgress' | 'Done' | 'Cancelled';

export interface SupportIssueDto {
  id: string;
  workspaceId: string;
  issueNumber: string;
  title: string;
  description: string;
  companyId: string;
  companyName?: string;
  contactId: string | null;
  dealId: string | null;
  dealName?: string | null;
  serviceType: string;
  requestType: SupportIssueRequestType;
  category?: SupportIssueCategory | null;
  severity?: SupportIssueSeverity | null;
  affectedUrl?: string;
  occurredAt?: string | null;
  changeType?: ChangeRequestType | null;
  priority?: ChangeRequestPriority | null;
  neededByDate?: string | null;
  billable?: boolean;
  estimatedHours?: number | null;
  rejectionReason?: string;
  status: SupportIssueStatus;
  channel: SupportIssueChannel;
  assignedEmployeeId: string | null;
  capaId: string | null;
  capaNumber?: string | null;
  reportedAt: string;
  resolvedAt: string | null;
  resolutionNotes?: string;
  createdBy: string;
  isArchived: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CapaDto {
  id: string;
  workspaceId: string;
  capaNumber: string;
  title: string;
  serviceType: string;
  category: SupportIssueCategory;
  problemStatement: string;
  rootCause?: string;
  rootCauseCategory?: CapaRootCauseCategory | null;
  severity: SupportIssueSeverity;
  status: CapaStatus;
  ownerEmployeeId: string;
  ownerName?: string;
  targetDate: string | null;
  effectivenessCheck: {
    dueAt: string | null;
    result: CapaEffectivenessResult | null;
    notes?: string;
    verifiedBy: string | null;
    verifiedAt: string | null;
  };
  recurrenceCount: number;
  closedAt: string | null;
  createdBy: string;
  isArchived: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  issueCount?: number;
  affectedCompanies?: number;
  openActions?: number;
  overdueActions?: number;
}

export interface CapaActionDto {
  id: string;
  workspaceId: string;
  capaId: string;
  actionType: CapaActionType;
  description: string;
  assignedEmployeeId: string;
  assignedEmployeeName?: string;
  dueAt: string;
  status: CapaActionStatus;
  completedAt: string | null;
  notes?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CapaHistoryDto {
  id: string;
  eventType: string;
  issueId: string | null;
  previousValue: unknown;
  newValue: unknown;
  performedBy: string;
  actorName: string | null;
  createdAt: string;
}

export interface CapaDetailResponse {
  capa: CapaDto;
  issues: Array<{
    id: string;
    issueNumber: string;
    title: string;
    serviceType: string;
    severity: SupportIssueSeverity;
    status: SupportIssueStatus;
    category: SupportIssueCategory;
    companyId: string;
    companyName: string;
    reportedAt: string;
    resolvedAt: string | null;
  }>;
  affectedCompanies: Array<{
    id: string;
    companyName: string;
    industry?: string;
    issueCount: number;
  }>;
  actions: {
    Corrective: CapaActionDto[];
    Preventive: CapaActionDto[];
  };
  histories: CapaHistoryDto[];
}

export interface SimilarResponse {
  issues: SupportIssueDto[];
  capas: Array<{
    id: string;
    capaNumber: string;
    title: string;
    status: CapaStatus;
    severity: SupportIssueSeverity;
    serviceType: string;
    category: SupportIssueCategory;
    sameServiceType: boolean;
    recurrenceCount: number;
    closedAt: string | null;
  }>;
}

export interface DeliveredServiceDto {
  id: string;
  dealName: string;
  serviceProduct: string;
  closedAt: string | null;
}

export interface CompanyIssuesResponse {
  issues: SupportIssueDto[];
  deliveredServices: DeliveredServiceDto[];
}

export interface CapaAnalyticsResponse {
  meta: {
    dateFrom: string;
    dateTo: string;
    fromUtc: string;
    toExclusiveUtc: string;
    timeZone: string;
  };
  openIssues: number;
  openCapas: number;
  overdueActions: number;
  avgResolutionHours: number;
  recurrenceRatePct: number;
  changeRequestSummary?: {
    openCount: number;
    avgCompletionHours: number;
    billableCount: number;
  };
  topRecurringProblems: Array<{
    capaId: string;
    capaNumber: string;
    title: string;
    status: string;
    serviceType: string;
    category: string;
    issueCount: number;
    affectedCompanies: number;
    recurrenceCount: number;
  }>;
  issuesByServiceType: Array<{
    serviceType: string;
    count: number;
  }>;
  issuesByCategory: Array<{
    category: string;
    count: number;
  }>;
  clientsAffectedByCategory: Array<{
    category: string;
    clientCount: number;
  }>;
  issuesByCompany: Array<{
    companyId: string;
    companyName: string;
    count: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    count: number;
  }>;
}

export type CreateRequestPayload =
  | {
      requestType: 'Issue';
      title: string;
      description: string;
      companyId: string;
      contactId?: string | null;
      dealId?: string | null;
      serviceType?: string;
      category: SupportIssueCategory;
      severity: SupportIssueSeverity;
      affectedUrl?: string | null;
      occurredAt?: string | null;
      channel: SupportIssueChannel;
      assignedEmployeeId?: string | null;
    }
  | {
      requestType: 'ChangeRequest';
      title: string;
      description: string;
      companyId: string;
      contactId?: string | null;
      dealId?: string | null;
      serviceType?: string;
      changeType: ChangeRequestType;
      priority: ChangeRequestPriority;
      neededByDate?: string | null;
      billable?: boolean;
      estimatedHours?: number | null;
      channel: SupportIssueChannel;
      assignedEmployeeId?: string | null;
    };

function buildQuery(
  params: Record<string, string | number | boolean | undefined>
): string {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      qs.set(key, String(val));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const capaApi = {
  // Issues & Change Requests
  listIssues: (
    params: {
      page?: number;
      limit?: number;
      serviceType?: string;
      companyId?: string;
      dealId?: string;
      requestType?: string;
      status?: string;
      severity?: string;
      priority?: string;
      category?: string;
      changeType?: string;
      assignedEmployeeId?: string;
      hasCapa?: boolean;
      isArchived?: boolean;
      search?: string;
    } = {}
  ) =>
    apiClient.getWithMeta<SupportIssueDto[]>(
      `/api/capa/issues${buildQuery(params)}`
    ),

  getIssue: (id: string) =>
    apiClient.get<SupportIssueDto>(`/api/capa/issues/${id}`),

  createIssue: (payload: CreateRequestPayload) =>
    apiClient.post<SupportIssueDto>('/api/capa/issues', payload),

  updateIssue: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      contactId?: string | null;
      dealId?: string | null;
      serviceType?: string;
      category?: SupportIssueCategory;
      severity?: SupportIssueSeverity;
      affectedUrl?: string | null;
      occurredAt?: string | null;
      changeType?: ChangeRequestType;
      priority?: ChangeRequestPriority;
      neededByDate?: string | null;
      billable?: boolean;
      estimatedHours?: number | null;
      rejectionReason?: string | null;
      status?: SupportIssueStatus;
      channel?: SupportIssueChannel;
      assignedEmployeeId?: string | null;
      resolutionNotes?: string | null;
      expectedVersion: number;
    }
  ) => apiClient.patch<SupportIssueDto>(`/api/capa/issues/${id}`, payload),

  archiveIssue: (id: string) =>
    apiClient.post<SupportIssueDto>(`/api/capa/issues/${id}/archive`),

  restoreIssue: (id: string) =>
    apiClient.post<SupportIssueDto>(`/api/capa/issues/${id}/restore`),

  findSimilar: (
    params: {
      serviceType?: string;
      category: string;
      title?: string;
      description?: string;
    },
    signal?: AbortSignal
  ) =>
    apiClient.get<SimilarResponse>(
      `/api/capa/issues/similar${buildQuery(params)}`,
      { signal }
    ),

  linkCapa: (issueId: string, capaId: string) =>
    apiClient.post<{
      issue: SupportIssueDto;
      recurred: boolean;
      sameServiceType: boolean;
    }>(`/api/capa/issues/${issueId}/link-capa`, { capaId }),

  unlinkCapa: (issueId: string) =>
    apiClient.post<SupportIssueDto>(`/api/capa/issues/${issueId}/unlink-capa`),

  listIssuesByCompany: (
    companyId: string,
    params: { page?: number; limit?: number } = {}
  ): Promise<{ data: CompanyIssuesResponse; meta?: PaginationMeta }> =>
    apiClient.getWithMeta<CompanyIssuesResponse>(
      `/api/capa/issues/by-company/${companyId}${buildQuery(params)}`
    ),

  // CAPAs
  listCapas: (
    params: {
      page?: number;
      limit?: number;
      status?: string;
      severity?: string;
      serviceType?: string;
      category?: string;
      ownerEmployeeId?: string;
      overdue?: boolean;
      isArchived?: boolean;
    } = {}
  ) =>
    apiClient.getWithMeta<CapaDto[]>(`/api/capa/capas${buildQuery(params)}`),

  getCapaDetail: (id: string) =>
    apiClient.get<CapaDetailResponse>(`/api/capa/capas/${id}`),

  createCapa: (payload: {
    title: string;
    serviceType: string;
    category: SupportIssueCategory;
    problemStatement: string;
    severity: SupportIssueSeverity;
    ownerEmployeeId?: string;
    targetDate?: string | null;
    issueIds?: string[];
  }) => apiClient.post<CapaDto>('/api/capa/capas', payload),

  updateCapa: (
    id: string,
    payload: {
      title?: string;
      serviceType?: string;
      category?: SupportIssueCategory;
      problemStatement?: string;
      rootCause?: string | null;
      rootCauseCategory?: CapaRootCauseCategory | null;
      severity?: SupportIssueSeverity;
      status?: CapaStatus;
      ownerEmployeeId?: string;
      targetDate?: string | null;
      verificationDays?: number;
      effectivenessCheck?: {
        dueAt?: string | null;
        result?: CapaEffectivenessResult | null;
        notes?: string | null;
      };
      reason?: string;
      expectedVersion: number;
    }
  ) => apiClient.patch<CapaDto>(`/api/capa/capas/${id}`, payload),

  addAction: (
    capaId: string,
    payload: {
      actionType: CapaActionType;
      description: string;
      assignedEmployeeId: string;
      dueAt: string;
      notes?: string;
    }
  ) => apiClient.post<CapaActionDto>(`/api/capa/capas/${capaId}/actions`, payload),

  updateAction: (
    capaId: string,
    actionId: string,
    payload: {
      actionType?: CapaActionType;
      description?: string;
      assignedEmployeeId?: string;
      dueAt?: string;
      status?: CapaActionStatus;
      notes?: string | null;
      expectedVersion?: number;
    }
  ) =>
    apiClient.patch<CapaActionDto>(
      `/api/capa/capas/${capaId}/actions/${actionId}`,
      payload
    ),

  cancelAction: (capaId: string, actionId: string) =>
    apiClient.delete<CapaActionDto>(
      `/api/capa/capas/${capaId}/actions/${actionId}`
    ),

  // Analytics
  getAnalytics: (
    params: {
      dateFrom?: string;
      dateTo?: string;
      serviceType?: string;
      category?: string;
    } = {},
    signal?: AbortSignal
  ) =>
    apiClient.get<CapaAnalyticsResponse>(
      `/api/capa/analytics${buildQuery(params)}`,
      { signal }
    ),
};
