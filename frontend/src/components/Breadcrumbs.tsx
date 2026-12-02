import { ChevronRight, Home } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <Link
        to="/"
        className="inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600 dark:hover:text-teal-400"
      >
        <Home className="h-3.5 w-3.5" />
        <span>Dashboard</span>
      </Link>
      {items.map((item, idx) => (
        <span key={idx} className="inline-flex items-center gap-1.5">
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          {item.to ? (
            <Link
              to={item.to}
              className="rounded px-1 py-0.5 hover:text-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600 dark:hover:text-teal-400"
            >
              {item.label}
            </Link>
          ) : (
            <span className="font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
