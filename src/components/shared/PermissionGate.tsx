'use client';

import React from 'react';
import { ActionPermission, ModuleKey, SpecialAuthority } from '@/types/crm';
import { useAppSelector } from '@/store/hooks';
import { hasAction, hasAuthority, selectCurrentPermissions } from '@/store/rbac';

interface PermissionGateProps {
  module?: ModuleKey;
  action?: ActionPermission;
  authority?: SpecialAuthority;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function PermissionGate({
  module,
  action,
  authority,
  fallback = null,
  children,
}: PermissionGateProps) {
  const permissions = useAppSelector(selectCurrentPermissions);

  if (module && action && !hasAction(permissions, module, action)) {
    return <>{fallback}</>;
  }

  if (authority && !hasAuthority(permissions, authority)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
