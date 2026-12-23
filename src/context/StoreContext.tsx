import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { appReducer, UNDOABLE_ACTIONS, type AppAction } from '../domain/actions';
import { validateAppState } from '../domain/backup';
import { getActiveSemester } from '../domain/schedule';
import { createEmptyState, STORAGE_KEY } from '../domain/storage';
import type { AppState, Semester } from '../domain/types';
import { hideNativeSplash, syncNativeChrome } from '../services/native';

interface ToastMessage {
  id: number;
  text: string;
  canUndo?: boolean;
  tone?: 'neutral' | 'success' | 'danger';
}

interface StoreContextValue {
  state: AppState;
  activeSemester: Semester;
  dispatch: (action: AppAction, toastText?: string) => void;
  undo: () => void;
  canUndo: boolean;
  toast: ToastMessage | null;
  dismissToast: () => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  isDark: boolean;
  storageError: string | null;
  dismissStorageError: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadInitialState(): { state: AppState; error: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: createEmptyState(), error: null };
    const parsed = JSON.parse(raw);
    const result = validateAppState(parsed);
    if (result.ok) {
      return { state: result.state, error: null };
    }
    return {
      state: createEmptyState(),
      error: `Saved data looked damaged and was skipped safely (${result.error}). You can import a backup from Settings.`,
    };
  } catch {
    return {
      state: createEmptyState(),
      error: 'Saved browser storage could not be read. Starting with a clean slate.',
    };
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadInitialState(), []);
  const [state, setState] = useState<AppState>(initial.state);
  const [storageError, setStorageError] = useState<string | null>(initial.error);
  const [history, setHistory] = useState<AppState[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);

  const [systemDark, setSystemDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isDark =
    state.settings.theme === 'dark' ||
    (state.settings.theme === 'system' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = isDark ? 'dark' : 'light';
    root.dataset.accent = state.settings.accent;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
      meta.setAttribute('content', bg || (isDark ? '#101216' : '#f6f6f2'));
    }
    void syncNativeChrome(isDark);
  }, [isDark, state.settings.accent]);

  useEffect(() => {
    void hideNativeSplash();
  }, []);

  // Persist atomically to localStorage whenever state updates
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      queueMicrotask(() => {
        setStorageError('Could not save changes to device storage. Storage may be full.');
      });
    }
  }, [state]);

  const showToast = useCallback((text: string, opts?: { canUndo?: boolean; tone?: ToastMessage['tone'] }) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = ++toastIdRef.current;
    setToast({ id, text, canUndo: opts?.canUndo, tone: opts?.tone ?? 'neutral' });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, opts?.canUndo ? 4500 : 2800);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const notify = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'neutral') => {
      showToast(text, { tone });
    },
    [showToast],
  );

  const dispatch = useCallback(
    (action: AppAction, toastText?: string) => {
      setState((prev) => {
        const next = appReducer(prev, action);
        if (next === prev) return prev;
        if (UNDOABLE_ACTIONS.has(action.type)) {
          setHistory((h) => [...h.slice(-29), prev]);
          if (toastText) showToast(toastText, { canUndo: true });
        } else {
          if (
            action.type === 'CLEAR_ALL_DATA' ||
            action.type === 'LOAD_SAMPLE' ||
            action.type === 'REPLACE_STATE' ||
            action.type === 'COMPLETE_ONBOARDING_BLANK'
          ) {
            setHistory([]);
          }
          if (toastText) showToast(toastText, { tone: 'success' });
        }
        return next;
      });
    },
    [showToast],
  );

  const undo = useCallback(() => {
    setHistory((prevHistory) => {
      if (prevHistory.length === 0) return prevHistory;
      const snapshot = prevHistory[prevHistory.length - 1]!;
      setState(snapshot);
      showToast('Undone', { tone: 'neutral' });
      return prevHistory.slice(0, -1);
    });
  }, [showToast]);

  // Global Ctrl+Z / Cmd+Z undo shortcut (when not typing in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (history.length > 0) {
          e.preventDefault();
          undo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [history.length, undo]);

  const activeSemester = useMemo(() => getActiveSemester(state), [state]);

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      activeSemester,
      dispatch,
      undo,
      canUndo: history.length > 0,
      toast,
      dismissToast,
      notify,
      isDark,
      storageError,
      dismissStorageError: () => setStorageError(null),
    }),
    [state, activeSemester, dispatch, undo, history.length, toast, dismissToast, notify, isDark, storageError],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
