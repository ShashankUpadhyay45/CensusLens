import type {
  DatasetInfo,
  DistrictRecord,
  InsightItem,
  MapReduceJob,
  MapReduceOperation,
  OverviewResponse,
  ReportItem,
  SearchResults,
  StateAggregation,
  User,
  ValidationResult,
} from '../types/census';

const TOKEN_KEY = 'censuslens_token';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(init.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      msg = errBody.detail || errBody.message || msg;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

function buildQuery(params: Record<string, string | number | null | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const api = {
  // Meta
  getMeta: () =>
    request<{ years: number[]; datasets: DatasetInfo[] }>('/api/meta'),

  // Auth
  login: (email: string, password: string) =>
    request<{ access_token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (name: string, email: string, password: string) =>
    request<{ access_token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  me: () => request<User>('/api/auth/me'),

  // Analytics
  getOverview: (params: { year?: number | null; dataset_id?: number | null; state?: string | null }) =>
    request<OverviewResponse>(`/api/analytics/overview${buildQuery(params)}`),

  getPopulation: (params: {
    year?: number | null;
    dataset_id?: number | null;
    search?: string;
    sort_by?: string;
    order?: 'asc' | 'desc';
  }) => request<{ states: StateAggregation[] }>(`/api/analytics/population${buildQuery(params)}`),

  getPopulationExportUrl: (params: {
    year?: number | null;
    dataset_id?: number | null;
    search?: string;
  }) => `/api/analytics/population/export${buildQuery(params)}`,

  getLiteracy: (params: { year?: number | null; dataset_id?: number | null; state?: string | null }) =>
    request<{
      states: StateAggregation[];
      top_districts: DistrictRecord[];
      bottom_districts: DistrictRecord[];
    }>(`/api/analytics/literacy${buildQuery(params)}`),

  getGeography: (params: { year?: number | null; dataset_id?: number | null; state?: string | null }) =>
    request<{
      states: StateAggregation[];
      selected_state: string | null;
      districts: DistrictRecord[];
    }>(`/api/analytics/geography${buildQuery(params)}`),

  getInsights: (params: { year?: number | null; dataset_id?: number | null }) =>
    request<{ insights: InsightItem[] }>(`/api/analytics/insights${buildQuery(params)}`),

  queryExplorer: (params: {
    year?: number | null;
    dataset_id?: number | null;
    state?: string;
    district?: string;
    search?: string;
    min_pop?: number | null;
    max_pop?: number | null;
    min_lit?: number | null;
    max_lit?: number | null;
    area_type?: string;
    sort_by?: string;
    order?: 'asc' | 'desc';
    page?: number;
    page_size?: number;
  }) =>
    request<{
      rows: DistrictRecord[];
      total: number;
      page: number;
      page_size: number;
      total_pages: number;
      summary: OverviewResponse['kpis'];
      filter_options: { states: string[]; districts: string[] };
    }>(`/api/analytics/explorer${buildQuery(params)}`),

  globalSearch: (q: string, year?: number | null) =>
    request<SearchResults>(`/api/search${buildQuery({ q, year })}`),

  getActivity: () =>
    request<{
      datasets: Array<{
        id: number;
        name: string;
        census_year: number;
        row_count: number;
        status: string;
        created_at: string;
      }>;
      jobs: Array<{
        id: number;
        job_code: string;
        name: string;
        operation: string;
        status: string;
        duration_ms: number | null;
        output_records: number;
        submitted_at: string;
        completed_at: string | null;
        dataset_name: string | null;
      }>;
      reports: Array<{
        id: number;
        name: string;
        report_type: string;
        census_year: number;
        format: string;
        created_at: string;
      }>;
    }>('/api/activity'),

  // Datasets
  listDatasets: () =>
    request<{ datasets: DatasetInfo[]; canonical_fields: string[] }>('/api/datasets'),

  validateDataset: (file: File, columnMapping?: Record<string, string | null>) => {
    const fd = new FormData();
    fd.append('file', file);
    if (columnMapping) {
      fd.append('column_mapping', JSON.stringify(columnMapping));
    }
    return request<ValidationResult>('/api/datasets/validate', {
      method: 'POST',
      body: fd,
    });
  },

  uploadDatasetWithProgress: (
    file: File,
    name: string,
    censusYear: number,
    columnMapping: Record<string, string | null>,
    onProgress: (pct: number) => void
  ): Promise<{ dataset: DatasetInfo; validation: ValidationResult }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/datasets/upload');
      const token = getAuthToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.detail || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading dataset'));

      const fd = new FormData();
      fd.append('file', file);
      fd.append('name', name);
      fd.append('census_year', String(censusYear));
      fd.append('column_mapping', JSON.stringify(columnMapping));
      xhr.send(fd);
    });
  },

  previewDataset: (id: number, page = 1, pageSize = 25, search = '') =>
    request<{
      dataset_id: number;
      name: string;
      rows: DistrictRecord[];
      total: number;
      page: number;
      page_size: number;
      total_pages: number;
    }>(`/api/datasets/${id}/preview${buildQuery({ page, page_size: pageSize, search })}`),

  deleteDataset: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/datasets/${id}`, {
      method: 'DELETE',
    }),

  // MapReduce Jobs
  getJobOperations: () =>
    request<{ operations: MapReduceOperation[] }>('/api/jobs/operations'),
  listJobs: () => request<{ jobs: MapReduceJob[] }>('/api/jobs'),
  getJob: (id: number) => request<{ job: MapReduceJob }>(`/api/jobs/${id}`),
  submitJob: (payload: {
    dataset_id: number;
    operation: string;
    job_name?: string;
    parameters?: Record<string, unknown>;
  }) =>
    request<{ job: MapReduceJob }>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  retryJob: (id: number) =>
    request<{ job: MapReduceJob }>(`/api/jobs/${id}/retry`, { method: 'POST' }),

  // Reports
  listReports: () => request<{ reports: ReportItem[] }>('/api/reports'),
  generateReport: (payload: {
    name?: string;
    report_type: string;
    dataset_id?: number | null;
    census_year: number;
    format: 'pdf' | 'csv';
  }) =>
    request<{ report: ReportItem }>('/api/reports/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteReport: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/reports/${id}`, {
      method: 'DELETE',
    }),
};
