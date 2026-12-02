import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { DataTable, type TableColumn } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { IndiaMap, type MapMetricMode } from '../components/IndiaMap';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import type { DistrictRecord, StateAggregation } from '../types/census';
import { formatIndianNumber, formatPercentage } from '../utils/formatters';

export function GeographicalAnalysisPage() {
  const { selectedYear } = useApp();
  const [states, setStates] = useState<StateAggregation[]>([]);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [districts, setDistricts] = useState<DistrictRecord[]>([]);
  const [mode, setMode] = useState<MapMetricMode>('total_population');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getGeography({ year: selectedYear, state: selectedState });
      setStates(res.states);
      setDistricts(res.districts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load geographical census data');
    } finally {
      setLoading(false);
    }
  }, [selectedYear, selectedState]);

  useEffect(() => {
    load();
  }, [load]);

  const columns: TableColumn<StateAggregation>[] = [
    {
      key: 'state',
      label: 'State / UT',
      render: (r) => (
        <button
          type="button"
          onClick={() => setSelectedState(r.state)}
          className="font-semibold text-teal-700 hover:underline dark:text-teal-400"
        >
          {r.state}
        </button>
      ),
    },
    { key: 'total_population', label: 'Population', align: 'right', render: (r) => formatIndianNumber(r.total_population) },
    { key: 'overall_literacy_rate', label: 'Literacy %', align: 'right', render: (r) => formatPercentage(r.overall_literacy_rate) },
    { key: 'male_literacy_rate', label: 'Male Lit %', align: 'right', render: (r) => formatPercentage(r.male_literacy_rate) },
    { key: 'female_literacy_rate', label: 'Female Lit %', align: 'right', render: (r) => formatPercentage(r.female_literacy_rate) },
    { key: 'gender_literacy_gap', label: 'Gender Gap', align: 'right', render: (r) => `${r.gender_literacy_gap.toFixed(2)} pts` },
    { key: 'population_density', label: 'Density / km²', align: 'right', render: (r) => formatIndianNumber(r.population_density) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Geographical Analysis (${selectedYear})`}
        description="Interactive state-level India GeoJSON choropleth with synchronized district drill-down."
        breadcrumbs={[{ label: 'Analysis' }, { label: 'Geography' }]}
      />

      {loading ? (
        <LoadingSkeleton variant="chart" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          <div className="cl-card p-4 sm:p-6">
            <IndiaMap
              states={states}
              selectedState={selectedState}
              onSelectState={setSelectedState}
              districts={districts}
              mode={mode}
              onModeChange={setMode}
              heightClass="h-[440px] sm:h-[540px]"
            />
          </div>

          <DataTable columns={columns} rows={states} rowKey={(r) => r.state} />
        </>
      )}
    </div>
  );
}
