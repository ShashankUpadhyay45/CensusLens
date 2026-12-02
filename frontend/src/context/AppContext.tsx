import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getAuthToken, setAuthToken } from '../api/client';
import type { DatasetInfo, User } from '../types/census';

export type NumberFormatMode = 'full' | 'compact';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

interface AppContextValue {
  years: number[];
  datasets: DatasetInfo[];
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  selectedDatasetId: number | null;
  setSelectedDatasetId: (id: number | null) => void;
  refreshMeta: () => Promise<void>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  numberMode: NumberFormatMode;
  setNumberMode: (mode: NumberFormatMode) => void;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [years, setYears] = useState<number[]>([2011, 2001]);
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(2011);
  const [selectedDatasetId, setSelectedDatasetId] = useState<number | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('censuslens_theme') as 'light' | 'dark') || 'light';
  });
  const [numberMode, setNumberModeState] = useState<NumberFormatMode>(() => {
    return (localStorage.getItem('censuslens_num_mode') as NumberFormatMode) || 'full';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('censuslens_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setNumberMode = useCallback((mode: NumberFormatMode) => {
    setNumberModeState(mode);
    localStorage.setItem('censuslens_num_mode', mode);
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshMeta = useCallback(async () => {
    try {
      const meta = await api.getMeta();
      if (meta.years.length > 0) {
        setYears(meta.years);
        setSelectedYear((prev) => (meta.years.includes(prev) ? prev : meta.years[0]));
      }
      setDatasets(meta.datasets);
    } catch {
      // handled in page error states
    }
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    api
      .me()
      .then((u) => setUser(u))
      .catch(() => setAuthToken(null));
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email, password);
      setAuthToken(res.access_token);
      setUser(res.user);
      setAuthModalOpen(false);
      pushToast({ type: 'success', title: `Signed in as ${res.user.name}` });
    },
    [pushToast]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.register(name, email, password);
      setAuthToken(res.access_token);
      setUser(res.user);
      setAuthModalOpen(false);
      pushToast({ type: 'success', title: `Welcome, ${res.user.name}` });
    },
    [pushToast]
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    pushToast({ type: 'info', title: 'Signed out' });
  }, [pushToast]);

  return (
    <AppContext.Provider
      value={{
        years,
        datasets,
        selectedYear,
        setSelectedYear,
        selectedDatasetId,
        setSelectedDatasetId,
        refreshMeta,
        theme,
        toggleTheme,
        numberMode,
        setNumberMode,
        user,
        login,
        register,
        logout,
        authModalOpen,
        setAuthModalOpen,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
