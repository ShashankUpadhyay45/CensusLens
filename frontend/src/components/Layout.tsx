import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppHeader } from './AppHeader';
import { AuthModal } from './AuthModal';

export function Layout({ children }: { children: React.ReactNode }) {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <AppHeader />

      <main id="main-content" className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <span className="font-semibold text-slate-700 dark:text-slate-200">CensusLens</span>{' '}
            — Indian Census Data Exploration &amp; MapReduce Analytics Platform
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/about" className="hover:text-teal-700 dark:hover:text-teal-400">
              Methodology &amp; Architecture
            </Link>
            <Link to="/settings" className="hover:text-teal-700 dark:hover:text-teal-400">
              Settings
            </Link>
            <Link to="/reports" className="hover:text-teal-700 dark:hover:text-teal-400">
              Reports
            </Link>
          </div>
        </div>
      </footer>

      <AuthModal />

      {/* Toast notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="cl-card flex items-start gap-3 p-3.5 shadow-lg"
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : t.type === 'error' ? (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {t.title}
                </div>
                {t.detail && (
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {t.detail}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
