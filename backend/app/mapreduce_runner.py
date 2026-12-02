"""Real subprocess MapReduce execution engine (Mapper -> Shuffle/Sort -> Reducer)."""
import json
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from .database import get_connection

MAPREDUCE_DIR = Path(__file__).resolve().parent.parent / "mapreduce"

OPERATIONS: Dict[str, Dict[str, str]] = {
    "population_summary": {
        "label": "State-wise Population & Sex Ratio Aggregation",
        "mapper": "population_mapper.py",
        "reducer": "population_reducer.py",
        "description": "Aggregates total, male, female, rural, and urban population across states and computes sex ratio & density.",
    },
    "literacy_analysis": {
        "label": "Effective Literacy Rate Analysis (Age 7+)",
        "mapper": "literacy_mapper.py",
        "reducer": "literacy_reducer.py",
        "description": "Computes official Census 7+ effective literacy rates for total, male, and female populations by state.",
    },
    "gender_gap_analysis": {
        "label": "District & State Gender Literacy Gap Analysis",
        "mapper": "gender_gap_mapper.py",
        "reducer": "gender_gap_reducer.py",
        "description": "Calculates male-female literacy disparities and classifies regions into Low, Moderate, and High gap tiers.",
    },
    "rural_urban_distribution": {
        "label": "Rural vs Urban Demographic Distribution",
        "mapper": "rural_urban_mapper.py",
        "reducer": "rural_urban_reducer.py",
        "description": "Analyzes urbanization shares alongside overall literacy across Indian states and UTs.",
    },
}


def execute_mapreduce_job(
    dataset_id: int,
    operation: str,
    job_name: Optional[str] = None,
    parameters: Optional[Dict[str, Any]] = None,
    submitted_by: str = "Researcher",
    existing_job_id: Optional[int] = None,
) -> Dict[str, Any]:
    if operation not in OPERATIONS:
        raise ValueError(f"Unsupported MapReduce operation: {operation}")

    op_meta = OPERATIONS[operation]
    mapper_path = MAPREDUCE_DIR / op_meta["mapper"]
    reducer_path = MAPREDUCE_DIR / op_meta["reducer"]
    params = parameters or {}

    conn = get_connection()
    try:
        ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        if not ds:
            raise ValueError(f"Dataset {dataset_id} not found")

        submitted_at = datetime.now(timezone.utc).isoformat()
        job_code = f"MR-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        display_name = job_name or f"{op_meta['label']} ({ds['name']})"
        exec_cmd = (
            f"hadoop jar hadoop-streaming.jar "
            f"-mapper \"python {op_meta['mapper']}\" "
            f"-reducer \"python {op_meta['reducer']}\" "
            f"-input {ds['filename']} -output /censuslens/output/{job_code}"
        )

        if existing_job_id is None:
            cur = conn.cursor()
            cur.execute(
                """
                INSERT INTO mapreduce_jobs (
                    job_code, name, dataset_id, operation, parameters_json, status,
                    mapper_script, reducer_script, execution_command, submitted_at, submitted_by
                ) VALUES (?, ?, ?, ?, ?, 'Running', ?, ?, ?, ?, ?)
                """,
                (
                    job_code,
                    display_name,
                    dataset_id,
                    operation,
                    json.dumps(params),
                    op_meta["mapper"],
                    op_meta["reducer"],
                    exec_cmd,
                    submitted_at,
                    submitted_by,
                ),
            )
            job_id = cur.lastrowid
            conn.commit()
        else:
            job_id = existing_job_id
            conn.execute(
                """
                UPDATE mapreduce_jobs
                SET status = 'Running', error_message = NULL, submitted_at = ?, completed_at = NULL
                WHERE id = ?
                """,
                (submitted_at, job_id),
            )
            conn.commit()
    finally:
        conn.close()

    t0 = time.perf_counter()
    csv_path = Path(ds["file_path"])
    if not csv_path.exists():
        _mark_job_failed(job_id, f"Source CSV file not found at {csv_path}", t0)
        return get_job_by_id(job_id)

    try:
        raw_csv = csv_path.read_text(encoding="utf-8-sig")
        input_lines = max(0, len(raw_csv.splitlines()) - 1)

        # Stage 1: MAPPER subprocess
        map_proc = subprocess.run(
            [sys.executable, str(mapper_path)],
            input=raw_csv,
            text=True,
            capture_output=True,
            timeout=60,
            check=False,
        )
        if map_proc.returncode != 0:
            raise RuntimeError(f"Mapper failed: {map_proc.stderr.strip()}")

        mapped_lines = [ln for ln in map_proc.stdout.splitlines() if "\t" in ln]
        intermediate_kv = len(mapped_lines)

        # Stage 2: SHUFFLE & SORT by key (Hadoop Streaming semantics)
        mapped_lines.sort(key=lambda ln: ln.split("\t", 1)[0])
        sorted_payload = "\n".join(mapped_lines) + ("\n" if mapped_lines else "")

        # Stage 3: REDUCER subprocess
        red_proc = subprocess.run(
            [sys.executable, str(reducer_path)],
            input=sorted_payload,
            text=True,
            capture_output=True,
            timeout=60,
            check=False,
        )
        if red_proc.returncode != 0:
            raise RuntimeError(f"Reducer failed: {red_proc.stderr.strip()}")

        results: List[Dict[str, Any]] = []
        for ln in red_proc.stdout.splitlines():
            if "\t" not in ln:
                continue
            _, json_part = ln.split("\t", 1)
            results.append(json.loads(json_part))

        # Apply analytical filter parameters if provided
        state_filter = (params.get("state") or "").strip().lower()
        if state_filter:
            results = [r for r in results if r.get("state", "").lower() == state_filter]
        min_lit = params.get("min_literacy")
        if min_lit is not None and str(min_lit) != "":
            thresh = float(min_lit)
            results = [
                r
                for r in results
                if r.get("overall_literacy_rate", r.get("male_literacy_rate", 100.0)) >= thresh
            ]
        top_n = params.get("top_n")
        if top_n is not None and str(top_n) != "":
            n_val = max(1, int(top_n))
            sort_field = (
                "total_population"
                if "total_population" in (results[0] if results else {})
                else "overall_literacy_rate"
                if "overall_literacy_rate" in (results[0] if results else {})
                else "gender_literacy_gap"
            )
            results = sorted(
                results, key=lambda x: x.get(sort_field, 0), reverse=True
            )[:n_val]

        duration_ms = max(1, int((time.perf_counter() - t0) * 1000))
        completed_at = datetime.now(timezone.utc).isoformat()

        mapper_log_text = (
            f"[{submitted_at}] Starting Map task (splits=1, script={op_meta['mapper']})\n"
            f"[{submitted_at}] Reading CSV input: {ds['filename']} ({input_lines} data records)\n"
            f"{map_proc.stderr.strip()}\n"
            f"[{completed_at}] Shuffle/Sort phase sorted {intermediate_kv} intermediate key-value pairs."
        )
        reducer_log_text = (
            f"[{submitted_at}] Starting Reduce task (partitions=1, script={op_meta['reducer']})\n"
            f"{red_proc.stderr.strip()}\n"
            f"[{completed_at}] Wrote {len(results)} reduced output records in {duration_ms} ms."
        )

        conn = get_connection()
        try:
            conn.execute(
                """
                UPDATE mapreduce_jobs
                SET status = 'Completed',
                    input_records = ?,
                    intermediate_kv_pairs = ?,
                    output_records = ?,
                    mapper_count = 1,
                    reducer_count = 1,
                    mapper_logs = ?,
                    reducer_logs = ?,
                    results_json = ?,
                    completed_at = ?,
                    duration_ms = ?
                WHERE id = ?
                """,
                (
                    input_lines,
                    intermediate_kv,
                    len(results),
                    mapper_log_text,
                    reducer_log_text,
                    json.dumps(results),
                    completed_at,
                    duration_ms,
                    job_id,
                ),
            )
            conn.commit()
        finally:
            conn.close()
    except Exception as exc:
        _mark_job_failed(job_id, str(exc), t0)

    return get_job_by_id(job_id)


def _mark_job_failed(job_id: int, message: str, t0: float) -> None:
    duration_ms = max(1, int((time.perf_counter() - t0) * 1000))
    completed_at = datetime.now(timezone.utc).isoformat()
    conn = get_connection()
    try:
        conn.execute(
            """
            UPDATE mapreduce_jobs
            SET status = 'Failed',
                error_message = ?,
                reducer_logs = ?,
                completed_at = ?,
                duration_ms = ?
            WHERE id = ?
            """,
            (message, f"[ERROR] {message}", completed_at, duration_ms, job_id),
        )
        conn.commit()
    finally:
        conn.close()


def _serialize_job(row: Any, include_results: bool = True) -> Dict[str, Any]:
    data = {
        "id": row["id"],
        "job_code": row["job_code"],
        "name": row["name"],
        "dataset_id": row["dataset_id"],
        "dataset_name": row["dataset_name"] if "dataset_name" in row.keys() else None,
        "operation": row["operation"],
        "operation_label": OPERATIONS.get(row["operation"], {}).get("label", row["operation"]),
        "parameters": json.loads(row["parameters_json"] or "{}"),
        "status": row["status"],
        "mapper_script": row["mapper_script"],
        "reducer_script": row["reducer_script"],
        "input_records": row["input_records"],
        "intermediate_kv_pairs": row["intermediate_kv_pairs"],
        "output_records": row["output_records"],
        "mapper_count": row["mapper_count"],
        "reducer_count": row["reducer_count"],
        "mapper_logs": row["mapper_logs"],
        "reducer_logs": row["reducer_logs"],
        "execution_command": row["execution_command"],
        "error_message": row["error_message"],
        "submitted_at": row["submitted_at"],
        "completed_at": row["completed_at"],
        "duration_ms": row["duration_ms"],
        "submitted_by": row["submitted_by"],
    }
    if include_results:
        data["results"] = json.loads(row["results_json"] or "[]")
    return data


def get_job_by_id(job_id: int) -> Dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT j.*, d.name AS dataset_name
            FROM mapreduce_jobs j
            LEFT JOIN datasets d ON d.id = j.dataset_id
            WHERE j.id = ?
            """,
            (job_id,),
        ).fetchone()
        if not row:
            raise ValueError(f"Job {job_id} not found")
        return _serialize_job(row, include_results=True)
    finally:
        conn.close()


def list_jobs() -> List[Dict[str, Any]]:
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT j.*, d.name AS dataset_name
            FROM mapreduce_jobs j
            LEFT JOIN datasets d ON d.id = j.dataset_id
            ORDER BY j.id DESC
            """
        ).fetchall()
        return [_serialize_job(r, include_results=False) for r in rows]
    finally:
        conn.close()
