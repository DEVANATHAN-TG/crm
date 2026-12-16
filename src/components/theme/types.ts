export type ThemeMode = 'light' | 'dark' | 'system';

export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'crm.theme.mode.v1';
export const USER_THEME_STORAGE_PREFIX = 'crm.theme.user.v1.';

export const THEME_META_COLOR: Record<ResolvedTheme, string> = {
  light: '#FAF9F7',
  dark: '#141311',
};
