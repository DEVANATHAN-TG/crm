import { apiClient, PaginationMeta } from '@/lib/api/client';
import { Contact } from '@/types/crm';

export interface BackendContactDto {
  _id?: string;
  id?: string;
  workspaceId: string;
  fullName: string;
  email?: string;
  phone?: string;
  companyId?: string | null;
  companyName?: string | null;
  companyIsArchived?: boolean;
  assignedEmployeeId?: string | null;
  sourceLeadId?: string | null;
  isPrimary: boolean;
  createdBy: string;
  isArchived: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContactWithVersion {
  contact: Contact;
  version: number;
}

export interface ListContactsParams {
  page?: number;
  limit?: number;
  companyId?: string;
  search?: string;
  isArchived?: boolean;
}

export interface CreateContactPayload {
  fullName: string;
  email: string;
  phone: string;
  companyId: string;
  assignedEmployeeId?: string | null;
}

export interface UpdateContactPayload {
  fullName?: string;
  email?: string;
  phone?: string;
  companyId?: string;
  assignedEmployeeId?: string | null;
  expectedVersion: number;
}

export function mapContactDto(dto: BackendContactDto): ContactWithVersion {
  return {
    contact: {
      id: dto.id ?? dto._id ?? '',
      workspaceId: String(dto.workspaceId),
      fullName: dto.fullName,
      email: dto.email ?? '',
      phone: dto.phone ?? '',
      companyId: dto.companyId ? String(dto.companyId) : '',
      companyName: dto.companyName ?? undefined,
      companyIsArchived: Boolean(dto.companyIsArchived),
      assignedEmployeeId: dto.assignedEmployeeId
        ? String(dto.assignedEmployeeId)
        : undefined,
      sourceLeadId: dto.sourceLeadId ? String(dto.sourceLeadId) : undefined,
      isPrimary: dto.isPrimary,
      isArchived: dto.isArchived,
      createdAt: dto.createdAt,
      updatedAt: dto.updatedAt,
    },
    version: dto.version ?? 0,
  };
}

export const contactsApi = {
  listContacts: async (
    params: ListContactsParams = {}
  ): Promise<{ items: BackendContactDto[]; meta: PaginationMeta }> => {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.companyId) qs.set('companyId', params.companyId);
    if (params.search) qs.set('search', params.search);
    if (params.isArchived !== undefined) {
      qs.set('isArchived', String(params.isArchived));
    }

    const query = qs.toString();
    const { data, meta } = await apiClient.getWithMeta<BackendContactDto[]>(
      `/api/contacts${query ? `?${query}` : ''}`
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

  getContact: (id: string) =>
    apiClient.get<BackendContactDto>(`/api/contacts/${id}`),

  createContact: (body: CreateContactPayload) =>
    apiClient.post<BackendContactDto>('/api/contacts', body),

  updateContact: (id: string, body: UpdateContactPayload) =>
    apiClient.patch<BackendContactDto>(`/api/contacts/${id}`, body),

  setPrimaryContact: (id: string) =>
    apiClient.post<BackendContactDto>(`/api/contacts/${id}/primary`),

  archiveContact: (id: string) =>
    apiClient.post<BackendContactDto>(`/api/contacts/${id}/archive`),

  restoreContact: (id: string) =>
    apiClient.post<BackendContactDto>(`/api/contacts/${id}/restore`),
};
