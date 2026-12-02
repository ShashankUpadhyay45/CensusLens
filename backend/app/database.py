"""SQLite database setup and connection management for CensusLens."""
import os
import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "censuslens.db"


def get_db_path() -> str:
    return os.environ.get("CENSUSLENS_DB_PATH", str(DEFAULT_DB_PATH))


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'analyst',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS datasets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                filename TEXT NOT NULL,
                file_path TEXT NOT NULL,
                census_year INTEGER NOT NULL,
                row_count INTEGER NOT NULL DEFAULT 0,
                state_count INTEGER NOT NULL DEFAULT 0,
                district_count INTEGER NOT NULL DEFAULT 0,
                file_size_bytes INTEGER NOT NULL DEFAULT 0,
                missing_values_count INTEGER NOT NULL DEFAULT 0,
                duplicate_count INTEGER NOT NULL DEFAULT 0,
                columns_json TEXT NOT NULL DEFAULT '[]',
                column_mapping_json TEXT NOT NULL DEFAULT '{}',
                status TEXT NOT NULL DEFAULT 'ready',
                is_default INTEGER NOT NULL DEFAULT 0,
                uploaded_by TEXT DEFAULT 'System',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS census_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_id INTEGER NOT NULL,
                state TEXT NOT NULL,
                district TEXT NOT NULL,
                year INTEGER NOT NULL,
                total_population INTEGER NOT NULL,
                male_population INTEGER NOT NULL,
                female_population INTEGER NOT NULL,
                rural_population INTEGER NOT NULL,
                urban_population INTEGER NOT NULL,
                male_0_6 INTEGER NOT NULL,
                female_0_6 INTEGER NOT NULL,
                literate_population INTEGER NOT NULL,
                male_literate INTEGER NOT NULL,
                female_literate INTEGER NOT NULL,
                area_sq_km REAL NOT NULL DEFAULT 0,
                overall_literacy_rate REAL NOT NULL DEFAULT 0,
                male_literacy_rate REAL NOT NULL DEFAULT 0,
                female_literacy_rate REAL NOT NULL DEFAULT 0,
                gender_literacy_gap REAL NOT NULL DEFAULT 0,
                FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_census_year ON census_records(year);
            CREATE INDEX IF NOT EXISTS idx_census_state ON census_records(state);
            CREATE INDEX IF NOT EXISTS idx_census_dataset ON census_records(dataset_id);

            CREATE TABLE IF NOT EXISTS mapreduce_jobs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_code TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                dataset_id INTEGER NOT NULL,
                operation TEXT NOT NULL,
                parameters_json TEXT NOT NULL DEFAULT '{}',
                status TEXT NOT NULL DEFAULT 'Pending',
                mapper_script TEXT NOT NULL,
                reducer_script TEXT NOT NULL,
                input_records INTEGER NOT NULL DEFAULT 0,
                intermediate_kv_pairs INTEGER NOT NULL DEFAULT 0,
                output_records INTEGER NOT NULL DEFAULT 0,
                mapper_count INTEGER NOT NULL DEFAULT 1,
                reducer_count INTEGER NOT NULL DEFAULT 1,
                mapper_logs TEXT NOT NULL DEFAULT '',
                reducer_logs TEXT NOT NULL DEFAULT '',
                execution_command TEXT NOT NULL DEFAULT '',
                error_message TEXT DEFAULT NULL,
                results_json TEXT NOT NULL DEFAULT '[]',
                submitted_at TEXT NOT NULL,
                completed_at TEXT DEFAULT NULL,
                duration_ms INTEGER DEFAULT NULL,
                submitted_by TEXT DEFAULT 'Researcher',
                FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                report_type TEXT NOT NULL,
                dataset_id INTEGER NOT NULL,
                census_year INTEGER NOT NULL,
                format TEXT NOT NULL,
                file_path TEXT NOT NULL,
                summary_json TEXT NOT NULL DEFAULT '{}',
                created_by TEXT DEFAULT 'Researcher',
                created_at TEXT NOT NULL,
                FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE
            );
            """
        )
        conn.commit()
    finally:
        conn.close()
