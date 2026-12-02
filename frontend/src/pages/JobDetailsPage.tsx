import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { RefreshCw, Terminal } from 'lucide-react';
import { api } from '../api/client';
import { DataTable, type TableColumn } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { JobStatusBadge } from '../components/JobStatusBadge';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { useApp } from '../context/AppContext';
import type { MapReduceJob } from '../types/census';
import { formatDurationMs, formatIndianDateTime, formatIndianNumber } from '../utils/formatters';

type JobTab = 'overview' | 'mapper' | 'reducer' | 'execution' | 'results';

export function JobDetailsPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const { pushToast } = useApp();

  const [job, setJob] = useState<MapReduceJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<JobTab>('overview');

  const loadJob = useCallback(async () => {
    if (!jobId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getJob(Number(jobId));
      setJob(res.job);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load MapReduce job details');
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    loadJob();
  }, [loadJob]);

  const handleRetry = async () => {
    if (!job) return;
    setRetrying(true);
    try {
      const res = await api.retryJob(job.id);
      setJob(res.job);
      pushToast({
        type: 'success',
        title: `Re-ran ${res.job.job_code}`,
        detail: `Completed in ${res.job.duration_ms} ms.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Retry failed',
        detail: err instanceof Error ? err.message : 'Unable to retry job',
      });
    } finally {
      setRetrying(false);
    }
  };

  if (loading) return <LoadingSkeleton variant="table" rows={6} />;
  if (error || !job) return <ErrorState message={error || 'Job not found'} onRetry={loadJob} />;

  const results = job.results || [];
  const resultKeys = results.length > 0 ? Object.keys(results[0]) : [];
  const resultColumns: TableColumn<Record<string, unknown>>[] = resultKeys.map((k) => ({
    key: k,
    label: k.replace(/_/g, ' '),
    align: typeof results[0][k] === 'number' ? 'right' : 'left',
    render: (row) => {
      const val = row[k];
      if (typeof val === 'number') {
        if (k.includes('rate') || k.includes('percentage')) return `${val.toFixed(2)}%`;
        return formatIndianNumber(val);
      }
      return String(val ?? '—');
    },
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={job.name}
        description={`${job.job_code} • ${job.operation_label}`}
        breadcrumbs={[{ label: 'MapReduce Jobs', to: '/jobs' }, { label: job.job_code }]}
        actions={
          <div className="flex items-center gap-2">
            <JobStatusBadge status={job.status} />
            <button
              type="button"
              onClick={handleRetry}
              disabled={retrying}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Re-running...' : 'Re-run / Retry Job'}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Input Records"
          value={formatIndianNumber(job.input_records)}
          description={`Dataset: ${job.dataset_name || `#${job.dataset_id}`}`}
          icon={<Terminal className="h-4 w-4" />}
        />
        <StatCard
          label="Intermediate KV Pairs"
          value={formatIndianNumber(job.intermediate_kv_pairs)}
          description={`Mappers: ${job.mapper_count} • Reducers: ${job.reducer_count}`}
          icon={<Terminal className="h-4 w-4" />}
        />
        <StatCard
          label="Output Records"
          value={formatIndianNumber(job.output_records)}
          description="Reduced output keys"
          icon={<Terminal className="h-4 w-4" />}
        />
        <StatCard
          label="Execution Duration"
          value={formatDurationMs(job.duration_ms)}
          description={`Submitted ${formatIndianDateTime(job.submitted_at)}`}
          icon={<Terminal className="h-4 w-4" />}
        />
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="-mb-px flex flex-wrap gap-2" aria-label="Job detail tabs">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'mapper', label: 'Mapper Logs' },
              { id: 'reducer', label: 'Reducer Logs' },
              { id: 'execution', label: 'Execution Details' },
              { id: 'results', label: `Results (${results.length})` },
            ] as Array<{ id: JobTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`border-b-2 px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === t.id
                  ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'overview' && (
        <div className="cl-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Job Summary</h3>
          <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-slate-500">Job Code</dt>
              <dd className="mt-1 font-mono font-semibold">{job.job_code}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Submitted By</dt>
              <dd className="mt-1 font-semibold">{job.submitted_by}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Completion Time</dt>
              <dd className="mt-1 font-semibold">{formatIndianDateTime(job.completed_at)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Mapper Script</dt>
              <dd className="mt-1 font-mono">{job.mapper_script}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Reducer Script</dt>
              <dd className="mt-1 font-mono">{job.reducer_script}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Parameters</dt>
              <dd className="mt-1 font-mono">{JSON.stringify(job.parameters)}</dd>
            </div>
          </dl>
          {job.error_message && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <strong>Error:</strong> {job.error_message}
            </div>
          )}
        </div>
      )}

      {activeTab === 'mapper' && (
        <div className="cl-card p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
            Mapper Standard Error &amp; Counter Logs
          </h3>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 font-mono text-xs leading-relaxed text-emerald-300">
            {job.mapper_logs || 'No mapper logs recorded.'}
          </pre>
        </div>
      )}

      {activeTab === 'reducer' && (
        <div className="cl-card p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
            Reducer Standard Error &amp; Counter Logs
          </h3>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 font-mono text-xs leading-relaxed text-teal-300">
            {job.reducer_logs || 'No reducer logs recorded.'}
          </pre>
        </div>
      )}

      {activeTab === 'execution' && (
        <div className="cl-card space-y-4 p-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Hadoop Streaming Execution Specification
          </h3>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100">
            {job.execution_command}
          </pre>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Executed locally via deterministic subprocess piping (<code>mapper | sort | reducer</code>) with identical stdin/stdout streaming semantics to Apache Hadoop Streaming.
          </p>
        </div>
      )}

      {activeTab === 'results' && (
        <DataTable
          columns={resultColumns}
          rows={results}
          rowKey={(_, idx) => idx}
          emptyMessage="No reduced output records for this job."
        />
      )}
    </div>
  );
}
