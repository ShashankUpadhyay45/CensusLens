"""Dataset management, validation, upload, preview, and sample download routes."""
import json
import re
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, PlainTextResponse

from ..auth import get_optional_user
from ..database import BASE_DIR, get_connection
from ..ingest import CANONICAL_FIELDS, normalize_and_ingest_csv, validate_csv_content

router = APIRouter(prefix="/api/datasets", tags=["Datasets"])

UPLOAD_DIR = BASE_DIR / "uploads"
SAMPLE_CSV_PATH = BASE_DIR / "data" / "india_census_2011.csv"
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB


def _sanitize_filename(raw_name: str) -> str:
    leaf = Path(raw_name.replace("\\", "/")).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", leaf).lstrip(".")
    return cleaned or "dataset.csv"


@router.get("")
def list_datasets():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM datasets ORDER BY census_year DESC, id DESC"
        ).fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["columns"] = json.loads(d.pop("columns_json") or "[]")
            d["column_mapping"] = json.loads(d.pop("column_mapping_json") or "{}")
            items.append(d)
        return {"datasets": items, "canonical_fields": CANONICAL_FIELDS}
    finally:
        conn.close()


@router.get("/sample")
def download_sample_dataset():
    if SAMPLE_CSV_PATH.exists():
        return FileResponse(
            path=str(SAMPLE_CSV_PATH),
            filename="censuslens_sample_india_2011.csv",
            media_type="text/csv",
        )
    header = ",".join(CANONICAL_FIELDS)
    sample_row = "Maharashtra,Pune,2011,9429408,4924105,4505303,3678226,5751182,591100,520100,7171723,3940000,3231723,15643"
    return PlainTextResponse(
        content=f"{header}\n{sample_row}\n",
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="censuslens_sample_template.csv"'},
    )


@router.post("/validate")
async def validate_dataset(
    file: UploadFile = File(...),
    column_mapping: Optional[str] = Form(default=None),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only CSV (.csv) files are supported.",
        )
    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="CSV file exceeds maximum allowed size of 50 MB.",
        )
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1")

    parsed_mapping = None
    if column_mapping:
        try:
            parsed_mapping = json.loads(column_mapping)
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid column_mapping JSON.")

    result = validate_csv_content(text, parsed_mapping)
    return {
        **result,
        "filename": file.filename,
        "file_size_bytes": len(raw_bytes),
        "canonical_fields": CANONICAL_FIELDS,
    }


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(...),
    name: Optional[str] = Form(default=None),
    census_year: int = Form(default=2011),
    column_mapping: Optional[str] = Form(default=None),
    current_user: Optional[dict] = Depends(get_optional_user),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only CSV (.csv) files are supported.",
        )

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = f"{uuid.uuid4().hex[:8]}_{_sanitize_filename(file.filename)}"
    dest_path = UPLOAD_DIR / safe_name

    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="CSV file exceeds maximum allowed size of 50 MB.",
        )
    dest_path.write_bytes(raw_bytes)

    parsed_mapping = None
    if column_mapping:
        try:
            parsed_mapping = json.loads(column_mapping)
        except json.JSONDecodeError:
            dest_path.unlink(missing_ok=True)
            raise HTTPException(status_code=400, detail="Invalid column_mapping JSON.")

    display_name = (name or Path(file.filename).stem).strip()
    uploader = current_user["name"] if current_user else "Researcher"

    try:
        dataset_id, validation = normalize_and_ingest_csv(
            file_path=dest_path,
            name=display_name,
            census_year=census_year,
            uploaded_by=uploader,
            custom_mapping=parsed_mapping,
            is_default=False,
        )
    except ValueError as exc:
        dest_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc))

    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        ds = dict(row)
        ds["columns"] = json.loads(ds.pop("columns_json") or "[]")
        ds["column_mapping"] = json.loads(ds.pop("column_mapping_json") or "{}")
        return {"dataset": ds, "validation": validation}
    finally:
        conn.close()


@router.get("/{dataset_id}/preview")
def preview_dataset(
    dataset_id: int,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=100),
    search: Optional[str] = Query(None),
):
    conn = get_connection()
    try:
        ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        if not ds:
            raise HTTPException(status_code=404, detail="Dataset not found")

        where = "dataset_id = ?"
        params = [dataset_id]
        if search and search.strip():
            like = f"%{search.strip()}%"
            where += " AND (LOWER(state) LIKE LOWER(?) OR LOWER(district) LIKE LOWER(?))"
            params.extend([like, like])

        total = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM census_records WHERE {where}", params
        ).fetchone()["cnt"]
        offset = (page - 1) * page_size
        rows = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT state, district, year, total_population, male_population,
                       female_population, rural_population, urban_population,
                       literate_population, overall_literacy_rate, male_literacy_rate,
                       female_literacy_rate, gender_literacy_gap
                FROM census_records
                WHERE {where}
                ORDER BY total_population DESC
                LIMIT ? OFFSET ?
                """,
                [*params, page_size, offset],
            ).fetchall()
        ]
        return {
            "dataset_id": dataset_id,
            "name": ds["name"],
            "rows": rows,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": max(1, (total + page_size - 1) // page_size),
        }
    finally:
        conn.close()


@router.delete("/{dataset_id}")
def delete_dataset(dataset_id: int):
    conn = get_connection()
    try:
        ds = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        if not ds:
            raise HTTPException(status_code=404, detail="Dataset not found")
        file_path = Path(ds["file_path"])
        report_files = [
            Path(r["file_path"])
            for r in conn.execute(
                "SELECT file_path FROM reports WHERE dataset_id = ?", (dataset_id,)
            ).fetchall()
        ]
        conn.execute("DELETE FROM datasets WHERE id = ?", (dataset_id,))
        conn.commit()
        if ds["is_default"] == 0 and file_path.exists() and UPLOAD_DIR in file_path.parents:
            file_path.unlink(missing_ok=True)
        for rf in report_files:
            rf.unlink(missing_ok=True)
        return {"deleted": True, "id": dataset_id}
    finally:
        conn.close()
