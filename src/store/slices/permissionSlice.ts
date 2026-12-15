import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { UserPermissions } from '@/types/crm';
import { MOCK_USER_PERMISSIONS } from '@/lib/mock-data/core';
import { buildEmptyZeroInheritancePermissions } from '@/store/rbac';

export interface PermissionState {
  userPermissionsMap: Record<string, UserPermissions>;
}

const initialState: PermissionState = {
  userPermissionsMap: MOCK_USER_PERMISSIONS,
};

const permissionSlice = createSlice({
  name: 'permissions',
  initialState,
  reducers: {
    initEmployeePermissions(state, action: PayloadAction<string>) {
      const employeeId = action.payload;
      if (!state.userPermissionsMap[employeeId]) {
        state.userPermissionsMap[employeeId] =
          buildEmptyZeroInheritancePermissions(employeeId);
      }
    },
    updateEmployeePermissions(
      state,
      action: PayloadAction<{ employeeId: string; nextPerms: UserPermissions }>
    ) {
      const { employeeId, nextPerms } = action.payload;
      state.userPermissionsMap[employeeId] = {
        ...nextPerms,
        employeeId,
      };
    },
  },
});

export const { initEmployeePermissions, updateEmployeePermissions } =
  permissionSlice.actions;

export default permissionSlice.reducer;
