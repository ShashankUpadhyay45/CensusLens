import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { ValidationResult } from '../types/census';
import { formatFileSize, formatIndianNumber } from '../utils/formatters';

type UploadState = 'idle' | 'validating' | 'ready' | 'uploading' | 'successful' | 'failed';

export function DatasetUploader({ onUploaded }: { onUploaded: () => void }) {
  const { pushToast, refreshMeta } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragOver, setDragOver] = useState(false);
  const [state, setState] = useState<UploadState>('idle');
  const [file, setFile] = useState<File | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [censusYear, setCensusYear] = useState<number>(2011);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileSelected = async (chosen: File) => {
    setFile(chosen);
    setDatasetName(chosen.name.replace(/\.csv$/i, ''));
    setState('validating');
    setErrorMsg(null);
    setUploadProgress(0);
    try {
      const res = await api.validateDataset(chosen);
      setValidation(res);
      setMapping(res.suggested_mapping || {});
      if (res.detected_years && res.detected_years.length > 0) {
        setCensusYear(res.detected_years[0]);
      }
      if (!res.valid) {
        setState('ready');
        setErrorMsg(res.error || 'Please verify column mappings before uploading.');
      } else {
        setState('ready');
      }
    } catch (err) {
      setState('failed');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to validate CSV file.');
    }
  };

  const handleRevalidate = async (nextMapping: Record<string, string | null>) => {
    setMapping(nextMapping);
    if (!file) return;
    try {
      const res = await api.validateDataset(file, nextMapping);
      setValidation(res);
      setErrorMsg(res.valid ? null : res.error);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Validation check failed.');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setState('uploading');
    setErrorMsg(null);
    setUploadProgress(0);

    try {
      await api.uploadDatasetWithProgress(
        file,
        datasetName.trim() || file.name,
        censusYear,
        mapping,
        (pct) => setUploadProgress(pct)
      );
      setState('successful');
      pushToast({
        type: 'success',
        title: 'Dataset uploaded & indexed',
        detail: `${datasetName} is ready for MapReduce jobs.`,
      });
      await refreshMeta();
      onUploaded();
    } catch (err) {
      setState('failed');
      const msg = err instanceof Error ? err.message : 'Dataset upload failed';
      setErrorMsg(msg);
      pushToast({ type: 'error', title: 'Upload failed', detail: msg });
    }
  };

  const resetForm = () => {
    setState('idle');
    setFile(null);
    setValidation(null);
    setMapping({});
    setUploadProgress(0);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <section className="cl-card p-5 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Upload Census Dataset (CSV)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Drag and drop a CSV file to validate headers, missing values, duplicates, and column mapping.
          </p>
        </div>
        <a
          href="/api/datasets/sample"
          className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <Download className="h-3.5 w-3.5 text-teal-600" />
          Download Sample CSV
        </a>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFileSelected(f);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
          dragOver
            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30'
            : 'border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40'
        }`}
      >
        <UploadCloud className="mb-2 h-8 w-8 text-teal-600" />
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
          Drop your Census CSV file here, or browse from disk
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Required fields: State, Total_Population, Male_Population, Female_Population
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          aria-label="Browse local CSV file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFileSelected(f);
          }}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 min-h-[38px] rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600"
        >
          Browse Local File
        </button>
      </div>

      {/* Status indicators */}
      {state === 'validating' && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
          <Loader2 className="h-4 w-4 animate-spin" />
          Validating CSV structure, headers, missing cells, and duplicate records...
        </div>
      )}

      {state === 'uploading' && (
        <div className="mt-4 space-y-2 rounded-lg border border-teal-200 bg-teal-50 p-3 dark:border-teal-900/50 dark:bg-teal-950/40">
          <div className="flex items-center justify-between text-xs font-semibold text-teal-900 dark:text-teal-200">
            <span>Uploading &amp; ingesting dataset into SQLite...</span>
            <span className="tabular-nums">{uploadProgress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-teal-200 dark:bg-teal-900">
            <div
              className="h-full bg-teal-600 transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {state === 'successful' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            Dataset successfully validated, ingested, and ready for MapReduce execution.
          </span>
          <button
            type="button"
            onClick={resetForm}
            className="font-semibold underline"
          >
            Upload another file
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Validation summary, Column Mapping, and Preview */}
      {validation && file && state !== 'successful' && (
        <form onSubmit={handleUpload} className="mt-6 space-y-5 border-t border-slate-200 pt-5 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">File</div>
              <div className="mt-0.5 flex items-center gap-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                {file.name}
              </div>
              <div className="text-[11px] text-slate-400">{formatFileSize(validation.file_size_bytes)}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Total Rows</div>
              <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatIndianNumber(validation.row_count)}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">States / Districts</div>
              <div className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {validation.state_count} / {validation.district_count}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Missing Values</div>
              <div
                className={`mt-0.5 text-sm font-bold tabular-nums ${
                  validation.missing_values_count > 0 ? 'text-amber-600' : 'text-emerald-600'
                }`}
              >
                {validation.missing_values_count}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <div className="text-[11px] text-slate-500">Duplicate Keys</div>
              <div
                className={`mt-0.5 text-sm font-bold tabular-nums ${
                  validation.duplicate_count > 0 ? 'text-amber-600' : 'text-emerald-600'
                }`}
              >
                {validation.duplicate_count}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ds-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Dataset Display Name
              </label>
              <input
                id="ds-name"
                type="text"
                required
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="ds-year" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Census Year
              </label>
              <input
                id="ds-year"
                type="number"
                required
                min={1951}
                max={2050}
                value={censusYear}
                onChange={(e) => setCensusYear(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Column Mapping */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Column Mapping
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {validation.canonical_fields.map((field) => (
                <div key={field} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <label
                    htmlFor={`map-${field}`}
                    className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {field.replace(/_/g, ' ')}
                  </label>
                  <select
                    id={`map-${field}`}
                    value={mapping[field] || ''}
                    onChange={(e) =>
                      handleRevalidate({ ...mapping, [field]: e.target.value || null })
                    }
                    className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">-- Unmapped --</option>
                    {validation.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Raw Preview */}
          {validation.preview_rows.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                CSV Validation Preview (First {Math.min(10, validation.preview_rows.length)} rows)
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      {validation.headers.slice(0, 8).map((h) => (
                        <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold text-slate-600 dark:text-slate-300">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {validation.preview_rows.slice(0, 10).map((row, idx) => (
                      <tr key={idx}>
                        {validation.headers.slice(0, 8).map((h) => (
                          <td key={h} className="whitespace-nowrap px-3 py-1.5 text-slate-700 dark:text-slate-300">
                            {row[h] || '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!validation.valid || state === 'uploading'}
              className="min-h-[40px] rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Confirm &amp; Upload Dataset
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
