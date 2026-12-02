import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart2,
  BookOpen,
  Cpu,
  Database,
  FileText,
  Globe2,
  Info,
  LayoutDashboard,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { GlobalSearch } from './GlobalSearch';
import { useApp } from '../context/AppContext';

const MOBILE_LINKS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/explorer', label: 'Data Explorer', icon: Search },
  { to: '/datasets', label: 'Datasets', icon: Database },
  { to: '/jobs', label: 'MapReduce Jobs', icon: Cpu },
  { to: '/analysis/population', label: 'Population Analysis', icon: Users },
  { to: '/analysis/literacy', label: 'Literacy Analysis', icon: BookOpen },
  { to: '/analysis/geography', label: 'Geographical Analysis', icon: Globe2 },
  { to: '/reports', label: 'Reports & Exports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/about', label: 'About Project', icon: Info },
];

export function MobileNavigation({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { years, selectedYear, setSelectedYear } = useApp();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile Navigation">
      <div className="fixed inset-0 bg-slate-900/50" onClick={onClose} />
      <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white">
              <BarChart2 className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">CensusLens</div>
              <div className="text-[11px] text-slate-500">India Census Explorer</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <GlobalSearch compact />
          <div>
            <label htmlFor="mobile-year" className="mb-1 block text-xs font-medium text-slate-500">
              Active Census Year
            </label>
            <select
              id="mobile-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Census {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {MOBILE_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>
    </div>
  );
}
