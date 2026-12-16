'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectCurrentUser } from '@/store/rbac';
import { setEmployeeThemePreference } from '@/store/slices/uiSlice';
import {
  THEME_META_COLOR,
  THEME_STORAGE_KEY,
  USER_THEME_STORAGE_PREFIX,
  type ResolvedTheme,
  type ThemeMode,
} from './types';

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isValidThemeMode(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark' || val === 'system';
}

function readStoredMode(key: string): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(key);
    return isValidThemeMode(val) ? val : null;
  } catch {
    return null;
  }
}

function writeStoredMode(key: string, mode: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function subscribeSystemDark(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getSystemDarkSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getSystemDarkServerSnapshot(): boolean {
  return true;
}

function applyResolvedThemeToDom(resolved: ResolvedTheme, animate: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (animate && !prefersReducedMotion) {
    root.classList.add('theme-transitioning');
  }

  root.setAttribute('data-theme', resolved);
  root.classList.remove('light', 'dark');
  root.classList.add(resolved);
  root.style.colorScheme = resolved;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLOR[resolved]);
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector(selectCurrentUser);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const userId = isAuthenticated ? currentUser?.id : undefined;

  const storeUserMode = useAppSelector((s) =>
    userId ? s.ui.themePreferences[userId] : undefined
  );

  // Start with 'system' on SSR and initial hydration so client/server markup matches 100%.
  // The blocking <head> script already painted the stored theme before hydration.
  const [hydratedMode, setHydratedMode] = useState<ThemeMode>('system');
  const [hasHydrated, setHasHydrated] = useState(false);

  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const systemIsDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    getSystemDarkServerSnapshot
  );

  // Hydrate stored mode after mount / user switch
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setHasHydrated(true);
      if (userId) {
        if (storeUserMode) {
          setHydratedMode(storeUserMode);
          return;
        }
        const userSaved = readStoredMode(
          `${USER_THEME_STORAGE_PREFIX}${userId}`
        );
        if (userSaved) {
          setHydratedMode(userSaved);
          dispatch(
            setEmployeeThemePreference({ employeeId: userId, mode: userSaved })
          );
          return;
        }
      }
      const globalSaved = readStoredMode(THEME_STORAGE_KEY);
      if (globalSaved) {
        setHydratedMode(globalSaved);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [dispatch, storeUserMode, userId]);

  const mode: ThemeMode = useMemo(() => {
    if (!hasHydrated) return 'system';
    if (userId && storeUserMode) return storeUserMode;
    return hydratedMode;
  }, [hasHydrated, hydratedMode, storeUserMode, userId]);

  const resolvedTheme: ResolvedTheme =
    mode === 'system' ? (systemIsDark ? 'dark' : 'light') : mode;

  // Sync DOM & active cache after hydration
  useEffect(() => {
    if (!hasHydrated) return;
    writeStoredMode(THEME_STORAGE_KEY, mode);
    applyResolvedThemeToDom(resolvedTheme, false);
  }, [hasHydrated, mode, resolvedTheme]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const setMode = useCallback(
    (nextMode: ThemeMode) => {
      const nextResolved: ResolvedTheme =
        nextMode === 'system' ? (systemIsDark ? 'dark' : 'light') : nextMode;

      applyResolvedThemeToDom(nextResolved, true);
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning');
      }, 170);

      writeStoredMode(THEME_STORAGE_KEY, nextMode);
      setHydratedMode(nextMode);

      if (userId) {
        writeStoredMode(`${USER_THEME_STORAGE_PREFIX}${userId}`, nextMode);
        dispatch(
          setEmployeeThemePreference({ employeeId: userId, mode: nextMode })
        );
      }
    },
    [dispatch, systemIsDark, userId]
  );

  const value = useMemo(
    () => ({ mode, resolvedTheme, setMode }),
    [mode, resolvedTheme, setMode]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
