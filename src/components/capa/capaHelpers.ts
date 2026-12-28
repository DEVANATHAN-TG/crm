import type {
  CapaRootCauseCategory,
  CapaStatus,
  ChangeRequestPriority,
  ChangeRequestType,
  SupportIssueCategory,
  SupportIssueSeverity,
  SupportIssueStatus,
} from '@/lib/api/capa';

export const DEFAULT_SERVICE_TYPES = [
  'Website Development',
  'Web Hosting',
  'Domain & DNS',
  'Mobile App',
  'SEO',
  'Maintenance',
];

export const ISSUE_CATEGORIES: Array<{
  value: SupportIssueCategory;
  label: string;
}> = [
  { value: 'Domain', label: 'Domain' },
  { value: 'HostingServer', label: 'Hosting / Server' },
  { value: 'SSL', label: 'SSL Certificate' },
  { value: 'Email', label: 'Email' },
  { value: 'Bug', label: 'Bug' },
  { value: 'Performance', label: 'Performance' },
  { value: 'Other', label: 'Other' },
];

export const CHANGE_TYPES: Array<{
  value: ChangeRequestType;
  label: string;
}> = [
  { value: 'ContentUpdate', label: 'Content Update' },
  { value: 'DesignChange', label: 'Design Change' },
  { value: 'NewFeature', label: 'New Feature' },
  { value: 'Configuration', label: 'Configuration' },
  { value: 'Integration', label: 'Integration' },
  { value: 'Other', label: 'Other' },
];

export const ROOT_CAUSE_CATEGORIES: Array<{
  value: CapaRootCauseCategory;
  label: string;
}> = [
  { value: 'Code', label: 'Code' },
  { value: 'Config', label: 'Configuration' },
  { value: 'HostingProvider', label: 'Hosting Provider' },
  { value: 'ThirdParty', label: 'Third Party' },
  { value: 'Process', label: 'Process' },
  { value: 'Training', label: 'Training' },
  { value: 'Design', label: 'Design' },
  { value: 'Other', label: 'Other' },
];

export function categoryLabel(category?: string | null): string {
  return ISSUE_CATEGORIES.find((c) => c.value === category)?.label ?? category ?? '—';
}

export function changeTypeLabel(changeType?: string | null): string {
  return CHANGE_TYPES.find((c) => c.value === changeType)?.label ?? changeType ?? '—';
}

export const ISSUE_STATUS_TRANSITIONS: Partial<
  Record<SupportIssueStatus, SupportIssueStatus[]>
> = {
  Open: ['Triaged'],
  Triaged: ['InProgress'],
  InProgress: ['Resolved'],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: ['InProgress'],
};

export const CR_STATUS_TRANSITIONS: Partial<
  Record<SupportIssueStatus, SupportIssueStatus[]>
> = {
  Submitted: ['UnderReview'],
  UnderReview: ['Approved', 'Rejected'],
  Approved: ['InProgress'],
  InProgress: ['Completed'],
  Completed: ['Closed'],
  Rejected: [],
  Closed: [],
};

export const CAPA_PIPELINE_STAGES: CapaStatus[] = [
  'Open',
  'RootCauseAnalysis',
  'ActionPlanned',
  'InProgress',
  'Verification',
  'Closed',
];

export const CAPA_STATUS_LABELS: Record<CapaStatus, string> = {
  Open: 'Open',
  RootCauseAnalysis: 'Root Cause',
  ActionPlanned: 'Action Planned',
  InProgress: 'In Progress',
  Verification: 'Verification',
  Closed: 'Closed',
  Cancelled: 'Cancelled',
};

export const CAPA_NEXT_STATUS: Record<CapaStatus, CapaStatus[]> = {
  Open: ['RootCauseAnalysis', 'Cancelled'],
  RootCauseAnalysis: ['ActionPlanned', 'Cancelled'],
  ActionPlanned: ['InProgress', 'Cancelled'],
  InProgress: ['Verification', 'Cancelled'],
  Verification: ['Closed', 'InProgress', 'Cancelled'],
  Closed: ['Cancelled'],
  Cancelled: [],
};

export function severityBadgeClasses(
  severity?: SupportIssueSeverity | ChangeRequestPriority | null
): string {
  switch (severity) {
    case 'Critical':
    case 'Urgent':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'High':
      return 'bg-orange-100 text-orange-800 border-orange-200';
    case 'Medium':
    case 'Normal':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function statusBadgeClasses(status: string): string {
  switch (status) {
    case 'Closed':
    case 'Resolved':
    case 'Completed':
    case 'Approved':
    case 'Done':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'InProgress':
    case 'Verification':
    case 'ActionPlanned':
    case 'UnderReview':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'RootCauseAnalysis':
    case 'Triaged':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case 'Reopened':
    case 'Rejected':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'Cancelled':
      return 'bg-slate-200 text-slate-600 border-slate-300';
    default:
      return 'bg-amber-100 text-amber-800 border-amber-200';
  }
}
