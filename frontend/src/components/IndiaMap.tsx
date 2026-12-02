import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GeoJSON, MapContainer, useMap } from 'react-leaflet';
import type { Layer, PathOptions } from 'leaflet';
import L from 'leaflet';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import type { DistrictRecord, StateAggregation } from '../types/census';
import { formatIndianCompact, formatIndianNumber, formatPercentage } from '../utils/formatters';

export type MapMetricMode =
  | 'total_population'
  | 'overall_literacy_rate'
  | 'male_literacy_rate'
  | 'female_literacy_rate'
  | 'gender_literacy_gap';

interface GeoFeatureProps {
  state_name?: string;
  ST_NM?: string;
  raw_name?: string;
  type?: string;
}

interface GeoCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: GeoFeatureProps;
    geometry: GeoJSON.Geometry;
  }>;
  metadata?: {
    source?: string;
    features?: number;
    license?: string;
  };
}

// Fallback bounds for India (6.75N–37.09N, 68.09E–97.42E) prior to async GeoJSON load
const INDIA_FALLBACK_BOUNDS: L.LatLngTuple[] = [
  [6.75, 68.09],
  [37.09, 97.42],
];

const MODE_CONFIG: Record<
  MapMetricMode,
  { label: string; bins: number[]; colors: string[]; unit: 'number' | 'percent' | 'pts' }
> = {
  total_population: {
    label: 'Total Population',
    bins: [0, 5_000_000, 20_000_000, 50_000_000, 80_000_000, 120_000_000],
    colors: ['#CCFBF1', '#99F6E4', '#5EEAD4', '#2DD4BF', '#0D9488', '#0F766E'],
    unit: 'number',
  },
  overall_literacy_rate: {
    label: 'Literacy Rate',
    bins: [0, 65, 72, 78, 84, 90],
    colors: ['#FEF3C7', '#FDE68A', '#99F6E4', '#5EEAD4', '#0D9488', '#0F766E'],
    unit: 'percent',
  },
  male_literacy_rate: {
    label: 'Male Literacy Rate',
    bins: [0, 74, 80, 85, 89, 93],
    colors: ['#DBEAFE', '#93C5FD', '#60A5FA', '#2563EB', '#0D9488', '#0F766E'],
    unit: 'percent',
  },
  female_literacy_rate: {
    label: 'Female Literacy Rate',
    bins: [0, 55, 65, 73, 80, 88],
    colors: ['#FEE2E2', '#FDE68A', '#A7F3D0', '#5EEAD4', '#0D9488', '#0F766E'],
    unit: 'percent',
  },
  gender_literacy_gap: {
    label: 'Gender Literacy Gap',
    bins: [0, 6, 10, 14, 18, 22],
    colors: ['#CCFBF1', '#5EEAD4', '#FDE68A', '#F59E0B', '#EA580C', '#DC2626'],
    unit: 'pts',
  },
};

function getColorForValue(val: number | undefined, mode: MapMetricMode): string {
  if (val === undefined) return '#E2E8F0';
  const { bins, colors } = MODE_CONFIG[mode];
  for (let i = bins.length - 1; i >= 0; i--) {
    if (val >= bins[i]) return colors[i];
  }
  return colors[0];
}

function normalizeStateKey(name: string): string {
  const n = name.trim().toLowerCase();
  const aliases: Record<string, string> = {
    'andaman and nicobar': 'andaman & nicobar islands',
    'andaman & nicobar': 'andaman & nicobar islands',
    delhi: 'nct of delhi',
    'jammu and kashmir': 'jammu & kashmir',
    orissa: 'odisha',
    uttaranchal: 'uttarakhand',
    'dadra and nagar haveli': 'dadra & nagar haveli',
    'daman and diu': 'daman & diu',
  };
  return aliases[n] || n;
}

interface MatchedStateInfo {
  record: StateAggregation;
  note?: string;
  selectKey: string;
}

function resolveStateRecord(
  geoStateName: string,
  lookup: Map<string, StateAggregation>
): MatchedStateInfo | null {
  const key = normalizeStateKey(geoStateName);
  const direct = lookup.get(key);
  if (direct) {
    return { record: direct, selectKey: direct.state };
  }

  // Handle post-2014 / post-2019 boundary splits when viewing 2001/2011 Census datasets
  if (key === 'telangana') {
    const ap = lookup.get('andhra pradesh');
    if (ap) {
      return {
        record: ap,
        note: 'Part of undivided Andhra Pradesh in this Census year',
        selectKey: ap.state,
      };
    }
  }
  if (key === 'ladakh') {
    const jk = lookup.get('jammu & kashmir');
    if (jk) {
      return {
        record: jk,
        note: 'Included in Jammu & Kashmir in this Census year',
        selectKey: jk.state,
      };
    }
  }
  if (key === 'dadra and nagar haveli and daman and diu') {
    const dnh = lookup.get('dadra & nagar haveli');
    const dd = lookup.get('daman & diu');
    if (dnh && dd) {
      const totalPop = dnh.total_population + dd.total_population;
      const malePop = dnh.male_population + dd.male_population;
      const femalePop = dnh.female_population + dd.female_population;
      const pop7 = dnh.population_7_plus + dd.population_7_plus;
      const litPop = dnh.literate_population + dd.literate_population;
      const maleLit = dnh.male_literate + dd.male_literate;
      const femaleLit = dnh.female_literate + dd.female_literate;
      const overallLit = pop7 > 0 ? Number(((litPop / pop7) * 100).toFixed(2)) : 0;
      const avgMaleLit = Number(((dnh.male_literacy_rate + dd.male_literacy_rate) / 2).toFixed(2));
      const avgFemaleLit = Number(((dnh.female_literacy_rate + dd.female_literacy_rate) / 2).toFixed(2));
      return {
        record: {
          ...dnh,
          state: 'Dadra & Nagar Haveli and Daman & Diu',
          total_population: totalPop,
          male_population: malePop,
          female_population: femalePop,
          rural_population: dnh.rural_population + dd.rural_population,
          urban_population: dnh.urban_population + dd.urban_population,
          population_7_plus: pop7,
          literate_population: litPop,
          male_literate: maleLit,
          female_literate: femaleLit,
          overall_literacy_rate: overallLit,
          male_literacy_rate: avgMaleLit,
          female_literacy_rate: avgFemaleLit,
          gender_literacy_gap: Number((avgMaleLit - avgFemaleLit).toFixed(2)),
          district_count: dnh.district_count + dd.district_count,
        },
        note: 'Combined Dadra & Nagar Haveli + Daman & Diu',
        selectKey: dnh.state,
      };
    }
    if (dnh || dd) {
      const only = (dnh || dd)!;
      return { record: only, selectKey: only.state };
    }
  }
  return null;
}

function getBoundsPadding(width: number): { topLeft: L.PointExpression; bottomRight: L.PointExpression } {
  if (width < 480) {
    return { topLeft: [10, 10], bottomRight: [44, 62] };
  }
  return { topLeft: [18, 16], bottomRight: [54, 66] };
}

function MapController({
  indiaBounds,
  resetSignal,
  containerRef,
}: {
  indiaBounds: L.LatLngBounds;
  resetSignal: number;
  containerRef: React.RefObject<HTMLDivElement>;
}) {
  const map = useMap();
  const userInteractedRef = useRef(false);

  const fitCompleteIndia = useCallback(() => {
    const el = containerRef.current;
    const width = el?.clientWidth || 600;
    const { topLeft, bottomRight } = getBoundsPadding(width);
    map.invalidateSize({ animate: false });
    map.fitBounds(indiaBounds, {
      paddingTopLeft: topLeft,
      paddingBottomRight: bottomRight,
      animate: false,
    });
  }, [map, indiaBounds, containerRef]);

  useEffect(() => {
    const onInteraction = () => {
      userInteractedRef.current = true;
    };
    map.on('zoomstart', onInteraction);
    map.on('dragstart', onInteraction);
    return () => {
      map.off('zoomstart', onInteraction);
      map.off('dragstart', onInteraction);
    };
  }, [map]);

  // Fit whenever GeoJSON bounds change or Reset is clicked
  useEffect(() => {
    userInteractedRef.current = false;
    fitCompleteIndia();
  }, [fitCompleteIndia, resetSignal]);

  // Re-fit on container resize if user hasn't manually zoomed/panned
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      if (!userInteractedRef.current) {
        const { topLeft, bottomRight } = getBoundsPadding(el.clientWidth);
        map.fitBounds(indiaBounds, {
          paddingTopLeft: topLeft,
          paddingBottomRight: bottomRight,
          animate: false,
        });
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [map, containerRef, indiaBounds]);

  return null;
}

function CustomZoomControls({ onReset }: { onReset: () => void }) {
  const map = useMap();
  return (
    <div className="absolute right-2.5 top-2.5 z-[400] flex flex-col gap-1.5 sm:right-3 sm:top-3">
      <button
        type="button"
        onClick={() => map.zoomIn()}
        aria-label="Zoom in map"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => map.zoomOut()}
        aria-label="Zoom out map"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
      >
        <Minus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onReset}
        aria-label="Reset map view"
        title="Reset map view"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface IndiaMapProps {
  states: StateAggregation[];
  selectedState: string | null;
  onSelectState: (stateName: string | null) => void;
  districts?: DistrictRecord[];
  mode: MapMetricMode;
  onModeChange: (mode: MapMetricMode) => void;
  heightClass?: string;
}

export function IndiaMap({
  states,
  selectedState,
  onSelectState,
  districts = [],
  mode,
  onModeChange,
  heightClass = 'h-[430px] sm:h-[490px] lg:h-[540px]',
}: IndiaMapProps) {
  const [geoData, setGeoData] = useState<GeoCollection | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/geo/india_states.geojson')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: GeoCollection) => {
        if (!cancelled) {
          if (!data || !Array.isArray(data.features) || data.features.length === 0) {
            setGeoError('Geographical boundary file contains no features.');
          } else {
            setGeoData(data);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGeoError(
            'Geographical boundary GeoJSON (/geo/india_states.geojson) is unavailable. Showing statistical table view instead.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const indiaBounds = useMemo(() => {
    if (!geoData) return L.latLngBounds(INDIA_FALLBACK_BOUNDS);
    try {
      const b = L.geoJSON(geoData as unknown as GeoJSON.GeoJsonObject).getBounds();
      return b.isValid() ? b : L.latLngBounds(INDIA_FALLBACK_BOUNDS);
    } catch {
      return L.latLngBounds(INDIA_FALLBACK_BOUNDS);
    }
  }, [geoData]);

  const stateLookup = useMemo(() => {
    const map = new Map<string, StateAggregation>();
    states.forEach((s) => {
      map.set(normalizeStateKey(s.state), s);
    });
    return map;
  }, [states]);

  const activeStateObj = useMemo(() => {
    if (!selectedState) return null;
    return stateLookup.get(normalizeStateKey(selectedState)) || null;
  }, [selectedState, stateLookup]);

  const styleFeature = useCallback(
    (feature?: GeoJSON.Feature): PathOptions => {
      const props = (feature?.properties || {}) as GeoFeatureProps;
      const stName = props.state_name || props.ST_NM || props.raw_name || '';
      const matched = resolveStateRecord(stName, stateLookup);
      const isSelected =
        selectedState &&
        (normalizeStateKey(selectedState) === normalizeStateKey(stName) ||
          (matched && normalizeStateKey(selectedState) === normalizeStateKey(matched.selectKey)));
      const val = matched ? matched.record[mode] : undefined;
      const isSmallUT =
        stName === 'Lakshadweep' ||
        stName === 'Chandigarh' ||
        stName === 'Puducherry' ||
        stName === 'NCT of Delhi';

      return {
        fillColor: getColorForValue(val, mode),
        weight: isSelected ? 2.2 : isSmallUT ? 1.4 : 0.9,
        opacity: 1,
        color: isSelected ? '#0F172A' : '#FFFFFF',
        fillOpacity: isSelected ? 0.94 : 0.85,
      };
    },
    [stateLookup, mode, selectedState]
  );

  const onEachFeature = useCallback(
    (feature: GeoJSON.Feature, layer: Layer) => {
      const props = (feature.properties || {}) as GeoFeatureProps;
      const stName = props.state_name || props.ST_NM || props.raw_name || 'Unknown';
      const matched = resolveStateRecord(stName, stateLookup);
      const record = matched?.record;

      const tooltipHtml = record
        ? `<div style="min-width:175px;">
            <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${stName}</div>
            ${
              matched?.note
                ? `<div style="font-size:11px;color:#99F6E4;margin-bottom:4px;">${matched.note}</div>`
                : ''
            }
            <div>Population: <strong>${formatIndianNumber(record.total_population)}</strong> (${formatIndianCompact(record.total_population)})</div>
            <div>Literacy Rate: <strong>${formatPercentage(record.overall_literacy_rate)}</strong></div>
            <div>Male / Female: ${formatPercentage(record.male_literacy_rate)} / ${formatPercentage(record.female_literacy_rate)}</div>
            <div>Gender Gap: ${record.gender_literacy_gap.toFixed(2)} pts</div>
          </div>`
        : `<div><strong>${stName}</strong><br/>No census record in active filter</div>`;

      layer.bindTooltip(tooltipHtml, {
        sticky: true,
        direction: 'top',
        className: 'census-map-tooltip',
      });

      layer.on({
        mouseover: (e) => {
          const target = e.target as L.Path;
          target.setStyle({ weight: 2, color: '#0F766E', fillOpacity: 0.94 });
        },
        mouseout: (e) => {
          const target = e.target as L.Path;
          const isSelected =
            selectedState &&
            (normalizeStateKey(selectedState) === normalizeStateKey(stName) ||
              (matched && normalizeStateKey(selectedState) === normalizeStateKey(matched.selectKey)));
          target.setStyle({
            weight: isSelected ? 2.2 : 0.9,
            color: isSelected ? '#0F172A' : '#FFFFFF',
            fillOpacity: isSelected ? 0.94 : 0.85,
          });
        },
        click: () => {
          const targetName = matched?.selectKey || stName;
          onSelectState(
            selectedState && normalizeStateKey(selectedState) === normalizeStateKey(targetName)
              ? null
              : targetName
          );
        },
      });
    },
    [stateLookup, selectedState, onSelectState]
  );

  const legendCfg = MODE_CONFIG[mode];

  return (
    <div className="space-y-4">
      {/* Mode selector bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Map visualization metric">
          {(Object.keys(MODE_CONFIG) as MapMetricMode[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => onModeChange(key)}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-teal-600 ${
                mode === key
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {MODE_CONFIG[key].label}
            </button>
          ))}
        </div>

        {selectedState && (
          <button
            type="button"
            onClick={() => onSelectState(null)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Clear Selection ({selectedState})
          </button>
        )}
      </div>

      {/* Map + Selected State Drill-Down */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {geoError ? (
            <div className="cl-card flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{geoError}</p>
            </div>
          ) : (
            <div
              ref={containerRef}
              className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-900 ${heightClass}`}
            >
              <MapContainer
                bounds={INDIA_FALLBACK_BOUNDS}
                zoomSnap={0.1}
                zoomDelta={0.5}
                minZoom={3}
                maxZoom={8}
                zoomControl={false}
                attributionControl={false}
                scrollWheelZoom={false}
                className="h-full w-full"
              >
                {geoData && (
                  <GeoJSON
                    key={`${mode}-${selectedState || 'none'}-${states.length}`}
                    data={geoData as unknown as GeoJSON.GeoJsonObject}
                    style={styleFeature}
                    onEachFeature={onEachFeature}
                  />
                )}
                <MapController
                  indiaBounds={indiaBounds}
                  resetSignal={resetSignal}
                  containerRef={containerRef}
                />
                <CustomZoomControls
                  onReset={() => {
                    onSelectState(null);
                    setResetSignal((n) => n + 1);
                  }}
                />
              </MapContainer>

              {/* Color Legend */}
              <div className="absolute bottom-2.5 left-2.5 z-[400] max-w-[calc(100%-5rem)] rounded-lg border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur sm:bottom-3 sm:left-3 sm:p-2.5 dark:border-slate-700 dark:bg-slate-900/95">
                <div className="mb-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {legendCfg.label}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] tabular-nums text-slate-600 dark:text-slate-300">
                  {legendCfg.bins.map((b, i) => {
                    const label =
                      legendCfg.unit === 'number'
                        ? b === 0
                          ? '<50L'
                          : formatIndianCompact(b).replace('.00', '')
                        : legendCfg.unit === 'percent'
                        ? `${b}%+`
                        : `${b}+`;
                    return (
                      <div key={b} className="flex items-center gap-1">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-300 dark:border-slate-600 sm:h-3 sm:w-3"
                          style={{ backgroundColor: legendCfg.colors[i] }}
                        />
                        <span>{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Clean source attribution pill */}
              <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-[400] hidden rounded bg-white/85 px-2 py-0.5 text-[10px] text-slate-500 sm:block dark:bg-slate-900/85 dark:text-slate-400">
                India State Boundaries (36 States/UTs)
              </div>
            </div>
          )}
        </div>

        {/* Side State & District Drill-Down Panel */}
        <div className="cl-card flex flex-col justify-between p-4">
          {activeStateObj ? (
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                  Selected State / UT
                </div>
                <h4 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {activeStateObj.state}
                </h4>
                <p className="text-xs text-slate-500">
                  {activeStateObj.district_count} districts analysed
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
                  <dt className="text-slate-500 dark:text-slate-400">Population</dt>
                  <dd className="mt-1 font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatIndianNumber(activeStateObj.total_population)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
                  <dt className="text-slate-500 dark:text-slate-400">Literacy Rate</dt>
                  <dd className="mt-1 font-bold tabular-nums text-teal-700 dark:text-teal-400">
                    {formatPercentage(activeStateObj.overall_literacy_rate)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
                  <dt className="text-slate-500 dark:text-slate-400">Male / Female Lit.</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatPercentage(activeStateObj.male_literacy_rate)} /{' '}
                    {formatPercentage(activeStateObj.female_literacy_rate)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/70">
                  <dt className="text-slate-500 dark:text-slate-400">Gender Gap</dt>
                  <dd className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {activeStateObj.gender_literacy_gap.toFixed(2)} pts
                  </dd>
                </div>
              </dl>

              <div>
                <h5 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  District Drill-Down ({districts.length})
                </h5>
                {districts.length === 0 ? (
                  <p className="text-xs text-slate-500">No district records available.</p>
                ) : (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {districts.map((d) => (
                      <div
                        key={d.district}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-2 text-xs dark:border-slate-800"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800 dark:text-slate-100">
                            {d.district}
                          </div>
                          <div className="text-[11px] tabular-nums text-slate-500">
                            Pop: {formatIndianCompact(d.total_population)}
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-semibold text-teal-700 dark:text-teal-400">
                            {formatPercentage(d.overall_literacy_rate)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Gap {d.gender_literacy_gap.toFixed(1)} pts
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  State-wise Quick Index
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Click any state on the map or choose from the list below to inspect its district breakdown.
                </p>
                <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {states.slice(0, 18).map((s) => (
                    <button
                      key={s.state}
                      type="button"
                      onClick={() => onSelectState(s.state)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-2.5 py-2 text-left text-xs transition hover:border-teal-200 hover:bg-teal-50/50 dark:border-slate-800 dark:hover:bg-slate-800"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {s.state}
                      </span>
                      <span className="ml-2 shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                        {mode === 'total_population'
                          ? formatIndianCompact(s.total_population)
                          : mode === 'gender_literacy_gap'
                          ? `${s.gender_literacy_gap.toFixed(2)} pts`
                          : formatPercentage(s[mode])}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-3 text-[11px] text-slate-400">
                Tip: Scroll or use +/- controls to inspect smaller states and Union Territories.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
