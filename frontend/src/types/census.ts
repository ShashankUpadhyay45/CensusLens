export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface DatasetInfo {
  id: number;
  name: string;
  filename: string;
  census_year: number;
  row_count: number;
  state_count: number;
  district_count: number;
  file_size_bytes: number;
  missing_values_count: number;
  duplicate_count: number;
  columns: string[];
  column_mapping: Record<string, string | null>;
  status: string;
  is_default: number;
  uploaded_by: string;
  created_at: string;
}

export interface OverviewKPIs {
  total_population: number;
  male_population: number;
  female_population: number;
  rural_population: number;
  urban_population: number;
  literate_population: number;
  male_literate: number;
  female_literate: number;
  population_7_plus: number;
  overall_literacy_rate: number;
  male_literacy_rate: number;
  female_literacy_rate: number;
  gender_literacy_gap: number;
  sex_ratio: number;
  rural_percentage: number;
  urban_percentage: number;
  states_count: number;
  districts_count: number;
  record_count: number;
  area_sq_km: number;
}

export interface OverviewComparison {
  baseline_year: number;
  population_growth_pct: number;
  male_growth_pct: number | null;
  female_growth_pct: number | null;
  overall_literacy_delta: number;
  male_literacy_delta: number;
  female_literacy_delta: number;
}

export interface OverviewResponse {
  year: number | null;
  dataset: {
    id: number;
    name: string;
    census_year: number;
    created_at: string;
    row_count: number;
  } | null;
  kpis: OverviewKPIs;
  comparison: OverviewComparison | null;
  literacy_methodology: {
    definition: string;
    formula: string;
    denominator_label: string;
    numerator: number;
    denominator: number;
  };
}

export interface StateAggregation {
  state: string;
  total_population: number;
  male_population: number;
  female_population: number;
  rural_population: number;
  urban_population: number;
  literate_population: number;
  male_literate: number;
  female_literate: number;
  population_7_plus: number;
  overall_literacy_rate: number;
  male_literacy_rate: number;
  female_literacy_rate: number;
  gender_literacy_gap: number;
  sex_ratio: number;
  rural_percentage: number;
  urban_percentage: number;
  population_density: number;
  area_sq_km: number;
  district_count: number;
}

export interface DistrictRecord {
  id?: number;
  dataset_id?: number;
  state: string;
  district: string;
  year: number;
  total_population: number;
  male_population: number;
  female_population: number;
  rural_population: number;
  urban_population: number;
  literate_population: number;
  male_literate?: number;
  female_literate?: number;
  area_sq_km?: number;
  overall_literacy_rate: number;
  male_literacy_rate: number;
  female_literacy_rate: number;
  gender_literacy_gap: number;
}

export interface InsightItem {
  id: string;
  title: string;
  region: string;
  metric_value: number;
  metric_type: 'number' | 'percent' | 'percent_points' | 'split';
  detail: string;
  rural_population?: number;
  urban_population?: number;
  rural_percentage?: number;
  urban_percentage?: number;
}

export interface MapReduceOperation {
  id: string;
  label: string;
  mapper: string;
  reducer: string;
  description: string;
}

export interface MapReduceJob {
  id: number;
  job_code: string;
  name: string;
  dataset_id: number;
  dataset_name: string | null;
  operation: string;
  operation_label: string;
  parameters: Record<string, unknown>;
  status: 'Pending' | 'Running' | 'Completed' | 'Failed';
  mapper_script: string;
  reducer_script: string;
  input_records: number;
  intermediate_kv_pairs: number;
  output_records: number;
  mapper_count: number;
  reducer_count: number;
  mapper_logs: string;
  reducer_logs: string;
  execution_command: string;
  error_message: string | null;
  submitted_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  submitted_by: string;
  results?: Array<Record<string, unknown>>;
}

export interface ReportItem {
  id: number;
  name: string;
  report_type: string;
  dataset_id: number;
  dataset_name: string | null;
  census_year: number;
  format: 'pdf' | 'csv';
  summary: Record<string, unknown>;
  created_by: string;
  created_at: string;
}

export interface ValidationResult {
  valid: boolean;
  error: string | null;
  headers: string[];
  suggested_mapping: Record<string, string | null>;
  row_count: number;
  state_count: number;
  district_count: number;
  detected_years: number[];
  missing_values_count: number;
  duplicate_count: number;
  preview_rows: Array<Record<string, string>>;
  filename: string;
  file_size_bytes: number;
  canonical_fields: string[];
}

export interface SearchResults {
  states: Array<{
    state: string;
    year: number;
    total_population: number;
    overall_literacy_rate: number;
  }>;
  districts: Array<{
    district: string;
    state: string;
    year: number;
    total_population: number;
    overall_literacy_rate: number;
  }>;
  years: number[];
  indicators: Array<{
    name: string;
    category: string;
    route: string;
  }>;
}
