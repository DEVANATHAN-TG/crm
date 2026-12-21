import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import workspaceReducer from './slices/workspaceSlice';
import employeeReducer from './slices/employeeSlice';
import permissionReducer from './slices/permissionSlice';
import uiReducer from './slices/uiSlice';

export function makeStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      workspace: workspaceReducer,
      employees: employeeReducer,
      permissions: permissionReducer,
      ui: uiReducer,
    },
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
