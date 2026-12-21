import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface AuthState {
  activeEmployeeId: string;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  activeEmployeeId: '',
  isAuthenticated: false,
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
      state.activeEmployeeId = '';
      state.isAuthenticated = false;
    },
  },
});

export const { loginSuccess, logout } = authSlice.actions;

export default authSlice.reducer;
