"""Reports generation and CSV/PDF download routes."""
import csv
import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..analytics import get_overview, get_state_aggregations
from ..auth import get_optional_user
from ..database import BASE_DIR, get_connection
from ..pdf_writer import format_indian_number, write_census_pdf

router = APIRouter(prefix="/api/reports", tags=["Reports"])
REPORTS_DIR = BASE_DIR / "reports"
IST = ZoneInfo("Asia/Kolkata")


class GenerateReportRequest(BaseModel):
    name: Optional[str] = None
    report_type: str = "summary"  # summary | population | literacy | gender_gap
    dataset_id: Optional[int] = None
    census_year: int = 2011
    format: str = "pdf"  # pdf | csv


@router.get("")
def list_reports():
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT r.*, d.name AS dataset_name
            FROM reports r
            LEFT JOIN datasets d ON d.id = r.dataset_id
            ORDER BY r.id DESC
            """
        ).fetchall()
        items = []
        for r in rows:
            d = dict(r)
            d["summary"] = json.loads(d.pop("summary_json") or "{}")
            items.append(d)
        return {"reports": items}
    finally:
        conn.close()


@router.post("/generate", status_code=status.HTTP_201_CREATED)
def generate_report(
    payload: GenerateReportRequest,
    current_user: Optional[dict] = Depends(get_optional_user),
):
    if payload.format not in ("pdf", "csv"):
        raise HTTPException(status_code=400, detail="Supported formats: pdf, csv")
    if payload.report_type not in ("summary", "population", "literacy", "gender_gap"):
        raise HTTPException(status_code=400, detail="Invalid report_type")

    conn = get_connection()
    try:
        if payload.dataset_id is not None:
            ds = conn.execute(
                "SELECT * FROM datasets WHERE id = ?", (payload.dataset_id,)
            ).fetchone()
        else:
            ds = conn.execute(
                "SELECT * FROM datasets WHERE census_year = ? ORDER BY id DESC LIMIT 1",
                (payload.census_year,),
            ).fetchone()
        if not ds:
            raise HTTPException(status_code=404, detail="Target census dataset not found")

        dataset_id = ds["id"]
        census_year = ds["census_year"]
    finally:
        conn.close()

    overview = get_overview(year=census_year, dataset_id=dataset_id)
    kpis = overview["kpis"]
    states = get_state_aggregations(
        year=census_year,
        dataset_id=dataset_id,
        sort_by=(
            "overall_literacy_rate"
            if payload.report_type == "literacy"
            else "gender_literacy_gap"
            if payload.report_type == "gender_gap"
            else "total_population"
        ),
        order="desc",
    )

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    report_titles = {
        "summary": f"India Census {census_year} Comprehensive Analytical Report",
        "population": f"India Census {census_year} State-wise Population Distribution",
        "literacy": f"India Census {census_year} Effective Literacy Rate Report",
        "gender_gap": f"India Census {census_year} Gender Literacy Disparity Report",
    }
    report_name = (payload.name or report_titles[payload.report_type]).strip()
    file_id = uuid.uuid4().hex[:8]
    ext = payload.format
    out_path = REPORTS_DIR / f"censuslens_{payload.report_type}_{census_year}_{file_id}.{ext}"

    now_utc = datetime.now(timezone.utc)
    ist_str = now_utc.astimezone(IST).strftime("%d %b %Y, %I:%M %p IST")
    creator = current_user["name"] if current_user else "Researcher"

    if ext == "csv":
        with out_path.open("w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(
                [
                    "State",
                    "Census_Year",
                    "Total_Population",
                    "Male_Population",
                    "Female_Population",
                    "Rural_Population",
                    "Urban_Population",
                    "Sex_Ratio",
                    "Overall_Literacy_Rate_Pct",
                    "Male_Literacy_Rate_Pct",
                    "Female_Literacy_Rate_Pct",
                    "Gender_Literacy_Gap_Pts",
                    "Districts",
                ]
            )
            for s in states:
                w.writerow(
                    [
                        s["state"],
                        census_year,
                        s["total_population"],
                        s["male_population"],
                        s["female_population"],
                        s["rural_population"],
                        s["urban_population"],
                        s["sex_ratio"],
                        s["overall_literacy_rate"],
                        s["male_literacy_rate"],
                        s["female_literacy_rate"],
                        s["gender_literacy_gap"],
                        s["district_count"],
                    ]
                )
    else:
        summary_kpis = [
            ("Total Population", format_indian_number(kpis["total_population"])),
            ("Male Population", format_indian_number(kpis["male_population"])),
            ("Female Population", format_indian_number(kpis["female_population"])),
            ("Overall Literacy (7+)", f"{kpis['overall_literacy_rate']:.2f}%"),
            ("Male / Female Lit.", f"{kpis['male_literacy_rate']:.2f}% / {kpis['female_literacy_rate']:.2f}%"),
            ("States / Districts", f"{kpis['states_count']} / {kpis['districts_count']}"),
        ]
        headers = ["State / UT", "Population", "Male Pop.", "Female Pop.", "Lit. %", "M Lit %", "F Lit %", "Gap"]
        col_widths = [125, 82, 74, 74, 42, 42, 42, 34]
        rows = [
            [
                s["state"],
                format_indian_number(s["total_population"]),
                format_indian_number(s["male_population"]),
                format_indian_number(s["female_population"]),
                f"{s['overall_literacy_rate']:.2f}%",
                f"{s['male_literacy_rate']:.2f}%",
                f"{s['female_literacy_rate']:.2f}%",
                f"{s['gender_literacy_gap']:.2f}",
            ]
            for s in states
        ]
        write_census_pdf(
            output_path=out_path,
            title=report_name,
            subtitle=f"Dataset: {ds['name']} | Census Year: {census_year} | Generated: {ist_str}",
            metadata_lines=[
                f"Prepared by: {creator} | States/UTs: {kpis['states_count']} | Districts: {kpis['districts_count']}",
                "Literacy Definition: Effective Literacy Rate = (Literates Aged 7+ / Population Aged 7+) x 100",
            ],
            summary_kpis=summary_kpis,
            table_headers=headers,
            table_rows=rows,
            col_widths=col_widths,
            source_attribution=f"Source: {ds['name']} (Census of India) processed via CensusLens MapReduce Engine",
        )

    summary_meta = {
        "total_population": kpis["total_population"],
        "overall_literacy_rate": kpis["overall_literacy_rate"],
        "states_count": kpis["states_count"],
        "districts_count": kpis["districts_count"],
    }

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO reports (
                name, report_type, dataset_id, census_year, format, file_path, summary_json, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                report_name,
                payload.report_type,
                dataset_id,
                census_year,
                ext,
                str(out_path),
                json.dumps(summary_meta),
                creator,
                now_utc.isoformat(),
            ),
        )
        rep_id = cur.lastrowid
        conn.commit()
        row = conn.execute(
            """
            SELECT r.*, d.name AS dataset_name
            FROM reports r
            LEFT JOIN datasets d ON d.id = r.dataset_id
            WHERE r.id = ?
            """,
            (rep_id,),
        ).fetchone()
        rep = dict(row)
        rep["summary"] = json.loads(rep.pop("summary_json") or "{}")
        return {"report": rep}
    finally:
        conn.close()


@router.get("/{report_id}/download")
def download_report(report_id: int):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Report not found")
        file_path = Path(row["file_path"])
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="Report file missing on disk")
        media_type = "application/pdf" if row["format"] == "pdf" else "text/csv"
        clean_stem = re.sub(r"[^A-Za-z0-9._-]", "_", row["name"]).strip("_") or "censuslens_report"
        safe_fn = f"{clean_stem}.{row['format']}"
        return FileResponse(path=str(file_path), filename=safe_fn, media_type=media_type)
    finally:
        conn.close()


@router.delete("/{report_id}")
def delete_report(report_id: int):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Report not found")
        file_path = Path(row["file_path"])
        conn.execute("DELETE FROM reports WHERE id = ?", (report_id,))
        conn.commit()
        file_path.unlink(missing_ok=True)
        return {"deleted": True, "id": report_id}
    finally:
        conn.close()
