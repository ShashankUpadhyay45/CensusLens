import { Download, FileSpreadsheet, FileText, Trash2 } from 'lucide-react';
import type { ReportItem } from '../types/census';
import { formatIndianDateTime } from '../utils/formatters';

interface ReportCardProps {
  report: ReportItem;
  onDelete: (report: ReportItem) => void;
}

export function ReportCard({ report, onDelete }: ReportCardProps) {
  const isPdf = report.format === 'pdf';
  return (
    <article className="cl-card flex flex-col justify-between p-4 sm:p-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                isPdf
                  ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400'
                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
              }`}
            >
              {isPdf ? <FileText className="h-4 w-4" /> : <FileSpreadsheet className="h-4 w-4" />}
            </div>
            <div>
              <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {report.report_type.replace('_', ' ')} • {report.format.toUpperCase()}
              </span>
            </div>
          </div>
          <span className="rounded-md border border-slate-200 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:border-slate-700 dark:text-slate-200">
            {report.census_year}
          </span>
        </div>

        <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          {report.name}
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Source: {report.dataset_name || `Dataset #${report.dataset_id}`}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Generated: {formatIndianDateTime(report.created_at)}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <a
          href={`/api/reports/${report.id}/download`}
          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600"
        >
          <Download className="h-3.5 w-3.5" />
          Download {report.format.toUpperCase()}
        </a>
        <button
          type="button"
          onClick={() => onDelete(report)}
          aria-label={`Delete report ${report.name}`}
          className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 px-2.5 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-500 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/30 dark:hover:text-red-400"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
}
