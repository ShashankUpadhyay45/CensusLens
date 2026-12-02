import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { ChartCard } from '../components/ChartCard';
import { DataTable, type TableColumn } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import type { DistrictRecord, StateAggregation } from '../types/census';
import { formatIndianNumber, formatPercentage } from '../utils/formatters';

export function LiteracyAnalysisPage() {
  const { selectedYear } = useApp();
  const [states, setStates] = useState<StateAggregation[]>([]);
  const [topDistricts, setTopDistricts] = useState<DistrictRecord[]>([]);
  const [bottomDistricts, setBottomDistricts] = useState<DistrictRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getLiteracy({ year: selectedYear });
      setStates(res.states);
      setTopDistricts(res.top_districts);
      setBottomDistricts(res.bottom_districts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load literacy analysis');
    } finally {
      setLoading(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    load();
  }, [load]);

  const columns: TableColumn<StateAggregation>[] = [
    { key: 'state', label: 'State / UT', render: (r) => <span className="font-semibold">{r.state}</span> },
    { key: 'population_7_plus', label: 'Pop. Aged 7+', align: 'right', render: (r) => formatIndianNumber(r.population_7_plus) },
    { key: 'literate_population', label: 'Literates', align: 'right', render: (r) => formatIndianNumber(r.literate_population) },
    { key: 'overall_literacy_rate', label: 'Overall Lit %', align: 'right', render: (r) => formatPercentage(r.overall_literacy_rate) },
    { key: 'male_literacy_rate', label: 'Male Lit %', align: 'right', render: (r) => formatPercentage(r.male_literacy_rate) },
    { key: 'female_literacy_rate', label: 'Female Lit %', align: 'right', render: (r) => formatPercentage(r.female_literacy_rate) },
    { key: 'gender_literacy_gap', label: 'Gender Gap', align: 'right', render: (r) => `${r.gender_literacy_gap.toFixed(2)} pts` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Literacy Analysis (${selectedYear})`}
        description="Effective literacy rates (Age 7+), male-female disparities, and district-level performance."
        breadcrumbs={[{ label: 'Analysis' }, { label: 'Literacy' }]}
      />

      {loading ? (
        <LoadingSkeleton variant="chart" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          <ChartCard
            title="All States — Effective Literacy Rate (Male vs Female)"
            subtitle="Denominator: Population aged 7 years and above (excluding 0-6 child population)"
          >
            <div className="h-[420px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={states.slice(0, 18).map((s) => ({
                    name: s.state.length > 11 ? `${s.state.slice(0, 10)}…` : s.state,
                    fullName: s.state,
                    Overall: s.overall_literacy_rate,
                    Male: s.male_literacy_rate,
                    Female: s.female_literacy_rate,
                  }))}
                  margin={{ top: 10, right: 12, left: 0, bottom: 36 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" angle={-30} textAnchor="end" interval={0} height={65} tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} unit="%" width={48} tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(v: number) => `${v.toFixed(2)}%`}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Legend />
                  <Bar dataKey="Overall" fill="#0D9488" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Male" fill="#2563EB" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Female" fill="#D97706" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="cl-card p-5">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                Top 10 Districts by Effective Literacy
              </h3>
              <div className="space-y-2">
                {topDistricts.map((d, i) => (
                  <div key={`${d.state}-${d.district}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                    <span>
                      <strong className="text-teal-700 dark:text-teal-400">#{i + 1}</strong> {d.district} ({d.state})
                    </span>
                    <span className="font-bold tabular-nums">{formatPercentage(d.overall_literacy_rate)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="cl-card p-5">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                Bottom 10 Districts by Effective Literacy
              </h3>
              <div className="space-y-2">
                {bottomDistricts.map((d, i) => (
                  <div key={`${d.state}-${d.district}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                    <span>
                      <strong className="text-amber-600">#{i + 1}</strong> {d.district} ({d.state})
                    </span>
                    <span className="font-bold tabular-nums">{formatPercentage(d.overall_literacy_rate)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DataTable columns={columns} rows={states} rowKey={(r) => r.state} />
        </>
      )}
    </div>
  );
}
