import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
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
import type { StateAggregation } from '../types/census';
import { formatIndianCompact, formatIndianNumber, formatPercentage } from '../utils/formatters';

export function PopulationAnalysisPage() {
  const { selectedYear } = useApp();
  const [states, setStates] = useState<StateAggregation[]>([]);
  const [sortBy, setSortBy] = useState('total_population');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPopulation({ year: selectedYear, sort_by: sortBy, order });
      setStates(res.states);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load population analysis');
    } finally {
      setLoading(false);
    }
  }, [selectedYear, sortBy, order]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSort = (key: string) => {
    if (sortBy === key) setOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(key);
      setOrder('desc');
    }
  };

  const columns: TableColumn<StateAggregation>[] = [
    { key: 'state', label: 'State / UT', sortable: true, render: (r) => <span className="font-semibold">{r.state}</span> },
    { key: 'total_population', label: 'Total Population', align: 'right', sortable: true, render: (r) => formatIndianNumber(r.total_population) },
    { key: 'rural_population', label: 'Rural Pop.', align: 'right', render: (r) => formatIndianCompact(r.rural_population) },
    { key: 'urban_population', label: 'Urban Pop.', align: 'right', render: (r) => formatIndianCompact(r.urban_population) },
    { key: 'urban_percentage', label: 'Urban %', align: 'right', sortable: true, render: (r) => formatPercentage(r.urban_percentage) },
    { key: 'sex_ratio', label: 'Sex Ratio', align: 'right', sortable: true, render: (r) => r.sex_ratio.toFixed(0) },
    { key: 'district_count', label: 'Districts', align: 'right', sortable: true, render: (r) => r.district_count },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Population Analysis (${selectedYear})`}
        description="State-wise population distribution, rural-urban split, sex ratio, and demographic density."
        breadcrumbs={[{ label: 'Analysis' }, { label: 'Population' }]}
        actions={
          <a
            href={api.getPopulationExportUrl({ year: selectedYear })}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        }
      />

      {loading ? (
        <LoadingSkeleton variant="chart" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title="Rural vs Urban Population (Top 12 States)"
              subtitle="Population split in Crores"
            >
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={states.slice(0, 12).map((s) => ({
                      name: s.state.length > 11 ? `${s.state.slice(0, 10)}…` : s.state,
                      Rural: Number((s.rural_population / 1e7).toFixed(2)),
                      Urban: Number((s.urban_population / 1e7).toFixed(2)),
                    }))}
                    margin={{ top: 10, right: 12, left: 0, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={55} tick={{ fontSize: 11 }} />
                    <YAxis unit=" Cr" width={54} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => `${v.toFixed(2)} Cr`} />
                    <Legend />
                    <Bar dataKey="Rural" stackId="ru" fill="#0D9488" />
                    <Bar dataKey="Urban" stackId="ru" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Sex Ratio Across Leading States"
              subtitle="Females per 1,000 males"
            >
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[...states].sort((a, b) => b.sex_ratio - a.sex_ratio).slice(0, 12)}
                    margin={{ top: 10, right: 12, left: 0, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="state"
                      angle={-25}
                      textAnchor="end"
                      interval={0}
                      height={55}
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v: string) => (v.length > 11 ? `${v.slice(0, 10)}…` : v)}
                    />
                    <YAxis domain={[600, 1150]} width={48} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => [`${v.toFixed(0)} / 1,000`, 'Sex Ratio']} />
                    <Bar dataKey="sex_ratio" name="Sex Ratio" fill="#0F766E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <DataTable
            columns={columns}
            rows={states}
            rowKey={(r) => r.state}
            sortBy={sortBy}
            order={order}
            onSort={handleSort}
          />
        </>
      )}
    </div>
  );
}
