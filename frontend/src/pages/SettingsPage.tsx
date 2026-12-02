import { Moon, Sun, User as UserIcon } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { formatIndianCompact, formatIndianDate, formatIndianNumber, formatINR } from '../utils/formatters';

export function SettingsPage() {
  const {
    theme,
    toggleTheme,
    numberMode,
    setNumberMode,
    years,
    selectedYear,
    setSelectedYear,
    user,
    setAuthModalOpen,
    logout,
  } = useApp();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Application Settings"
        description="Configure display preferences, Indian localization formatting, default census year, and account access."
        breadcrumbs={[{ label: 'Settings' }]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="cl-card space-y-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Appearance &amp; Localization
          </h2>

          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">Color Theme</div>
              <div className="text-xs text-slate-500">Switch between clean public-portal Light and Dark mode.</div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Indian Numbering Format
              </div>
              <div className="text-xs text-slate-500">
                Full: {formatIndianNumber(1210854977)} • Compact: {formatIndianCompact(1210854977)}
              </div>
            </div>
            <select
              aria-label="Number formatting mode"
              value={numberMode}
              onChange={(e) => setNumberMode(e.target.value as 'full' | 'compact')}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="full">Full Indian Commas</option>
              <option value="compact">Lakh / Crore Compact</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Default Census Year
              </div>
              <div className="text-xs text-slate-500">
                Active dataset year used across dashboard and analysis views.
              </div>
            </div>
            <select
              aria-label="Default census year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Census {y}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="cl-card space-y-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Researcher Account &amp; Localization Standards
          </h2>

          {user ? (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{user.name}</div>
                <div className="text-xs text-slate-500">{user.email} • Role: {user.role}</div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Currently exploring in open researcher mode. Sign in to attribute uploads and reports to your profile.
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="ml-3 inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <UserIcon className="h-3.5 w-3.5" />
                Sign In
              </button>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 p-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Enforced Indian Formatting Conventions
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Population Counts: <code className="tabular-nums">{formatIndianNumber(1210854977)}</code></li>
              <li>Currency (where applicable): <code className="tabular-nums">{formatINR(150000)}</code> (INR ₹ only)</li>
              <li>Dates (Asia/Kolkata): <code className="tabular-nums">{formatIndianDate(new Date())}</code></li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
