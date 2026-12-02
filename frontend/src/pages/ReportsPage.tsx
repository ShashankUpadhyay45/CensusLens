import React, { useCallback, useEffect, useState } from 'react';
import { FilePlus2 } from 'lucide-react';
import { api } from '../api/client';
import { ConfirmationDialog } from '../components/ConfirmationDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { ReportCard } from '../components/ReportCard';
import { useApp } from '../context/AppContext';
import type { DatasetInfo, ReportItem } from '../types/census';

export function ReportsPage() {
  const { pushToast, selectedYear } = useApp();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reportName, setReportName] = useState('');
  const [reportType, setReportType] = useState('summary');
  const [datasetId, setDatasetId] = useState<number | ''>('');
  const [format, setFormat] = useState<'pdf' | 'csv'>('pdf');
  const [generating, setGenerating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ReportItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [repRes, dsRes] = await Promise.all([api.listReports(), api.listDatasets()]);
      setReports(repRes.reports);
      setDatasets(dsRes.datasets);
      if (dsRes.datasets.length > 0) {
        setDatasetId((prev) => {
          if (prev !== '') return prev;
          const match = dsRes.datasets.find((d) => d.census_year === selectedYear);
          return (match || dsRes.datasets[0]).id;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const chosenDs = datasets.find((d) => d.id === Number(datasetId));
      const res = await api.generateReport({
        name: reportName.trim() || undefined,
        report_type: reportType,
        dataset_id: datasetId ? Number(datasetId) : null,
        census_year: chosenDs ? chosenDs.census_year : selectedYear,
        format,
      });
      pushToast({
        type: 'success',
        title: 'Report generated',
        detail: `${res.report.name} (${res.report.format.toUpperCase()}) is ready to download.`,
      });
      setReportName('');
      await load();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Report generation failed',
        detail: err instanceof Error ? err.message : 'Unable to generate report',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteReport(deleteTarget.id);
      pushToast({ type: 'success', title: 'Report deleted' });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        detail: err instanceof Error ? err.message : 'Unable to delete report',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Exports"
        description="Generate official Indian-formatted PDF and CSV analytical reports from processed Census datasets."
        breadcrumbs={[{ label: 'Reports' }]}
      />

      {/* Generate Report Form */}
      <section className="cl-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <FilePlus2 className="h-5 w-5 text-teal-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Generate New Report
          </h2>
        </div>

        <form onSubmit={handleGenerate} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label htmlFor="rep-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Report Title (Optional)
            </label>
            <input
              id="rep-name"
              type="text"
              value={reportName}
              onChange={(e) => setReportName(e.target.value)}
              placeholder="e.g. State Literacy Benchmark Report"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="rep-ds" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Source Dataset
            </label>
            <select
              id="rep-ds"
              value={datasetId}
              onChange={(e) => setDatasetId(Number(e.target.value))}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name} ({ds.census_year})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-type" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Report Type
            </label>
            <select
              id="rep-type"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="summary">Comprehensive Summary</option>
              <option value="population">Population Distribution</option>
              <option value="literacy">Literacy Analysis</option>
              <option value="gender_gap">Gender Gap Analysis</option>
            </select>
          </div>

          <div>
            <label htmlFor="rep-format" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Export Format
            </label>
            <div className="flex gap-2">
              <select
                id="rep-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as 'pdf' | 'csv')}
                className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="pdf">PDF</option>
                <option value="csv">CSV</option>
              </select>
              <button
                type="submit"
                disabled={generating}
                className="h-10 rounded-lg bg-teal-600 px-4 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                {generating ? 'Building...' : 'Generate'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Reports Grid */}
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No reports generated yet"
          description="Use the form above to generate a downloadable PDF or CSV report from real processed census data."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reports.map((rep) => (
            <ReportCard key={rep.id} report={rep} onDelete={setDeleteTarget} />
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete Generated Report?"
        description={`Remove "${deleteTarget?.name}" from the reports repository?`}
        confirmLabel="Delete Report"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
