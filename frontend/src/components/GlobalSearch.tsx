import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, Calendar, Loader2, MapPin, Search, X } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { SearchResults } from '../types/census';
import { formatIndianCompact, formatPercentage } from '../utils/formatters';

export function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const { selectedYear, setSelectedYear } = useApp();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.globalSearch(trimmed, selectedYear);
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, selectedYear]);

  const hasMatches =
    results &&
    (results.states.length > 0 ||
      results.districts.length > 0 ||
      results.years.length > 0 ||
      results.indicators.length > 0);

  const handleSelect = (path: string) => {
    setOpen(false);
    setQuery('');
    navigate(path);
  };

  return (
    <div ref={containerRef} className={`relative w-full ${compact ? '' : 'max-w-md'}`}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          aria-label="Search states, districts, census years, or indicators"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder="Search states, districts, years, indicators..."
          className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults(null);
            }}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && query.trim() !== '' && (
        <div className="cl-card absolute left-0 right-0 top-11 z-50 max-h-96 overflow-y-auto p-2 shadow-xl">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              Searching Census records...
            </div>
          ) : !hasMatches ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching states, districts, or indicators for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="space-y-2">
              {results.states.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    States &amp; Union Territories
                  </div>
                  {results.states.map((st) => (
                    <button
                      key={`${st.state}-${st.year}`}
                      type="button"
                      onClick={() =>
                        handleSelect(`/explorer?state=${encodeURIComponent(st.state)}&year=${st.year}`)
                      }
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                        <MapPin className="h-3.5 w-3.5 text-teal-600" />
                        {st.state}
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {formatIndianCompact(st.total_population)} • {formatPercentage(st.overall_literacy_rate)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.districts.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Districts
                  </div>
                  {results.districts.map((d) => (
                    <button
                      key={`${d.state}-${d.district}-${d.year}`}
                      type="button"
                      onClick={() =>
                        handleSelect(
                          `/explorer?state=${encodeURIComponent(d.state)}&district=${encodeURIComponent(d.district)}&year=${d.year}`
                        )
                      }
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {d.district}{' '}
                        <span className="font-normal text-slate-500">({d.state})</span>
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {formatIndianCompact(d.total_population)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.years.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Census Years
                  </div>
                  {results.years.map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => {
                        setSelectedYear(y);
                        handleSelect('/');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      <Calendar className="h-3.5 w-3.5 text-teal-600" />
                      Switch to Census {y}
                    </button>
                  ))}
                </div>
              )}

              {results.indicators.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Indicators &amp; Views
                  </div>
                  {results.indicators.map((ind) => (
                    <button
                      key={ind.name}
                      type="button"
                      onClick={() => handleSelect(ind.route)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                        <BarChart3 className="h-3.5 w-3.5 text-teal-600" />
                        {ind.name}
                      </span>
                      <span className="text-[11px] text-slate-500">{ind.category}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
