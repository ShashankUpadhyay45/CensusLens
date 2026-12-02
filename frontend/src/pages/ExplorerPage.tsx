import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart2, Download, Map as MapIcon, Table as TableIcon } from 'lucide-react';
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
import { FilterPanel, type ExplorerFilters } from '../components/FilterPanel';
import { IndiaMap, type MapMetricMode } from '../components/IndiaMap';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { useApp } from '../context/AppContext';
import type { DistrictRecord, OverviewResponse, StateAggregation } from '../types/census';
import { formatIndianCompact, formatIndianNumber, formatPercentage } from '../utils/formatters';

export function ExplorerPage() {
  const { years, selectedYear, setSelectedYear } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filters, setFilters] = useState<ExplorerFilters>(() => ({
    year: searchParams.get('year') ? Number(searchParams.get('year')) : selectedYear,
    state: searchParams.get('state') || '',
    district: searchParams.get('district') || '',
    search: searchParams.get('search') || '',
    minLit: searchParams.get('min_lit') || '',
    maxLit: searchParams.get('max_lit') || '',
    minPop: searchParams.get('min_pop') || '',
    maxPop: searchParams.get('max_pop') || '',
    areaType: (searchParams.get('area') as ExplorerFilters['areaType']) || 'all',
    genderFocus: (searchParams.get('gender') as ExplorerFilters['genderFocus']) || 'all',
  }));

  const [viewMode, setViewMode] = useState<'table' | 'charts' | 'map'>('table');
  const [mapMode, setMapMode] = useState<MapMetricMode>('overall_literacy_rate');
  const [sortBy, setSortBy] = useState('total_population');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<DistrictRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState<OverviewResponse['kpis'] | null>(null);
  const [statesList, setStatesList] = useState<string[]>([]);
  const [districtsList, setDistrictsList] = useState<string[]>([]);
  const [stateAggs, setStateAggs] = useState<StateAggregation[]>([]);

  // Sync URL params when filters change
  useEffect(() => {
    const next = new URLSearchParams();
    if (filters.year) next.set('year', String(filters.year));
    if (filters.state) next.set('state', filters.state);
    if (filters.district) next.set('district', filters.district);
    if (filters.search) next.set('search', filters.search);
    if (filters.minLit) next.set('min_lit', filters.minLit);
    if (filters.maxLit) next.set('max_lit', filters.maxLit);
    if (filters.minPop) next.set('min_pop', filters.minPop);
    if (filters.maxPop) next.set('max_pop', filters.maxPop);
    if (filters.areaType !== 'all') next.set('area', filters.areaType);
    if (filters.genderFocus !== 'all') next.set('gender', filters.genderFocus);
    setSearchParams(next, { replace: true });
  }, [filters, setSearchParams]);

  const loadExplorer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [exp, geo] = await Promise.all([
        api.queryExplorer({
          year: filters.year,
          state: filters.state || undefined,
          district: filters.district || undefined,
          search: filters.search || undefined,
          min_pop: filters.minPop ? Number(filters.minPop) : null,
          max_pop: filters.maxPop ? Number(filters.maxPop) : null,
          min_lit: filters.minLit ? Number(filters.minLit) : null,
          max_lit: filters.maxLit ? Number(filters.maxLit) : null,
          area_type: filters.areaType,
          sort_by: sortBy,
          order,
          page,
          page_size: 20,
        }),
        api.getPopulation({ year: filters.year }),
      ]);
      setRows(exp.rows);
      setTotal(exp.total);
      setTotalPages(exp.total_pages);
      setSummary(exp.summary);
      setStatesList(exp.filter_options.states);
      setDistrictsList(exp.filter_options.districts);
      setStateAggs(geo.states);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to query census explorer');
    } finally {
      setLoading(false);
    }
  }, [filters, sortBy, order, page]);

  useEffect(() => {
    loadExplorer();
  }, [loadExplorer]);

  const updateFilters = (patch: Partial<ExplorerFilters>) => {
    if (patch.year !== undefined && patch.year !== null) {
      setSelectedYear(patch.year);
    }
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters({
      year: selectedYear,
      state: '',
      district: '',
      search: '',
      minLit: '',
      maxLit: '',
      minPop: '',
      maxPop: '',
      areaType: 'all',
      genderFocus: 'all',
    });
    setPage(1);
  };

  const handleSort = (key: string) => {
    if (sortBy === key) setOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(key);
      setOrder('desc');
    }
    setPage(1);
  };

  const columns: TableColumn<DistrictRecord>[] = [
    {
      key: 'district',
      label: 'District',
      sortable: true,
      render: (r) => <span className="font-semibold text-slate-900 dark:text-slate-100">{r.district}</span>,
    },
    {
      key: 'state',
      label: 'State / UT',
      sortable: true,
      render: (r) => (
        <button
          type="button"
          onClick={() => updateFilters({ state: r.state, district: '' })}
          className="text-teal-700 hover:underline dark:text-teal-400"
        >
          {r.state}
        </button>
      ),
    },
    {
      key: 'total_population',
      label:
        filters.genderFocus === 'male'
          ? 'Male Pop.'
          : filters.genderFocus === 'female'
          ? 'Female Pop.'
          : 'Total Pop.',
      align: 'right',
      sortable: true,
      render: (r) =>
        formatIndianNumber(
          filters.genderFocus === 'male'
            ? r.male_population
            : filters.genderFocus === 'female'
            ? r.female_population
            : r.total_population
        ),
    },
    {
      key: 'rural_population',
      label: 'Rural Pop.',
      align: 'right',
      sortable: true,
      render: (r) => formatIndianCompact(r.rural_population),
    },
    {
      key: 'urban_population',
      label: 'Urban Pop.',
      align: 'right',
      sortable: true,
      render: (r) => formatIndianCompact(r.urban_population),
    },
    {
      key: 'overall_literacy_rate',
      label: 'Literacy %',
      align: 'right',
      sortable: true,
      render: (r) => formatPercentage(r.overall_literacy_rate),
    },
    {
      key: 'male_literacy_rate',
      label: 'Male Lit %',
      align: 'right',
      sortable: true,
      render: (r) => formatPercentage(r.male_literacy_rate),
    },
    {
      key: 'female_literacy_rate',
      label: 'Female Lit %',
      align: 'right',
      sortable: true,
      render: (r) => formatPercentage(r.female_literacy_rate),
    },
    {
      key: 'gender_literacy_gap',
      label: 'Gap (pts)',
      align: 'right',
      sortable: true,
      render: (r) => r.gender_literacy_gap.toFixed(2),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Census Data Explorer"
        description="Filter, slice, visualize, and inspect state and district census records across years."
        breadcrumbs={[{ label: 'Data Explorer' }]}
        actions={
          <a
            href={api.getPopulationExportUrl({ year: filters.year, search: filters.state || filters.search })}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5 text-teal-600" />
            Export Filtered CSV
          </a>
        }
      />

      <FilterPanel
        filters={filters}
        years={years}
        states={statesList}
        districts={districtsList}
        onChange={updateFilters}
        onReset={resetFilters}
      />

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Filtered Population"
            value={formatIndianNumber(summary.total_population)}
            subValue={formatIndianCompact(summary.total_population)}
            description={`${summary.districts_count} matching districts`}
            icon={<TableIcon className="h-4 w-4" />}
          />
          <StatCard
            label="Effective Literacy (7+)"
            value={formatPercentage(summary.overall_literacy_rate)}
            subValue={`M: ${formatPercentage(summary.male_literacy_rate)} • F: ${formatPercentage(summary.female_literacy_rate)}`}
            description={`Gender Gap: ${summary.gender_literacy_gap.toFixed(2)} pts`}
            icon={<BarChart2 className="h-4 w-4" />}
          />
          <StatCard
            label="Rural / Urban Split"
            value={`${summary.rural_percentage.toFixed(1)}% / ${summary.urban_percentage.toFixed(1)}%`}
            subValue={`Urban: ${formatIndianCompact(summary.urban_population)}`}
            description="Demographic composition"
            icon={<MapIcon className="h-4 w-4" />}
          />
          <StatCard
            label="Sex Ratio"
            value={summary.sex_ratio.toFixed(0)}
            subValue="Females per 1,000 males"
            description={`${summary.states_count} state(s) matched`}
            icon={<BarChart2 className="h-4 w-4" />}
          />
        </div>
      )}

      {/* View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {[
            { id: 'table', label: 'Table View', icon: TableIcon },
            { id: 'charts', label: 'Charts View', icon: BarChart2 },
            { id: 'map', label: 'Map View', icon: MapIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id as 'table' | 'charts' | 'map')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
                  viewMode === tab.id
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          Showing {rows.length} of {formatIndianNumber(total)} matching district records
        </span>
      </div>

      {loading ? (
        <LoadingSkeleton variant="table" rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadExplorer} />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r, i) => `${r.state}-${r.district}-${i}`}
          sortBy={sortBy}
          order={order}
          onSort={handleSort}
          page={page}
          totalPages={totalPages}
          totalItems={total}
          onPageChange={setPage}
        />
      ) : viewMode === 'charts' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title="Filtered Districts — Population Comparison"
            subtitle="Top matching districts on the current page"
          >
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rows.slice(0, 10).map((d) => ({
                    name: d.district.length > 12 ? `${d.district.slice(0, 11)}…` : d.district,
                    Male: d.male_population,
                    Female: d.female_population,
                  }))}
                  margin={{ top: 10, right: 10, left: 0, bottom: 28 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={55} tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => formatIndianCompact(v)} width={65} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => formatIndianNumber(v)} />
                  <Legend />
                  <Bar dataKey="Male" fill="#0D9488" />
                  <Bar dataKey="Female" fill="#2563EB" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <ChartCard
            title="Filtered Districts — Literacy Comparison"
            subtitle="Male vs Female effective literacy rate (%)"
          >
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rows.slice(0, 10).map((d) => ({
                    name: d.district.length > 12 ? `${d.district.slice(0, 11)}…` : d.district,
                    Male: d.male_literacy_rate,
                    Female: d.female_literacy_rate,
                  }))}
                  margin={{ top: 10, right: 10, left: 0, bottom: 28 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={55} tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} unit="%" width={48} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => `${v.toFixed(2)}%`} />
                  <Legend />
                  <Bar dataKey="Male" fill="#0D9488" />
                  <Bar dataKey="Female" fill="#D97706" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>
      ) : (
        <div className="cl-card p-4 sm:p-5">
          <IndiaMap
            states={stateAggs}
            selectedState={filters.state || null}
            onSelectState={(st) => updateFilters({ state: st || '', district: '' })}
            districts={rows}
            mode={mapMode}
            onModeChange={setMapMode}
          />
        </div>
      )}
    </div>
  );
}
