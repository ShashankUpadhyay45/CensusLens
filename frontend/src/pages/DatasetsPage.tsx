import { useCallback, useEffect, useState } from 'react';
import { Eye, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { ConfirmationDialog } from '../components/ConfirmationDialog';
import { DataTable, type TableColumn } from '../components/DataTable';
import { DatasetUploader } from '../components/DatasetUploader';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import type { DatasetInfo, DistrictRecord } from '../types/census';
import {
  formatFileSize,
  formatIndianDateTime,
  formatIndianNumber,
  formatPercentage,
} from '../utils/formatters';

export function DatasetsPage() {
  const { pushToast, refreshMeta } = useApp();
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [previewDataset, setPreviewDataset] = useState<DatasetInfo | null>(null);
  const [previewRows, setPreviewRows] = useState<DistrictRecord[]>([]);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewTotalPages, setPreviewTotalPages] = useState(1);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DatasetInfo | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDatasets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listDatasets();
      setDatasets(res.datasets);
      if (res.datasets.length > 0) {
        setPreviewDataset((prev) => prev ?? res.datasets[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load datasets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDatasets();
  }, [loadDatasets]);

  useEffect(() => {
    if (!previewDataset) return;
    setPreviewLoading(true);
    api
      .previewDataset(previewDataset.id, previewPage, 15, previewSearch)
      .then((res) => {
        setPreviewRows(res.rows);
        setPreviewTotalPages(res.total_pages);
        setPreviewTotal(res.total);
      })
      .catch(() => setPreviewRows([]))
      .finally(() => setPreviewLoading(false));
  }, [previewDataset, previewPage, previewSearch]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDataset(deleteTarget.id);
      pushToast({
        type: 'success',
        title: 'Dataset deleted',
        detail: `${deleteTarget.name} was removed.`,
      });
      if (previewDataset?.id === deleteTarget.id) {
        setPreviewDataset(null);
      }
      setDeleteTarget(null);
      await refreshMeta();
      await loadDatasets();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        detail: err instanceof Error ? err.message : 'Unable to delete dataset',
      });
    } finally {
      setDeleting(false);
    }
  };

  const previewColumns: TableColumn<DistrictRecord>[] = [
    { key: 'state', label: 'State', render: (r) => <span className="font-medium">{r.state}</span> },
    { key: 'district', label: 'District', render: (r) => r.district },
    { key: 'year', label: 'Year', align: 'center', render: (r) => r.year },
    {
      key: 'total_population',
      label: 'Population',
      align: 'right',
      render: (r) => formatIndianNumber(r.total_population),
    },
    {
      key: 'male_population',
      label: 'Male',
      align: 'right',
      render: (r) => formatIndianNumber(r.male_population),
    },
    {
      key: 'female_population',
      label: 'Female',
      align: 'right',
      render: (r) => formatIndianNumber(r.female_population),
    },
    {
      key: 'overall_literacy_rate',
      label: 'Literacy %',
      align: 'right',
      render: (r) => formatPercentage(r.overall_literacy_rate),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dataset Management"
        description="Upload, validate, map columns, preview paginated records, and manage Census CSV datasets."
        breadcrumbs={[{ label: 'Datasets' }]}
      />

      <DatasetUploader onUploaded={loadDatasets} />

      {loading ? (
        <LoadingSkeleton variant="table" rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDatasets} />
      ) : datasets.length === 0 ? (
        <EmptyState
          title="No census datasets found"
          description="Upload a Census CSV dataset above or download the sample CSV template to get started."
        />
      ) : (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Dataset Repository ({datasets.length})
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {datasets.map((ds) => (
              <article
                key={ds.id}
                className={`cl-card flex flex-col justify-between p-4 sm:p-5 ${
                  previewDataset?.id === ds.id ? 'ring-2 ring-teal-600/40' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                        Census {ds.census_year}
                      </span>
                      <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                        {ds.name}
                      </h3>
                      <p className="text-xs text-slate-500">{ds.filename}</p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                      {ds.status}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                      <dt className="text-[11px] text-slate-500">Rows</dt>
                      <dd className="font-semibold tabular-nums">{formatIndianNumber(ds.row_count)}</dd>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                      <dt className="text-[11px] text-slate-500">States / Dist.</dt>
                      <dd className="font-semibold tabular-nums">
                        {ds.state_count} / {ds.district_count}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                      <dt className="text-[11px] text-slate-500">Missing / Dup.</dt>
                      <dd className="font-semibold tabular-nums">
                        {ds.missing_values_count} / {ds.duplicate_count}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                      <dt className="text-[11px] text-slate-500">Size</dt>
                      <dd className="font-semibold tabular-nums">{formatFileSize(ds.file_size_bytes)}</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-[11px] text-slate-500">
                    Uploaded by {ds.uploaded_by} • {formatIndianDateTime(ds.created_at)}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDataset(ds);
                      setPreviewPage(1);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Eye className="h-3.5 w-3.5 text-teal-600" />
                    Preview Rows
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ds)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Paginated Dataset Preview */}
      {previewDataset && (
        <section className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Dataset Preview: {previewDataset.name}
              </h2>
              <p className="text-xs text-slate-500">
                Server-paginated preview supporting large Census CSV datasets.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Filter preview rows"
                value={previewSearch}
                onChange={(e) => {
                  setPreviewSearch(e.target.value);
                  setPreviewPage(1);
                }}
                placeholder="Search state or district..."
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {previewLoading ? (
            <LoadingSkeleton variant="table" rows={6} />
          ) : (
            <DataTable
              columns={previewColumns}
              rows={previewRows}
              rowKey={(r, i) => `${r.state}-${r.district}-${i}`}
              page={previewPage}
              totalPages={previewTotalPages}
              totalItems={previewTotal}
              onPageChange={setPreviewPage}
            />
          )}
        </section>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete Census Dataset?"
        description={`Are you sure you want to permanently remove "${deleteTarget?.name}" and its ${deleteTarget?.row_count ?? 0} processed census records? Associated MapReduce job histories for this dataset will also be deleted.`}
        confirmLabel="Delete Dataset"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
