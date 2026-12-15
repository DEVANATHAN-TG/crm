import { Company, Contact, Deal, Lead, TaskItem } from '@/types/crm';
import { isTaskOverdue } from '@/lib/formatters';
import {
  MOCK_COMPANIES,
  MOCK_CONTACTS,
  MOCK_DEALS,
  MOCK_LEADS,
} from '@/lib/mock-data/sales';

export type TaskUrgencyBucket =
  | 'Overdue'
  | 'Due Today'
  | 'Upcoming'
  | 'Completed';

/**
 * Checks whether an ISO timestamp falls on the current local calendar day.
 * Returns `false` when `nowMs` is null to keep SSR/prerender deterministic.
 */
export function isDueToday(
  dueAt: string,
  nowMs?: number | null
): boolean {
  if (nowMs == null) return false;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return false;
  const now = new Date(nowMs);
  return (
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate()
  );
}

/**
 * Classifies a task into its Focus Board urgency bucket.
 */
export function getTaskUrgencyBucket(
  task: TaskItem,
  nowMs?: number | null
): TaskUrgencyBucket {
  if (task.status === 'Completed' || task.status === 'Cancelled') {
    return 'Completed';
  }
  if (isTaskOverdue(task.dueAt, task.status, nowMs)) {
    return 'Overdue';
  }
  if (isDueToday(task.dueAt, nowMs)) {
    return 'Due Today';
  }
  return 'Upcoming';
}

export interface RelatedEntityCollections {
  leads?: Lead[];
  companies?: Company[];
  contacts?: Contact[];
  deals?: Deal[];
}

/**
 * Resolves a clickable CRM route and display label for a task's linked entity.
 */
export function getRelatedEntityInfo(
  type?: TaskItem['relatedEntityType'],
  id?: string,
  collections?: RelatedEntityCollections
): { href: string | null; label: string } {
  if (!type || !id) {
    return { href: null, label: 'Standalone' };
  }

  const leads = collections?.leads ?? MOCK_LEADS;
  const companies = collections?.companies ?? MOCK_COMPANIES;
  const contacts = collections?.contacts ?? MOCK_CONTACTS;
  const deals = collections?.deals ?? MOCK_DEALS;

  if (type === 'Lead') {
    const lead = leads.find((l) => l.id === id);
    return {
      href: `/leads/${id}`,
      label: lead ? `Lead: ${lead.fullName}` : `Lead: ${id}`,
    };
  }

  if (type === 'Company') {
    const comp = companies.find((c) => c.id === id);
    return {
      href: `/customers/${id}`,
      label: comp ? `Company: ${comp.companyName}` : `Company: ${id}`,
    };
  }

  if (type === 'Contact') {
    const contact = contacts.find((c) => c.id === id);
    return {
      href: contact ? `/customers/${contact.companyId}` : null,
      label: contact ? `Contact: ${contact.fullName}` : `Contact: ${id}`,
    };
  }

  if (type === 'Deal') {
    const deal = deals.find((d) => d.id === id);
    return {
      href: `/deals/${id}`,
      label: deal ? `Deal: ${deal.dealName}` : `Deal: ${id}`,
    };
  }

  return { href: null, label: `${type}: ${id}` };
}
