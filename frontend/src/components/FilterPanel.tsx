import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';

export interface ExplorerFilters {
  year: number | null;
  state: string;
  district: string;
  search: string;
  minLit: string;
  maxLit: string;
  minPop: string;
  maxPop: string;
  areaType: 'all' | 'rural' | 'urban';
  genderFocus: 'all' | 'male' | 'female';
}

interface FilterPanelProps {
  filters: ExplorerFilters;
  years: number[];
  states: string[];
  districts: string[];
  onChange: (patch: Partial<ExplorerFilters>) => void;
  onReset: () => void;
}

export function FilterPanel({
  filters,
  years,
  states,
  districts,
  onChange,
  onReset,
}: FilterPanelProps) {
  const activeChips: Array<{ label: string; onClear: () => void }> = [];
  if (filters.state) activeChips.push({ label: `State: ${filters.state}`, onClear: () => onChange({ state: '', district: '' }) });
  if (filters.district) activeChips.push({ label: `District: ${filters.district}`, onClear: () => onChange({ district: '' }) });
  if (filters.search) activeChips.push({ label: `Search: "${filters.search}"`, onClear: () => onChange({ search: '' }) });
  if (filters.minLit) activeChips.push({ label: `Min Literacy: ${filters.minLit}%`, onClear: () => onChange({ minLit: '' }) });
  if (filters.maxLit) activeChips.push({ label: `Max Literacy: ${filters.maxLit}%`, onClear: () => onChange({ maxLit: '' }) });
  if (filters.minPop) activeChips.push({ label: `Min Pop: ${Number(filters.minPop).toLocaleString('en-IN')}`, onClear: () => onChange({ minPop: '' }) });
  if (filters.maxPop) activeChips.push({ label: `Max Pop: ${Number(filters.maxPop).toLocaleString('en-IN')}`, onClear: () => onChange({ maxPop: '' }) });
  if (filters.areaType !== 'all') activeChips.push({ label: `Dominance: ${filters.areaType}`, onClear: () => onChange({ areaType: 'all' }) });
  if (filters.genderFocus !== 'all') activeChips.push({ label: `Focus: ${filters.genderFocus}`, onClear: () => onChange({ genderFocus: 'all' }) });

  return (
    <section className="cl-card p-4 sm:p-5" aria-label="Census Data Filters">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <SlidersHorizontal className="h-4 w-4 text-teal-600" />
          <span>Data Exploration Filters</span>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Filters
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="exp-search" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Search State or District
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="exp-search"
              type="text"
              value={filters.search}
              onChange={(e) => onChange({ search: e.target.value })}
              placeholder="e.g. Pune, Kerala..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-year" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Census Year
          </label>
          <select
            id="exp-year"
            value={filters.year ?? ''}
            onChange={(e) => onChange({ year: e.target.value ? Number(e.target.value) : null })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                Census {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="exp-state" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            State / Union Territory
          </label>
          <select
            id="exp-state"
            value={filters.state}
            onChange={(e) => onChange({ state: e.target.value, district: '' })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">All States & UTs ({states.length})</option>
            {states.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="exp-district" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            District
          </label>
          <select
            id="exp-district"
            value={filters.district}
            onChange={(e) => onChange({ district: e.target.value })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">All Districts ({districts.length})</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="exp-min-lit" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Literacy Rate (%) Range
          </label>
          <div className="flex items-center gap-2">
            <input
              id="exp-min-lit"
              type="number"
              min={0}
              max={100}
              step={1}
              value={filters.minLit}
              onChange={(e) => onChange({ minLit: e.target.value })}
              placeholder="Min %"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <span className="text-slate-400">–</span>
            <input
              aria-label="Maximum Literacy Rate"
              type="number"
              min={0}
              max={100}
              step={1}
              value={filters.maxLit}
              onChange={(e) => onChange({ maxLit: e.target.value })}
              placeholder="Max %"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-min-pop" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Population Range
          </label>
          <div className="flex items-center gap-2">
            <input
              id="exp-min-pop"
              type="number"
              min={0}
              value={filters.minPop}
              onChange={(e) => onChange({ minPop: e.target.value })}
              placeholder="Min"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <span className="text-slate-400">–</span>
            <input
              aria-label="Maximum Population"
              type="number"
              min={0}
              value={filters.maxPop}
              onChange={(e) => onChange({ maxPop: e.target.value })}
              placeholder="Max"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-area" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Rural / Urban Composition
          </label>
          <select
            id="exp-area"
            value={filters.areaType}
            onChange={(e) => onChange({ areaType: e.target.value as ExplorerFilters['areaType'] })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="all">All Regions (Rural + Urban)</option>
            <option value="rural">Predominantly Rural (&ge;50%)</option>
            <option value="urban">Predominantly Urban (&gt;50%)</option>
          </select>
        </div>

        <div>
          <label htmlFor="exp-gender" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            Gender Indicator Focus
          </label>
          <select
            id="exp-gender"
            value={filters.genderFocus}
            onChange={(e) => onChange({ genderFocus: e.target.value as ExplorerFilters['genderFocus'] })}
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="all">All Genders (Total)</option>
            <option value="male">Male Population &amp; Literacy</option>
            <option value="female">Female Population &amp; Literacy</option>
          </select>
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="text-xs font-medium text-slate-500">Active filters:</span>
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300"
            >
              {chip.label}
              <X className="h-3 w-3" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
