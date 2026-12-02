"""Comprehensive API, Math, Database, Security, and Performance tests for CensusLens."""
import os
import tempfile
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client():
    tmp_dir = tempfile.TemporaryDirectory()
    os.environ["CENSUSLENS_DB_PATH"] = str(Path(tmp_dir.name) / "qa_censuslens.db")
    from backend.app.main import app, seed_initial_data

    seed_initial_data()
    with TestClient(app) as tc:
        yield tc
    tmp_dir.cleanup()


def test_math_fixture_and_no_double_counting(client: TestClient):
    csv_fixture = (
        "State,District,Year,Total_Population,Male_Population,Female_Population,"
        "Rural_Population,Urban_Population,Male_Population_0_6,Female_Population_0_6,"
        "Literate_Population,Male_Literate,Female_Literate,Area_Sq_Km\n"
        "StateA,DistrictA,2031,1000,550,450,600,400,0,0,700,410,290,100\n"
        "StateA,DistrictB,2031,2000,1050,950,1200,800,0,0,1500,850,650,200\n"
        "StateB,DistrictC,2031,1500,800,700,900,600,0,0,1050,600,450,150\n"
    ).encode("utf-8")

    up = client.post(
        "/api/datasets/upload",
        data={"name": "Math Fixture 2031", "census_year": "2031"},
        files={"file": ("math_fixture.csv", csv_fixture, "text/csv")},
    )
    assert up.status_code == 201
    ds_id = up.json()["dataset"]["id"]

    ov = client.get(f"/api/analytics/overview?year=2031&dataset_id={ds_id}")
    assert ov.status_code == 200
    kpis = ov.json()["kpis"]
    assert kpis["total_population"] == 4500
    assert kpis["male_population"] == 2400
    assert kpis["female_population"] == 2100
    assert kpis["literate_population"] == 3250
    assert kpis["overall_literacy_rate"] == 72.22

    # Upload another dataset in the SAME year 2031; overview?year=2031 must NOT double-count both datasets!
    up2 = client.post(
        "/api/datasets/upload",
        data={"name": "Second Fixture 2031", "census_year": "2031"},
        files={"file": ("second_fixture.csv", csv_fixture, "text/csv")},
    )
    assert up2.status_code == 201
    ds2_id = up2.json()["dataset"]["id"]

    ov_year_only = client.get("/api/analytics/overview?year=2031")
    assert ov_year_only.status_code == 200
    assert ov_year_only.json()["kpis"]["total_population"] == 4500

    client.delete(f"/api/datasets/{ds_id}")
    client.delete(f"/api/datasets/{ds2_id}")


def test_duplicate_and_negative_population_handling(client: TestClient):
    # Negative population must be rejected
    neg_csv = (
        "State,District,Year,Total_Population,Male_Population,Female_Population\n"
        "BadState,BadDist,2025,-500,250,250\n"
    ).encode("utf-8")
    res_neg = client.post(
        "/api/datasets/upload",
        data={"name": "Negative Test", "census_year": "2025"},
        files={"file": ("neg.csv", neg_csv, "text/csv")},
    )
    assert res_neg.status_code == 400

    # Duplicate rows in CSV must be deduplicated during ingest (no double counting)
    dup_csv = (
        "State,District,Year,Total_Population,Male_Population,Female_Population,Literate_Population\n"
        "DupState,Dist1,2026,1000,500,500,700\n"
        "DupState,Dist1,2026,1000,500,500,700\n"
    ).encode("utf-8")
    res_dup = client.post(
        "/api/datasets/upload",
        data={"name": "Dup Test", "census_year": "2026"},
        files={"file": ("dup.csv", dup_csv, "text/csv")},
    )
    assert res_dup.status_code == 201
    ds_id = res_dup.json()["dataset"]["id"]
    assert res_dup.json()["dataset"]["row_count"] == 1
    assert res_dup.json()["dataset"]["duplicate_count"] == 1
    client.delete(f"/api/datasets/{ds_id}")


def test_api_validation_and_error_handling(client: TestClient):
    # Unauthorized /api/auth/me
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer invalid"}).status_code == 401

    # Invalid email registration
    bad_reg = client.post(
        "/api/auth/register",
        json={"name": "Test User", "email": "not-an-email", "password": "Password123"},
    )
    assert bad_reg.status_code in (400, 422)

    # Non-CSV upload rejected
    bad_up = client.post(
        "/api/datasets/upload",
        data={"name": "Bad File", "census_year": "2021"},
        files={"file": ("script.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_up.status_code == 400

    # Missing resources -> 404
    assert client.get("/api/datasets/999999/preview").status_code == 404
    assert client.delete("/api/datasets/999999").status_code == 404
    assert client.get("/api/jobs/999999").status_code == 404
    assert client.get("/api/reports/999999/download").status_code == 404

    # Invalid job parameters rejected with 400 (not 500)
    bad_job = client.post(
        "/api/jobs",
        json={"dataset_id": 1, "operation": "population_summary", "parameters": {"top_n": "not_int"}},
    )
    assert bad_job.status_code == 400


def test_security_injection_and_path_traversal(client: TestClient):
    # SQL injection attempts in search and explorer
    sqli = "' OR 1=1; DROP TABLE census_records; --"
    r1 = client.get(f"/api/search?q={sqli}&year=2011")
    assert r1.status_code == 200
    r2 = client.get(f"/api/analytics/explorer?year=2011&state={sqli}&sort_by={sqli}")
    assert r2.status_code == 200
    # Verify census_records intact
    assert client.get("/api/analytics/overview?year=2011").json()["kpis"]["total_population"] == 1210854977

    # Path traversal filename sanitization
    csv_data = (
        "State,District,Year,Total_Population,Male_Population,Female_Population\n"
        "SecState,SecDist,2027,500,260,240\n"
    ).encode("utf-8")
    up = client.post(
        "/api/datasets/upload",
        data={"name": "PathTraversalTest", "census_year": "2027"},
        files={"file": ("../../evil/../../payload.csv", csv_data, "text/csv")},
    )
    assert up.status_code == 201
    ds = up.json()["dataset"]
    assert ".." not in ds["filename"]
    assert "/" not in ds["filename"]
    assert "\\" not in ds["filename"]

    # Header injection prevention in report filename
    rep = client.post(
        "/api/reports/generate",
        json={
            "name": 'Report\r\nX-Injected: evil"\n',
            "report_type": "summary",
            "dataset_id": ds["id"],
            "census_year": 2027,
            "format": "csv",
        },
    )
    assert rep.status_code == 201
    rep_id = rep.json()["report"]["id"]
    dl = client.get(f"/api/reports/{rep_id}/download")
    assert dl.status_code == 200
    cd = dl.headers.get("content-disposition", "")
    assert "\r" not in cd and "\n" not in cd

    # CORS must not reflect arbitrary origin with credentials
    cors_res = client.options(
        "/api/health",
        headers={"Origin": "https://evil-attacker.example", "Access-Control-Request-Method": "GET"},
    )
    assert cors_res.headers.get("access-control-allow-origin") not in ("*", "https://evil-attacker.example")

    client.delete(f"/api/datasets/{ds['id']}")


def test_cascading_delete_and_no_orphaned_files(client: TestClient):
    from backend.app.routers.datasets import UPLOAD_DIR

    # Custom header CSV triggers normalized file creation as well
    csv_custom = (
        "State_Name,District_Name,Census_Year,Persons,Males,Females\n"
        "OrphanState,OrphanDist,2028,1200,620,580\n"
    ).encode("utf-8")
    before_files = set(UPLOAD_DIR.glob("*")) if UPLOAD_DIR.exists() else set()
    up = client.post(
        "/api/datasets/upload",
        data={"name": "Orphan Check", "census_year": "2028"},
        files={"file": ("orphan_check.csv", csv_custom, "text/csv")},
    )
    assert up.status_code == 201
    ds_id = up.json()["dataset"]["id"]

    # Run job and report linked to dataset
    job = client.post("/api/jobs", json={"dataset_id": ds_id, "operation": "population_summary"})
    assert job.status_code == 201
    job_id = job.json()["job"]["id"]

    rep = client.post(
        "/api/reports/generate",
        json={"dataset_id": ds_id, "census_year": 2028, "report_type": "summary", "format": "pdf"},
    )
    assert rep.status_code == 201
    rep_id = rep.json()["report"]["id"]

    # Delete dataset -> jobs, reports, and ALL uploaded/normalized files must be cleaned up
    d_res = client.delete(f"/api/datasets/{ds_id}")
    assert d_res.status_code == 200
    assert client.get(f"/api/jobs/{job_id}").status_code == 404
    assert client.get(f"/api/reports/{rep_id}/download").status_code == 404

    after_files = set(UPLOAD_DIR.glob("*")) if UPLOAD_DIR.exists() else set()
    assert after_files == before_files


def test_api_and_mapreduce_performance_benchmark(client: TestClient):
    t0 = time.perf_counter()
    ov = client.get("/api/analytics/overview?year=2011")
    ov_ms = (time.perf_counter() - t0) * 1000
    assert ov.status_code == 200
    assert ov_ms < 500

    t1 = time.perf_counter()
    job = client.post(
        "/api/jobs",
        json={"dataset_id": 1, "operation": "literacy_analysis"},
    )
    mr_ms = (time.perf_counter() - t1) * 1000
    assert job.status_code == 201
    assert mr_ms < 5000
