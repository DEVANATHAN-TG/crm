export type AuditEntityType =
  | 'Lead'
  | 'Employee'
  | 'Company'
  | 'Deal'
  | 'Issue'
  | 'Capa';

export interface ExplorerActor {
  id: string;
  fullName?: string;
  email?: string;
}

export interface ExplorerEvent {
  source: string;
  action: string;
  actor: ExplorerActor | null;
  relatedIds: Record<string, string | null | undefined>;
  previousValue: unknown;
  newValue: unknown;
  summary: string;
  at: string;
}

export interface ExplorerResponse {
  entity: {
    type: AuditEntityType;
    id: string;
    label: string;
  };
  events: ExplorerEvent[];
}

export interface AuditSearchEntity {
  id: string;
  label: string;
  subtitle?: string;
  subLabel?: string;
}
