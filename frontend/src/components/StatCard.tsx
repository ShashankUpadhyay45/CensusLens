import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string;
  subValue?: string;
  description: string;
  icon: React.ReactNode;
  deltaText?: string | null;
  deltaPositive?: boolean;
}

export function StatCard({
  label,
  value,
  subValue,
  description,
  icon,
  deltaText,
  deltaPositive = true,
}: StatCardProps) {
  return (
    <article className="cl-card flex flex-col justify-between p-4 transition-shadow hover:shadow-md sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-teal-700 dark:bg-slate-800 dark:text-teal-400">
          {icon}
        </span>
      </div>

      <div className="mt-3">
        <div className="stat-value font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {value}
        </div>
        {subValue && (
          <div className="mt-0.5 text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
            {subValue}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
        <span className="text-xs text-slate-500 dark:text-slate-400">{description}</span>
        {deltaText && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
              deltaPositive
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
            }`}
          >
            {deltaPositive ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {deltaText}
          </span>
        )}
      </div>
    </article>
  );
}
