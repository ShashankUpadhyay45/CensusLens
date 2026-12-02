import { Award, BookOpen, Scale, TrendingDown, Users, Building2 } from 'lucide-react';
import type { InsightItem } from '../types/census';
import { formatIndianCompact, formatIndianNumber, formatPercentage } from '../utils/formatters';

const ICON_MAP: Record<string, JSX.Element> = {
  most_populated: <Users className="h-4 w-4" />,
  highest_literacy: <Award className="h-4 w-4" />,
  lowest_literacy: <TrendingDown className="h-4 w-4" />,
  largest_gender_gap: <Scale className="h-4 w-4" />,
  highest_female_literacy: <BookOpen className="h-4 w-4" />,
  rural_urban_split: <Building2 className="h-4 w-4" />,
};

export function InsightCard({ insight }: { insight: InsightItem }) {
  let formattedMetric = '';
  if (insight.metric_type === 'number') {
    formattedMetric = `${formatIndianNumber(insight.metric_value)} (${formatIndianCompact(insight.metric_value)})`;
  } else if (insight.metric_type === 'percent') {
    formattedMetric = formatPercentage(insight.metric_value);
  } else if (insight.metric_type === 'percent_points') {
    formattedMetric = `${insight.metric_value.toFixed(2)} pts`;
  } else if (insight.metric_type === 'split') {
    formattedMetric = `${formatIndianCompact(insight.urban_population)} Urban`;
  }

  return (
    <article className="cl-card flex flex-col justify-between p-4 sm:p-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
            {insight.title}
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
            {ICON_MAP[insight.id] || <BookOpen className="h-4 w-4" />}
          </span>
        </div>

        <h4 className="mt-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
          {insight.region}
        </h4>
        <div className="mt-1 text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
          {formattedMetric}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {insight.detail}
        </p>
      </div>

      {insight.metric_type === 'split' &&
        insight.rural_percentage !== undefined &&
        insight.urban_percentage !== undefined && (
          <div className="mt-3">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className="bg-teal-600"
                style={{ width: `${insight.rural_percentage}%` }}
                title={`Rural: ${insight.rural_percentage}%`}
              />
              <div
                className="bg-blue-600"
                style={{ width: `${insight.urban_percentage}%` }}
                title={`Urban: ${insight.urban_percentage}%`}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              <span>Rural: {formatIndianCompact(insight.rural_population)}</span>
              <span>Urban: {formatIndianCompact(insight.urban_population)}</span>
            </div>
          </div>
        )}
    </article>
  );
}
