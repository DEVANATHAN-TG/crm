import { SerializedPermissions } from "@/server/auth/serializers";
import { AuthContext } from "@/server/auth/withAuth";
import {
  ActionPermission,
  ModuleKey,
  SpecialAuthority,
  VisibilityScope,
} from "@/server/types/rbac";
import { ForbiddenError } from "@/server/utils/errors";

export function hasAction(
  permissions: SerializedPermissions,
  module: ModuleKey,
  action: ActionPermission
): boolean {
  return permissions.modulePermissions[module]?.actions.includes(action) ?? false;
}

export function hasAuthority(
  permissions: SerializedPermissions,
  authority: SpecialAuthority
): boolean {
  return permissions.specialAuthorities.includes(authority);
}

export function getScope(
  permissions: SerializedPermissions,
  module: ModuleKey
): VisibilityScope {
  return permissions.modulePermissions[module]?.scope ?? "OwnRecords";
}

export function requireAction(
  ctx: AuthContext,
  module: ModuleKey,
  action: ActionPermission
): void {
  if (!hasAction(ctx.permissions, module, action)) {
    throw new ForbiddenError(`Missing permission: ${action} on ${module}`);
  }
}

export function requireAuthority(
  ctx: AuthContext,
  authority: SpecialAuthority
): void {
  if (!hasAuthority(ctx.permissions, authority)) {
    throw new ForbiddenError(`Missing required authority: ${authority}`);
  }
}
