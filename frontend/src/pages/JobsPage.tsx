import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Cpu, Play, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { DataTable, type TableColumn } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { JobStatusBadge } from '../components/JobStatusBadge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import type { DatasetInfo, MapReduceJob, MapReduceOperation } from '../types/census';
import { formatDurationMs, formatIndianDateTime, formatIndianNumber } from '../utils/formatters';

export function JobsPage() {
  const { pushToast } = useApp();
  const navigate = useNavigate();

  const [jobs, setJobs] = useState<MapReduceJob[]>([]);
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [operations, setOperations] = useState<MapReduceOperation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Job submission form state
  const [datasetId, setDatasetId] = useState<number>(0);
  const [operation, setOperation] = useState<string>('population_summary');
  const [jobName, setJobName] = useState('');
  const [paramState, setParamState] = useState('');
  const [paramMinLit, setParamMinLit] = useState('');
  const [paramTopN, setParamTopN] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobsRes, dsRes, opsRes] = await Promise.all([
        api.listJobs(),
        api.listDatasets(),
        api.getJobOperations(),
      ]);
      setJobs(jobsRes.jobs);
      setDatasets(dsRes.datasets);
      setOperations(opsRes.operations);
      if (dsRes.datasets.length > 0) {
        setDatasetId((prev) => prev || dsRes.datasets[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load MapReduce jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!datasetId) return;
    setSubmitting(true);
    try {
      const parameters: Record<string, unknown> = {};
      if (paramState.trim()) parameters.state = paramState.trim();
      if (paramMinLit.trim()) parameters.min_literacy = Number(paramMinLit);
      if (paramTopN.trim()) parameters.top_n = Number(paramTopN);

      const res = await api.submitJob({
        dataset_id: datasetId,
        operation,
        job_name: jobName.trim() || undefined,
        parameters,
      });
      pushToast({
        type: 'success',
        title: `MapReduce Job ${res.job.job_code} Completed`,
        detail: `Processed ${res.job.input_records} input records into ${res.job.output_records} output keys in ${res.job.duration_ms} ms.`,
      });
      setJobName('');
      await loadJobs();
      navigate(`/jobs/${res.job.id}`);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Job submission failed',
        detail: err instanceof Error ? err.message : 'Unable to run MapReduce job',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOp = operations.find((o) => o.id === operation);

  const columns: TableColumn<MapReduceJob>[] = [
    {
      key: 'job_code',
      label: 'Job ID',
      render: (j) => (
        <Link
          to={`/jobs/${j.id}`}
          className="font-mono text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
        >
          {j.job_code}
        </Link>
      ),
    },
    {
      key: 'name',
      label: 'Job Name',
      render: (j) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{j.name}</div>
          <div className="text-[11px] text-slate-500">
            {j.mapper_script} &rarr; {j.reducer_script}
          </div>
        </div>
      ),
    },
    {
      key: 'dataset_name',
      label: 'Dataset',
      render: (j) => <span className="text-xs">{j.dataset_name || `#${j.dataset_id}`}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (j) => <JobStatusBadge status={j.status} />,
    },
    {
      key: 'records',
      label: 'In / Out Records',
      align: 'right',
      render: (j) => `${formatIndianNumber(j.input_records)} / ${formatIndianNumber(j.output_records)}`,
    },
    {
      key: 'duration_ms',
      label: 'Duration',
      align: 'right',
      render: (j) => formatDurationMs(j.duration_ms),
    },
    {
      key: 'submitted_at',
      label: 'Submitted',
      render: (j) => <span className="text-xs">{formatIndianDateTime(j.submitted_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Details',
      align: 'right',
      render: (j) => (
        <Link
          to={`/jobs/${j.id}`}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
        >
          Inspect
          <ArrowRight className="h-3 w-3" />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="MapReduce Job Management"
        description="Submit Python Hadoop-Streaming MapReduce jobs, monitor real execution logs, and inspect reduced outputs."
        breadcrumbs={[{ label: 'MapReduce Jobs' }]}
        actions={
          <button
            type="button"
            onClick={loadJobs}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {/* Job Submission Card */}
      <section className="cl-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Cpu className="h-5 w-5 text-teal-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Submit New MapReduce Job
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="mr-dataset" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Target Dataset
              </label>
              <select
                id="mr-dataset"
                required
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
              <label htmlFor="mr-operation" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                MapReduce Operation
              </label>
              <select
                id="mr-operation"
                value={operation}
                onChange={(e) => setOperation(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {operations.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mr-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Custom Job Name (Optional)
              </label>
              <input
                id="mr-name"
                type="text"
                value={jobName}
                onChange={(e) => setJobName(e.target.value)}
                placeholder="e.g. Q4 Literacy Audit"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {selectedOp && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <span className="font-semibold text-slate-800 dark:text-slate-100">Pipeline:</span>{' '}
              <code>{selectedOp.mapper}</code> &rarr; Shuffle/Sort &rarr;{' '}
              <code>{selectedOp.reducer}</code> — {selectedOp.description}
            </div>
          )}

          {/* Optional Analytical Parameters */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="mr-state" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Filter State (Optional)
              </label>
              <input
                id="mr-state"
                type="text"
                value={paramState}
                onChange={(e) => setParamState(e.target.value)}
                placeholder="e.g. Maharashtra"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="mr-min-lit" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Min Literacy % Threshold (Optional)
              </label>
              <input
                id="mr-min-lit"
                type="number"
                min={0}
                max={100}
                value={paramMinLit}
                onChange={(e) => setParamMinLit(e.target.value)}
                placeholder="e.g. 75"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="mr-topn" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Limit Top N Results (Optional)
              </label>
              <input
                id="mr-topn"
                type="number"
                min={1}
                max={100}
                value={paramTopN}
                onChange={(e) => setParamTopN(e.target.value)}
                placeholder="e.g. 10"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !datasetId}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {submitting ? 'Executing MapReduce Pipeline...' : 'Execute MapReduce Job'}
            </button>
          </div>
        </form>
      </section>

      {/* Job Monitoring Table */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Job Execution History ({jobs.length})
        </h2>
        {loading ? (
          <LoadingSkeleton variant="table" rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadJobs} />
        ) : jobs.length === 0 ? (
          <EmptyState
            title="No MapReduce jobs executed yet"
            description="Select a dataset and operation above to run your first MapReduce aggregation."
          />
        ) : (
          <DataTable
            columns={columns}
            rows={jobs}
            rowKey={(j) => j.id}
            onRowClick={(j) => navigate(`/jobs/${j.id}`)}
          />
        )}
      </section>
    </div>
  );
}
