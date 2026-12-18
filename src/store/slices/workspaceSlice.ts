import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Workspace } from '@/types/crm';
import { MOCK_WORKSPACE } from '@/lib/mock-data/core';

export interface WorkspaceState {
  workspace: Workspace;
}

let webhookKeySeq = 1;

const initialState: WorkspaceState = {
  workspace: MOCK_WORKSPACE,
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
    rotateWebhookKey(state, action: PayloadAction<string | undefined>) {
      if (action.payload) {
        state.workspace.leadWebhookKeyMasked = action.payload;
        return;
      }
      webhookKeySeq += 1;
      const suffix = String(webhookKeySeq).padStart(4, '0');
      state.workspace.leadWebhookKeyMasked = `whsec_${state.workspace.slug}_••••••••••••${suffix}`;
    },
  },
});

export const { setWorkspace, updateWorkspaceSettings, rotateWebhookKey } =
  workspaceSlice.actions;

export default workspaceSlice.reducer;
