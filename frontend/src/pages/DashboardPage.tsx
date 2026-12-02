import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Cpu,
  Database,
  Download,
  FileText,
  GraduationCap,
  Map as MapIcon,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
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
import { IndiaMap, type MapMetricMode } from '../components/IndiaMap';
import { InsightCard } from '../components/InsightCard';
import { JobStatusBadge } from '../components/JobStatusBadge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { StatCard } from '../components/StatCard';
import { useApp } from '../context/AppContext';
import type {
  DistrictRecord,
  InsightItem,
  OverviewResponse,
  StateAggregation,
} from '../types/census';
import {
  formatDurationMs,
  formatIndianCompact,
  formatIndianDate,
  formatIndianNumber,
  formatPercentage,
} from '../utils/formatters';

export function DashboardPage() {
  const { years, selectedYear, setSelectedYear, numberMode } = useApp();
  const navigate = useNavigate();

  const [heroSearch, setHeroSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [states, setStates] = useState<StateAggregation[]>([]);
  const [topDistricts, setTopDistricts] = useState<DistrictRecord[]>([]);
  const [bottomDistricts, setBottomDistricts] = useState<DistrictRecord[]>([]);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [activity, setActivity] = useState<{
    datasets: Array<{ id: number; name: string; census_year: number; row_count: number; created_at: string }>;
    jobs: Array<{ id: number; job_code: string; name: string; status: string; duration_ms: number | null; submitted_at: string }>;
    reports: Array<{ id: number; name: string; format: string; census_year: number; created_at: string }>;
  } | null>(null);

  // Interactive dashboard controls
  const [popSearch, setPopSearch] = useState('');
  const [popSortBy, setPopSortBy] = useState<string>('total_population');
  const [popOrder, setPopOrder] = useState<'asc' | 'desc'>('desc');
  const [popPage, setPopPage] = useState(1);

  const [compareStateA, setCompareStateA] = useState('Maharashtra');
  const [compareStateB, setCompareStateB] = useState('Kerala');

  const [mapMode, setMapMode] = useState<MapMetricMode>('overall_literacy_rate');
  const [selectedMapState, setSelectedMapState] = useState<string | null>(null);
  const [mapDistricts, setMapDistricts] = useState<DistrictRecord[]>([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, pop, lit, ins, act] = await Promise.all([
        api.getOverview({ year: selectedYear }),
        api.getPopulation({ year: selectedYear, sort_by: 'total_population', order: 'desc' }),
        api.getLiteracy({ year: selectedYear }),
        api.getInsights({ year: selectedYear }),
        api.getActivity(),
      ]);
      setOverview(ov);
      setStates(pop.states);
      setTopDistricts(lit.top_districts);
      setBottomDistricts(lit.bottom_districts);
      setInsights(ins.insights);
      setActivity(act);

      if (pop.states.length >= 2) {
        setCompareStateA((prev) =>
          pop.states.some((s) => s.state === prev) ? prev : pop.states[0].state
        );
        setCompareStateB((prev) =>
          pop.states.some((s) => s.state === prev)
            ? prev
            : pop.states[Math.min(1, pop.states.length - 1)].state
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load census dashboard');
    } finally {
      setLoading(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!selectedMapState) {
      setMapDistricts([]);
      return;
    }
    api
      .getGeography({ year: selectedYear, state: selectedMapState })
      .then((res) => setMapDistricts(res.districts))
      .catch(() => setMapDistricts([]));
  }, [selectedMapState, selectedYear]);

  const formatStat = (val: number) =>
    numberMode === 'compact' ? formatIndianCompact(val) : formatIndianNumber(val);

  const filteredSortedStates = useMemo(() => {
    const q = popSearch.trim().toLowerCase();
    const list = q
      ? states.filter((s) => s.state.toLowerCase().includes(q))
      : [...states];
    list.sort((a, b) => {
      const av = (a as unknown as Record<string, number | string>)[popSortBy];
      const bv = (b as unknown as Record<string, number | string>)[popSortBy];
      if (typeof av === 'string' && typeof bv === 'string') {
        return popOrder === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const an = Number(av || 0);
      const bn = Number(bv || 0);
      return popOrder === 'asc' ? an - bn : bn - an;
    });
    return list;
  }, [states, popSearch, popSortBy, popOrder]);

  const popPageSize = 10;
  const pagedStates = useMemo(() => {
    const start = (popPage - 1) * popPageSize;
    return filteredSortedStates.slice(start, start + popPageSize);
  }, [filteredSortedStates, popPage]);

  const top10States = useMemo(() => states.slice(0, 10), [states]);
  const top12LitStates = useMemo(
    () => [...states].sort((a, b) => b.overall_literacy_rate - a.overall_literacy_rate).slice(0, 12),
    [states]
  );

  const comparisonStatesData = useMemo(() => {
    const a = states.find((s) => s.state === compareStateA);
    const b = states.find((s) => s.state === compareStateB);
    return [a, b].filter(Boolean) as StateAggregation[];
  }, [states, compareStateA, compareStateB]);

  const handleSort = (key: string) => {
    if (popSortBy === key) {
      setPopOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setPopSortBy(key);
      setPopOrder('desc');
    }
    setPopPage(1);
  };

  const stateTableColumns: TableColumn<StateAggregation>[] = [
    {
      key: 'state',
      label: 'State / UT',
      sortable: true,
      render: (r) => (
        <button
          type="button"
          onClick={() => setSelectedMapState(r.state)}
          className="font-semibold text-teal-700 hover:underline dark:text-teal-400"
        >
          {r.state}
        </button>
      ),
    },
    {
      key: 'total_population',
      label: 'Total Population',
      align: 'right',
      sortable: true,
      render: (r) => formatIndianNumber(r.total_population),
    },
    {
      key: 'male_population',
      label: 'Male',
      align: 'right',
      sortable: true,
      render: (r) => formatIndianCompact(r.male_population),
    },
    {
      key: 'female_population',
      label: 'Female',
      align: 'right',
      sortable: true,
      render: (r) => formatIndianCompact(r.female_population),
    },
    {
      key: 'sex_ratio',
      label: 'Sex Ratio',
      align: 'right',
      sortable: true,
      render: (r) => r.sex_ratio.toFixed(0),
    },
    {
      key: 'overall_literacy_rate',
      label: 'Literacy %',
      align: 'right',
      sortable: true,
      render: (r) => formatPercentage(r.overall_literacy_rate),
    },
    {
      key: 'gender_literacy_gap',
      label: 'Gender Gap',
      align: 'right',
      sortable: true,
      render: (r) => `${r.gender_literacy_gap.toFixed(2)} pts`,
    },
  ];

  const handleHeroExplore = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroSearch.trim();
    if (q) {
      navigate(`/explorer?search=${encodeURIComponent(q)}&year=${selectedYear}`);
    } else {
      navigate(`/explorer?year=${selectedYear}`);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton rows={8} variant="cards" />
        <LoadingSkeleton variant="chart" />
      </div>
    );
  }

  if (error || !overview) {
    return <ErrorState message={error || 'No census dataset found.'} onRetry={loadDashboard} />;
  }

  const { kpis, comparison, literacy_methodology, dataset } = overview;

  return (
    <div className="space-y-8">
      {/* A. Hero / Welcome Section */}
      <section className="cl-card border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 sm:rounded-full sm:py-1 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-300">
              <span>CensusLens Explorer</span>
              <span>•</span>
              <span>
                {dataset ? dataset.name : `Census ${selectedYear}`}
              </span>
              {dataset?.created_at && (
                <>
                  <span>•</span>
                  <span>Updated {formatIndianDate(dataset.created_at)}</span>
                </>
              )}
            </div>
            <h1 className="hero-title font-bold tracking-tight text-slate-900 dark:text-white">
              Explore India&apos;s Census Data
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              Discover population patterns, literacy statistics, demographic distributions, and
              regional insights through data-driven analysis.
            </p>
          </div>

          <form
            onSubmit={handleHeroExplore}
            className="flex w-full flex-col gap-2.5 sm:flex-row lg:w-auto lg:min-w-[460px]"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Search state or district to explore"
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                placeholder="Search state or district..."
                className="h-11 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <select
              aria-label="Select census year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Census {y}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 text-sm font-semibold text-white transition hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2"
            >
              <span>Explore Data</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>

      {/* B. Key Statistical Cards (8 KPIs) */}
      <section aria-labelledby="kpi-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="kpi-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
            National Census Summary ({selectedYear})
          </h2>
          {comparison && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Calendar className="h-3.5 w-3.5 text-teal-600" />
              Comparisons calculated against Census {comparison.baseline_year}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Population"
            value={formatStat(kpis.total_population)}
            subValue={
              numberMode === 'full'
                ? `${formatIndianCompact(kpis.total_population)} • Sex Ratio ${kpis.sex_ratio.toFixed(0)}`
                : formatIndianNumber(kpis.total_population)
            }
            description="Enumerated headcount"
            icon={<Users className="h-4 w-4" />}
            deltaText={
              comparison ? `${comparison.population_growth_pct > 0 ? '+' : ''}${comparison.population_growth_pct.toFixed(2)}% vs ${comparison.baseline_year}` : null
            }
            deltaPositive={(comparison?.population_growth_pct ?? 0) >= 0}
          />

          <StatCard
            label="Male Population"
            value={formatStat(kpis.male_population)}
            subValue={`${((kpis.male_population / (kpis.total_population || 1)) * 100).toFixed(2)}% of total`}
            description="Male demographic share"
            icon={<UserCheck className="h-4 w-4" />}
            deltaText={
              comparison?.male_growth_pct !== null && comparison?.male_growth_pct !== undefined
                ? `${comparison.male_growth_pct > 0 ? '+' : ''}${comparison.male_growth_pct.toFixed(2)}%`
                : null
            }
            deltaPositive={(comparison?.male_growth_pct ?? 0) >= 0}
          />

          <StatCard
            label="Female Population"
            value={formatStat(kpis.female_population)}
            subValue={`${((kpis.female_population / (kpis.total_population || 1)) * 100).toFixed(2)}% of total`}
            description="Female demographic share"
            icon={<UserCheck className="h-4 w-4" />}
            deltaText={
              comparison?.female_growth_pct !== null && comparison?.female_growth_pct !== undefined
                ? `${comparison.female_growth_pct > 0 ? '+' : ''}${comparison.female_growth_pct.toFixed(2)}%`
                : null
            }
            deltaPositive={(comparison?.female_growth_pct ?? 0) >= 0}
          />

          <StatCard
            label="Overall Literacy Rate"
            value={formatPercentage(kpis.overall_literacy_rate)}
            subValue={`${formatIndianCompact(kpis.literate_population)} literates (7+)`}
            description="Effective rate (Age 7+)"
            icon={<GraduationCap className="h-4 w-4" />}
            deltaText={
              comparison
                ? `${comparison.overall_literacy_delta >= 0 ? '+' : ''}${comparison.overall_literacy_delta.toFixed(2)} pts`
                : null
            }
            deltaPositive={(comparison?.overall_literacy_delta ?? 0) >= 0}
          />

          <StatCard
            label="Male Literacy Rate"
            value={formatPercentage(kpis.male_literacy_rate)}
            subValue={`${formatIndianCompact(kpis.male_literate)} male literates`}
            description="Male effective rate (7+)"
            icon={<BookOpen className="h-4 w-4" />}
            deltaText={
              comparison
                ? `${comparison.male_literacy_delta >= 0 ? '+' : ''}${comparison.male_literacy_delta.toFixed(2)} pts`
                : null
            }
            deltaPositive={(comparison?.male_literacy_delta ?? 0) >= 0}
          />

          <StatCard
            label="Female Literacy Rate"
            value={formatPercentage(kpis.female_literacy_rate)}
            subValue={`${formatIndianCompact(kpis.female_literate)} female literates`}
            description={`Gap: ${kpis.gender_literacy_gap.toFixed(2)} pts vs male`}
            icon={<BookOpen className="h-4 w-4" />}
            deltaText={
              comparison
                ? `${comparison.female_literacy_delta >= 0 ? '+' : ''}${comparison.female_literacy_delta.toFixed(2)} pts`
                : null
            }
            deltaPositive={(comparison?.female_literacy_delta ?? 0) >= 0}
          />

          <StatCard
            label="States / UTs Analysed"
            value={formatIndianNumber(kpis.states_count)}
            subValue="Full national coverage"
            description="Administrative regions"
            icon={<MapIcon className="h-4 w-4" />}
          />

          <StatCard
            label="Districts Analysed"
            value={formatIndianNumber(kpis.districts_count)}
            subValue={`${formatIndianCompact(kpis.rural_population)} rural • ${formatIndianCompact(kpis.urban_population)} urban`}
            description="Sub-state census units"
            icon={<Database className="h-4 w-4" />}
          />
        </div>
      </section>

      {/* E. Geographical Data Visualization (Prominent Interactive India Map) */}
      <section aria-labelledby="geo-heading" className="cl-card p-4 sm:p-6">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="geo-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Interactive India Geographical Explorer ({selectedYear})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
              Hover over states for live metrics or click any state to drill down into district statistics.
            </p>
          </div>
          <Link
            to="/analysis/geography"
            className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
          >
            Open Full Geographical Analysis &rarr;
          </Link>
        </div>

        <IndiaMap
          states={states}
          selectedState={selectedMapState}
          onSelectState={setSelectedMapState}
          districts={mapDistricts}
          mode={mapMode}
          onModeChange={setMapMode}
        />
      </section>

      {/* C. Population Overview */}
      <section aria-labelledby="pop-heading" className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="pop-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Population Overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
              Top populated states, male vs female demographic split, and state comparison.
            </p>
          </div>
          <a
            href={api.getPopulationExportUrl({ year: selectedYear, search: popSearch })}
            className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5 text-teal-600" />
            Download CSV
          </a>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title="Top 10 Most Populated States"
            subtitle="Male and female population breakdown (in Crores)"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={top10States.map((s) => ({
                    name: s.state.length > 12 ? `${s.state.slice(0, 11)}…` : s.state,
                    fullName: s.state,
                    Male: Number((s.male_population / 1e7).toFixed(2)),
                    Female: Number((s.female_population / 1e7).toFixed(2)),
                  }))}
                  margin={{ top: 10, right: 12, left: 0, bottom: 28 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    height={55}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit=" Cr" width={54} />
                  <Tooltip
                    formatter={(val: number) => [`${val.toFixed(2)} Cr`, '']}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Male" stackId="pop" fill="#0D9488" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Female" stackId="pop" fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <ChartCard
            title="Side-by-Side State Comparison"
            subtitle="Compare population, rural/urban share, and literacy between two states"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Compare State A"
                  value={compareStateA}
                  onChange={(e) => setCompareStateA(e.target.value)}
                  className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {states.map((s) => (
                    <option key={s.state} value={s.state}>
                      {s.state}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-400">vs</span>
                <select
                  aria-label="Compare State B"
                  value={compareStateB}
                  onChange={(e) => setCompareStateB(e.target.value)}
                  className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {states.map((s) => (
                    <option key={s.state} value={s.state}>
                      {s.state}
                    </option>
                  ))}
                </select>
              </div>
            }
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={comparisonStatesData.map((s) => ({
                    name: s.state,
                    'Overall Lit %': s.overall_literacy_rate,
                    'Male Lit %': s.male_literacy_rate,
                    'Female Lit %': s.female_literacy_rate,
                    'Urban %': s.urban_percentage,
                  }))}
                  margin={{ top: 10, right: 12, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} width={46} />
                  <Tooltip formatter={(v: number) => `${v.toFixed(2)}%`} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Overall Lit %" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Male Lit %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Female Lit %" fill="#D97706" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Urban %" fill="#64748B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>

        {/* Population Distribution Table */}
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              State-wise Population Distribution Table
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Filter states in population table"
                value={popSearch}
                onChange={(e) => {
                  setPopSearch(e.target.value);
                  setPopPage(1);
                }}
                placeholder="Filter by state name..."
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <DataTable
            columns={stateTableColumns}
            rows={pagedStates}
            rowKey={(r) => r.state}
            sortBy={popSortBy}
            order={popOrder}
            onSort={handleSort}
            page={popPage}
            totalPages={Math.max(1, Math.ceil(filteredSortedStates.length / popPageSize))}
            totalItems={filteredSortedStates.length}
            onPageChange={setPopPage}
          />
        </div>
      </section>

      {/* D. Literacy Overview */}
      <section aria-labelledby="lit-heading" className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="lit-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Literacy Analytics ({selectedYear})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
              {literacy_methodology.definition}: {literacy_methodology.formula}
            </p>
          </div>
          <Link
            to="/analysis/literacy"
            className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
          >
            Deep Dive Literacy Analysis &rarr;
          </Link>
        </div>

        <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-200">
          <strong>Methodology Note:</strong> Denominator is{' '}
          <span className="font-semibold">{literacy_methodology.denominator_label}</span> ={' '}
          <span className="font-semibold tabular-nums">
            {formatIndianNumber(literacy_methodology.denominator)}
          </span>
          ; Literate Numerator ={' '}
          <span className="font-semibold tabular-nums">
            {formatIndianNumber(literacy_methodology.numerator)}
          </span>{' '}
          ({formatPercentage(kpis.overall_literacy_rate)}).
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title="Top Performing States by Effective Literacy Rate"
            subtitle="Male vs Female literacy comparison across leading states"
          >
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={top12LitStates.map((s) => ({
                    name: s.state.length > 16 ? `${s.state.slice(0, 15)}…` : s.state,
                    fullName: s.state,
                    Male: s.male_literacy_rate,
                    Female: s.female_literacy_rate,
                  }))}
                  margin={{ top: 5, right: 16, left: 8, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <Tooltip
                    formatter={(val: number) => `${val.toFixed(2)}%`}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Male" fill="#0D9488" radius={[0, 3, 3, 0]} barSize={8} />
                  <Bar dataKey="Female" fill="#2563EB" radius={[0, 3, 3, 0]} barSize={8} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          <ChartCard
            title="Highest Gender Literacy Gap States"
            subtitle="Percentage point difference (Male Literacy Rate minus Female Literacy Rate)"
          >
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={[...states]
                    .sort((a, b) => b.gender_literacy_gap - a.gender_literacy_gap)
                    .slice(0, 10)
                    .map((s) => ({
                      name: s.state.length > 16 ? `${s.state.slice(0, 15)}…` : s.state,
                      fullName: s.state,
                      Gap: s.gender_literacy_gap,
                    }))}
                  margin={{ top: 5, right: 16, left: 8, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" unit=" pts" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <Tooltip
                    formatter={(val: number) => [`${val.toFixed(2)} pts`, 'Gender Gap']}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                  />
                  <Bar dataKey="Gap" fill="#D97706" radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>
        </div>

        {/* Top 10 & Bottom 10 Districts by Literacy */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="cl-card p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Top 10 Districts by Literacy Rate
            </h3>
            <div className="space-y-2">
              {topDistricts.map((d, idx) => (
                <div
                  key={`${d.state}-${d.district}`}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
                >
                  <div className="min-w-0">
                    <span className="mr-2 font-bold text-teal-700 dark:text-teal-400">
                      #{idx + 1}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {d.district}
                    </span>{' '}
                    <span className="text-slate-500">({d.state})</span>
                  </div>
                  <span className="ml-2 shrink-0 font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatPercentage(d.overall_literacy_rate)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="cl-card p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Bottom 10 Districts by Literacy Rate
            </h3>
            <div className="space-y-2">
              {bottomDistricts.map((d, idx) => (
                <div
                  key={`${d.state}-${d.district}`}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
                >
                  <div className="min-w-0">
                    <span className="mr-2 font-bold text-amber-600">#{idx + 1}</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {d.district}
                    </span>{' '}
                    <span className="text-slate-500">({d.state})</span>
                  </div>
                  <span className="ml-2 shrink-0 font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {formatPercentage(d.overall_literacy_rate)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* F. Regional Insights */}
      {insights.length > 0 && (
        <section aria-labelledby="insights-heading">
          <h2 id="insights-heading" className="mb-3 text-lg font-bold text-slate-900 dark:text-slate-100">
            Data-Driven Regional Insights ({selectedYear})
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {insights.map((item) => (
              <InsightCard key={item.id} insight={item} />
            ))}
          </div>
        </section>
      )}

      {/* G. Recent Activity (Only displayed if backend records exist) */}
      {activity &&
        (activity.datasets.length > 0 ||
          activity.jobs.length > 0 ||
          activity.reports.length > 0) && (
          <section aria-labelledby="activity-heading" className="space-y-3">
            <h2 id="activity-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Recent Platform Activity
            </h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {activity.datasets.length > 0 && (
                <div className="cl-card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      <Database className="h-3.5 w-3.5 text-teal-600" />
                      Recent Datasets
                    </span>
                    <Link to="/datasets" className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400">
                      Manage
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {activity.datasets.slice(0, 4).map((ds) => (
                      <li
                        key={ds.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60"
                      >
                        <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                          {ds.name}
                        </span>
                        <span className="ml-2 shrink-0 tabular-nums text-slate-500">
                          {ds.census_year} ({ds.row_count} rows)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activity.jobs.length > 0 && (
                <div className="cl-card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      <Cpu className="h-3.5 w-3.5 text-teal-600" />
                      Recent MapReduce Jobs
                    </span>
                    <Link to="/jobs" className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400">
                      View all
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {activity.jobs.slice(0, 4).map((job) => (
                      <li key={job.id}>
                        <Link
                          to={`/jobs/${job.id}`}
                          className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate font-medium text-slate-800 dark:text-slate-100">
                              {job.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {job.job_code} • {formatDurationMs(job.duration_ms)}
                            </div>
                          </div>
                          <JobStatusBadge status={job.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activity.reports.length > 0 && (
                <div className="cl-card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      <FileText className="h-3.5 w-3.5 text-teal-600" />
                      Generated Reports
                    </span>
                    <Link to="/reports" className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400">
                      Open Reports
                    </Link>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {activity.reports.slice(0, 4).map((rep) => (
                      <li
                        key={rep.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60"
                      >
                        <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                          {rep.name}
                        </span>
                        <a
                          href={`/api/reports/${rep.id}/download`}
                          className="ml-2 shrink-0 rounded bg-teal-50 px-2 py-0.5 font-semibold uppercase text-teal-700 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300"
                        >
                          {rep.format}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}
    </div>
  );
}
