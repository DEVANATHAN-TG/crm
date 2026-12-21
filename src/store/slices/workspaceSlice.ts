import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Workspace } from '@/types/crm';

export interface WorkspaceState {
  workspace: Workspace;
}

const EMPTY_WORKSPACE: Workspace = {
  id: '',
  companyName: '',
  slug: '',
  currencyCode: 'INR',
  timeZone: 'UTC',
  ownerEmployeeId: '',
  leadSources: [],
};

const initialState: WorkspaceState = {
  workspace: EMPTY_WORKSPACE,
};

const workspaceSlice = createSlice({
  name: 'workspace',
  initialState,
  reducers: {
    setWorkspace(state, action: PayloadAction<Workspace>) {
      state.workspace = action.payload;
    },
    updateWorkspaceSettings(
      state,
      action: PayloadAction<
        Partial<
          Pick<
            Workspace,
            'companyName' | 'currencyCode' | 'timeZone' | 'leadSources' | 'logoUrl'
          >
        >
      >
    ) {
      const updates = action.payload;
      if (updates.companyName !== undefined && updates.companyName.trim()) {
        state.workspace.companyName = updates.companyName.trim();
      }
      if (updates.currencyCode !== undefined) {
        state.workspace.currencyCode = updates.currencyCode;
      }
      if (updates.timeZone !== undefined) {
        state.workspace.timeZone = updates.timeZone;
      }
      if (updates.logoUrl !== undefined) {
        state.workspace.logoUrl = updates.logoUrl;
      }
      if (updates.leadSources !== undefined) {
        state.workspace.leadSources = Array.from(
          new Set(updates.leadSources.map((s) => s.trim()).filter(Boolean))
        );
      }
    },
    clearWorkspace(state) {
      state.workspace = EMPTY_WORKSPACE;
    },
  },
});

export const { setWorkspace, updateWorkspaceSettings, clearWorkspace } =
  workspaceSlice.actions;

export default workspaceSlice.reducer;
