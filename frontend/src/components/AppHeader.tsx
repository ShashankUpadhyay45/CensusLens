import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart2,
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { GlobalSearch } from './GlobalSearch';
import { MobileNavigation } from './MobileNavigation';
import { formatIndianDateTime } from '../utils/formatters';

export function AppHeader() {
  const {
    years,
    selectedYear,
    setSelectedYear,
    theme,
    toggleTheme,
    user,
    setAuthModalOpen,
    logout,
  } = useApp();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [analysisMenuOpen, setAnalysisMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [recentJobs, setRecentJobs] = useState<
    Array<{ id: number; name: string; status: string; completed_at: string | null }>
  >([]);

  const analysisRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (analysisRef.current && !analysisRef.current.contains(e.target as Node)) {
        setAnalysisMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (notifOpen) {
      api
        .getActivity()
        .then((res) => setRecentJobs(res.jobs.slice(0, 4)))
        .catch(() => {});
    }
  }, [notifOpen]);

  const navLinkCls = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
      isActive
        ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
          {/* Left: Logo + Name + Primary Nav */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-4 lg:gap-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 sm:h-10 sm:w-10 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link to="/" className="flex min-w-0 shrink items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white shadow-sm sm:h-9 sm:w-9">
                <BarChart2 className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0 leading-tight">
                <span className="block truncate font-display text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-white">
                  CensusLens
                </span>
                <span className="hidden text-[11px] font-medium text-slate-500 sm:block dark:text-slate-400">
                  India Census Explorer
                </span>
              </div>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
              <NavLink to="/" end className={navLinkCls}>
                Dashboard
              </NavLink>
              <NavLink to="/explorer" className={navLinkCls}>
                Explorer
              </NavLink>
              <NavLink to="/datasets" className={navLinkCls}>
                Datasets
              </NavLink>
              <NavLink to="/jobs" className={navLinkCls}>
                MapReduce
              </NavLink>

              <div ref={analysisRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAnalysisMenuOpen((v) => !v)}
                  aria-expanded={analysisMenuOpen}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  Analysis
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {analysisMenuOpen && (
                  <div className="cl-card absolute left-0 top-10 z-50 w-56 p-1.5 shadow-lg">
                    <Link
                      to="/analysis/population"
                      onClick={() => setAnalysisMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Population Analysis
                    </Link>
                    <Link
                      to="/analysis/literacy"
                      onClick={() => setAnalysisMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Literacy Analysis
                    </Link>
                    <Link
                      to="/analysis/geography"
                      onClick={() => setAnalysisMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Geographical Analysis
                    </Link>
                  </div>
                )}
              </div>

              <NavLink to="/reports" className={navLinkCls}>
                Reports
              </NavLink>
            </nav>
          </div>

          {/* Centre: Global Search */}
          <div className="hidden flex-1 justify-center px-2 md:flex">
            <GlobalSearch />
          </div>

          {/* Right: Year selector, notifications, theme toggle, user menu */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <label htmlFor="header-year-select" className="sr-only">
              Select Census Year
            </label>
            <select
              id="header-year-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="hidden h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none sm:block dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Census {y}
                </option>
              ))}
            </select>

            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Recent MapReduce activity notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-teal-600" />
              </button>
              {notifOpen && (
                <div className="cl-card absolute right-0 top-11 z-50 w-72 p-3 shadow-xl">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Recent MapReduce Jobs
                    </span>
                    <Link
                      to="/jobs"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                    >
                      View all
                    </Link>
                  </div>
                  {recentJobs.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">No recent jobs.</p>
                  ) : (
                    <div className="space-y-2">
                      {recentJobs.map((j) => (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(`/jobs/${j.id}`);
                          }}
                          className="w-full rounded-lg p-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <div className="font-medium text-slate-800 dark:text-slate-100">{j.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {j.status} • {formatIndianDateTime(j.completed_at)}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <div ref={profileRef} className="relative">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setProfileOpen((v) => !v)}
                    aria-expanded={profileOpen}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-[11px] font-bold text-white">
                      {user.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden max-w-[100px] truncate sm:inline">{user.name}</span>
                  </button>
                  {profileOpen && (
                    <div className="cl-card absolute right-0 top-11 z-50 w-56 p-2 shadow-xl">
                      <div className="border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {user.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">{user.email}</div>
                      </div>
                      <Link
                        to="/settings"
                        onClick={() => setProfileOpen(false)}
                        className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Settings
                      </Link>
                      <Link
                        to="/about"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <BarChart2 className="h-3.5 w-3.5" />
                        About CensusLens
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          logout();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  aria-label="Sign in"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-600 px-2.5 text-xs font-semibold text-white transition hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600 sm:px-3"
                >
                  <UserIcon className="h-3.5 w-3.5" />
                  <span className="hidden min-[380px]:inline">Sign In</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <MobileNavigation open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
