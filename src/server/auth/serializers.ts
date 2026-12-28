import { IEmployeeDocument } from "@/server/models/Employee";
import { IUserPermissionDocument } from "@/server/models/UserPermission";
import { IWorkspaceDocument } from "@/server/models/Workspace";
import { ModuleKey, ModulePermissionRule, SpecialAuthority } from "@/server/types/rbac";

export interface SerializedEmployee {
  id: string;
  workspaceId: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  isWorkspaceOwner: boolean;
  isArchived: boolean;
  notificationPreferences: {
    leadAlerts: boolean;
    taskReminders: boolean;
    dealUpdates: boolean;
    systemAnnouncements: boolean;
    capaAlerts: boolean;
  };
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedPermissions {
  employeeId: string;
  workspaceId: string;
  isWorkspaceOwner: boolean;
  modulePermissions: Record<ModuleKey, ModulePermissionRule>;
  specialAuthorities: SpecialAuthority[];
}

export interface SerializedWorkspace {
  id: string;
  slug: string;
  companyName: string;
  logo?: string;
  currencyCode: string;
  timeZone: string;
  ownerEmployeeId?: string;
  leadIntakeEmployeeId?: string;
  leadSources: string[];
  serviceTypes: string[];
  createdAt: string;
  updatedAt: string;
}

export function serializeEmployee(doc: IEmployeeDocument): SerializedEmployee {
  return {
    id: doc._id.toString(),
    workspaceId: doc.workspaceId.toString(),
    fullName: doc.fullName,
    email: doc.email,
    phone: doc.phone,
    department: doc.department,
    designation: doc.designation,
    isWorkspaceOwner: doc.isWorkspaceOwner,
    isArchived: doc.isArchived,
    notificationPreferences: {
      leadAlerts: doc.notificationPreferences.leadAlerts,
      taskReminders: doc.notificationPreferences.taskReminders,
      dealUpdates: doc.notificationPreferences.dealUpdates,
      systemAnnouncements: doc.notificationPreferences.systemAnnouncements,
      capaAlerts: doc.notificationPreferences.capaAlerts ?? true,
    },
    version: doc.version,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializePermissions(
  doc: IUserPermissionDocument,
  isWorkspaceOwner: boolean
): SerializedPermissions {
  return {
    employeeId: doc.employeeId.toString(),
    workspaceId: doc.workspaceId.toString(),
    isWorkspaceOwner,
    modulePermissions: doc.modulePermissions,
    specialAuthorities: doc.specialAuthorities,
  };
}

export function serializeWorkspace(doc: IWorkspaceDocument): SerializedWorkspace {
  return {
    id: doc._id.toString(),
    slug: doc.slug,
    companyName: doc.companyName,
    logo: doc.logo,
    currencyCode: doc.currencyCode,
    timeZone: doc.timeZone,
    ownerEmployeeId: doc.ownerEmployeeId?.toString(),
    leadIntakeEmployeeId: doc.leadIntakeEmployeeId?.toString(),
    leadSources: doc.leadSources,
    serviceTypes:
      doc.serviceTypes && doc.serviceTypes.length > 0
        ? doc.serviceTypes
        : [
            "Website Development",
            "Web Hosting",
            "Domain & DNS",
            "Mobile App",
            "SEO",
            "Maintenance",
          ],
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
