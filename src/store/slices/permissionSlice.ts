import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { UserPermissions } from '@/types/crm';

export interface PermissionState {
  userPermissionsMap: Record<string, UserPermissions>;
}

const initialState: PermissionState = {
  userPermissionsMap: {},
};

const permissionSlice = createSlice({
  name: 'permissions',
  initialState,
  reducers: {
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
    clearPermissions(state) {
      state.userPermissionsMap = {};
    },
  },
});

export const { updateEmployeePermissions, clearPermissions } =
  permissionSlice.actions;

export default permissionSlice.reducer;
