"""FastAPI entrypoint for CensusLens – Indian Census Data Exploration Platform."""
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .auth import hash_password
from .database import BASE_DIR, get_connection, init_db
from .ingest import normalize_and_ingest_csv
from .mapreduce_runner import execute_mapreduce_job
from .routers import analytics, auth, datasets, jobs, reports
from .routers.reports import GenerateReportRequest, generate_report


def seed_initial_data() -> None:
    init_db()
    conn = get_connection()
    try:
        user_cnt = conn.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
        admin_email = os.environ.get("CENSUSLENS_ADMIN_EMAIL", "").strip().lower()
        admin_password = os.environ.get("CENSUSLENS_ADMIN_PASSWORD", "")
        if user_cnt == 0 and admin_email and admin_password:
            conn.execute(
                "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
                (
                    os.environ.get("CENSUSLENS_ADMIN_NAME", "CensusLens Administrator"),
                    admin_email,
                    hash_password(admin_password),
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
            conn.commit()

        ds_cnt = conn.execute("SELECT COUNT(*) AS cnt FROM datasets").fetchone()["cnt"]
    finally:
        conn.close()

    if ds_cnt == 0:
        data_dir = BASE_DIR / "data"
        c2011 = data_dir / "india_census_2011.csv"
        c2001 = data_dir / "india_census_2001.csv"

        ds_2011_id = None
        if c2011.exists():
            ds_2011_id, _ = normalize_and_ingest_csv(
                file_path=c2011,
                name="Census of India 2011 (Primary Census Abstract)",
                census_year=2011,
                uploaded_by="Office of the Registrar General & Census Commissioner",
                is_default=True,
            )
        if c2001.exists():
            normalize_and_ingest_csv(
                file_path=c2001,
                name="Census of India 2001 (Historical Baseline)",
                census_year=2001,
                uploaded_by="Office of the Registrar General & Census Commissioner",
                is_default=True,
            )

        if ds_2011_id is not None:
            execute_mapreduce_job(
                dataset_id=ds_2011_id,
                operation="population_summary",
                job_name="2011 National Population & Sex Ratio MapReduce",
                submitted_by="System Pipeline",
            )
            execute_mapreduce_job(
                dataset_id=ds_2011_id,
                operation="literacy_analysis",
                job_name="2011 Effective Literacy Rate (7+) MapReduce",
                submitted_by="System Pipeline",
            )
            # Generate one initial summary PDF report
            generate_report(
                GenerateReportRequest(
                    name="Census 2011 Executive Summary Report",
                    report_type="summary",
                    dataset_id=ds_2011_id,
                    census_year=2011,
                    format="pdf",
                ),
                current_user={"name": "System Pipeline"},
            )


@asynccontextmanager
async def lifespan(app: FastAPI):
    seed_initial_data()
    yield


app = FastAPI(
    title="CensusLens API",
    description="Backend & MapReduce Analytics API for CensusLens – Indian Census Data Exploration Platform",
    version="2.0.0",
    lifespan=lifespan,
)

allowed_origins_env = os.environ.get("CENSUSLENS_CORS_ORIGINS", "")
cors_origins = (
    [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
    if allowed_origins_env
    else [
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:8000",
        "http://localhost:8000",
    ]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(datasets.router)
app.include_router(jobs.router)
app.include_router(analytics.router)
app.include_router(reports.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "censuslens-backend"}


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")
    geo_dir = FRONTEND_DIST / "geo"
    if geo_dir.exists():
        app.mount("/geo", StaticFiles(directory=str(geo_dir)), name="frontend-geo")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
