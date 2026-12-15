import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface AuthState {
  activeEmployeeId: string;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  activeEmployeeId: 'emp_001',
  isAuthenticated: true,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginSuccess(state, action: PayloadAction<string>) {
      state.activeEmployeeId = action.payload;
      state.isAuthenticated = true;
    },
    logout(state) {
      state.isAuthenticated = false;
    },
    switchEmployee(state, action: PayloadAction<string>) {
      state.activeEmployeeId = action.payload;
      state.isAuthenticated = true;
    },
    switchPresetMode(state, action: PayloadAction<'OWNER' | 'SALES_EXEC'>) {
      state.activeEmployeeId =
        action.payload === 'OWNER' ? 'emp_001' : 'emp_002';
      state.isAuthenticated = true;
    },
  },
});

export const { loginSuccess, logout, switchEmployee, switchPresetMode } =
  authSlice.actions;

export default authSlice.reducer;
