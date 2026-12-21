import { apiClient, PaginationMeta } from '@/lib/api/client';
import { Company } from '@/types/crm';

export interface BackendCompanyDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  companyName: string;
  industry?: string;
  website?: string;
  createdBy: string;
  assignedEmployeeId?: string | null;
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  contactCount?: number;
  activeDealCount?: number;
}

export interface CompanyWithMeta {
  company: Company;
  version: number;
  contactCount: number;
  activeDealCount: number;
}

export interface ListCompaniesParams {
  page?: number;
  limit?: number;
  search?: string;
  assignedEmployeeId?: string;
  isArchived?: boolean;
}

export interface CreateCompanyPayload {
  companyName: string;
  industry?: string;
  website?: string;
  assignedEmployeeId?: string | null;
}

export interface UpdateCompanyPayload {
  companyName?: string;
  industry?: string | null;
  website?: string | null;
  assignedEmployeeId?: string | null;
  expectedVersion: number;
}

export type Company360Tab = 'contacts' | 'deals' | 'tasks' | 'activity';

export function mapCompanyDto(dto: BackendCompanyDto): CompanyWithMeta {
  return {
    company: {
      id: dto.id ?? dto._id ?? '',
      workspaceId: String(dto.workspaceId),
      companyName: dto.companyName,
      industry: dto.industry,
      website: dto.website,
      createdBy: String(dto.createdBy),
      assignedEmployeeId: dto.assignedEmployeeId
        ? String(dto.assignedEmployeeId)
        : undefined,
      isArchived: dto.isArchived,
      createdAt: dto.createdAt,
      updatedAt: dto.updatedAt,
    },
    version: dto.version ?? 0,
    contactCount: dto.contactCount ?? 0,
    activeDealCount: dto.activeDealCount ?? 0,
  };
}

export const companiesApi = {
  listCompanies: async (
    params: ListCompaniesParams = {}
  ): Promise<{ items: BackendCompanyDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.search) qs.set('search', params.search);
    if (params.assignedEmployeeId) {
      qs.set('assignedEmployeeId', params.assignedEmployeeId);
    }
    if (params.isArchived !== undefined) {
      qs.set('isArchived', String(params.isArchived));
    }

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<BackendCompanyDto[]>(
      `/api/companies${query ? `?${query}` : ''}`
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

  getCompany: (id: string) =>
    apiClient.get<{
      company: BackendCompanyDto;
      owner: { id: string; fullName: string; email: string } | null;
    }>(`/api/companies/${id}`),

  createCompany: (body: CreateCompanyPayload) =>
    apiClient.post<BackendCompanyDto>('/api/companies', body),

  updateCompany: (id: string, body: UpdateCompanyPayload) =>
    apiClient.patch<BackendCompanyDto>(`/api/companies/${id}`, body),

  archiveCompany: (id: string) =>
    apiClient.post<BackendCompanyDto>(`/api/companies/${id}/archive`),

  restoreCompany: (id: string) =>
    apiClient.post<BackendCompanyDto>(`/api/companies/${id}/restore`),

  getCompany360: <T = unknown>(id: string, tab: Company360Tab) =>
    apiClient.get<{ tab: Company360Tab; items: T[] }>(
      `/api/companies/${id}/360?tab=${tab}`
    ),
};
