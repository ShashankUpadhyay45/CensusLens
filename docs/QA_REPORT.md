# CensusLens — Comprehensive Quality Assurance Report

**Project:** CensusLens – Census Data Analysis (Population and Literacy) Using MapReduce  
**Date:** 02 Dec 2026  
**Environment:** Windows 11 (`Windows-11-10.0.26300-SP0`), 16-core AMD64, Python 3.13.7, Node.js v22.20.0, Google Chrome (headless Playwright), SQLite 3

---

## A. Project Audit

### Architecture Overview
- **Frontend**: React 18, TypeScript, Vite 5.4, Tailwind CSS 3.4, React Router v6 (`React.lazy` route code-splitting), Recharts, React Leaflet + Leaflet (`india_states.geojson` 35-state GeoJSON), Lucide React.
- **Backend**: FastAPI (`0.139.0`), Uvicorn (`0.49.0`), SQLite (`sqlite3` with foreign key cascades), Pydantic v2, JWT (`python-jose`) + `bcrypt` authentication, pure-Python PDF 1.4 & CSV report generator.
- **MapReduce Layer**: 4 pairs of Apache Hadoop Streaming compatible Python Mapper & Reducer scripts in `backend/mapreduce/` executed by `backend/app/mapreduce_runner.py` via deterministic subprocess piping (`mapper | sort | reducer`) with `stderr` counter logging.
- **Datasets**: Seeded `backend/data/india_census_2011.csv` (35 States/UTs, 198 districts, `1,210,854,977` population) and `backend/data/india_census_2001.csv` (35 States/UTs, 198 districts, `1,028,737,436` baseline population).

### Critical Dependencies & Tooling
- **Available**: `pytest 9.2.0`, `httpx 0.28.1`, `ruff`, `bandit 1.9.4`, `playwright`, `vitest 2.1.9`, `@testing-library/react`, Google Chrome.
- **Unavailable (Infrastructure Gap)**: `java`, `hadoop`, `hdfs` binaries are not installed in this Windows environment.

---

## B. Test Summary

| Test Suite | Executed | Passed | Failed | Skipped | Blocked |
|---|---:|---:|---:|---:|---:|
| Backend `pytest` (API, MapReduce Units, Math, DB, Security, Perf) | 19 | 19 | 0 | 0 | 0 |
| Frontend `vitest` (Formatters, Components) | 6 | 6 | 0 | 0 | 0 |
| Frontend TypeScript + Vite Build (`tsc && vite build`) | 1 | 1 | 0 | 0 | 0 |
| Playwright Route & Workflow Suite (11 routes, 8 E2E workflows) | 19 | 19 | 0 | 0 | 0 |
| Playwright Responsive Viewports (10 sizes × 4 key pages) | 40 | 40 | 0 | 0 | 0 |
| Live Hadoop / YARN / HDFS Cluster Integration | 0 | 0 | 0 | 0 | 4 |

> **Blocked Tests**: Live Hadoop version, HDFS `dfs -ls / -put`, YARN ResourceManager, and Hadoop Streaming jar execution on a live Hadoop cluster are **BLOCKED** because `java`, `hadoop`, and `hdfs` are not installed on this machine. All Mapper and Reducer scripts were validated directly via local Python subprocess streaming (`mapper | sort | reducer`).

---

## C. Bug Report Summary

Eight defects (6 P1/P2 backend & data accuracy/security issues, 2 P2 frontend/responsive defects) were identified, reproduced via failing tests or visual screenshots, fixed, and verified by regression tests. See [BUG_FIX_CHANGELOG.md](BUG_FIX_CHANGELOG.md) for full details.

---

## D. Responsive Testing Report

All 10 requested viewports (`320×640` through `1920×1080`) passed with zero horizontal overflow (`scrollWidth === clientWidth`), zero console/page/HTTP errors, and verified mobile drawer + 320px header layout after fixing `BUG-008`. See [RESPONSIVE_TEST_REPORT.md](RESPONSIVE_TEST_REPORT.md).

---

## E. MapReduce Validation Report

All 4 Mappers and 4 Reducers passed independent unit tests and end-to-end streaming pipe verification, including exact match against the manual arithmetic fixture (`4,500` population, `72.22%` literacy). See [MAPREDUCE_TEST_REPORT.md](MAPREDUCE_TEST_REPORT.md).

---

## F. API Testing Report

| Endpoint | Test Cases | Status Codes Verified | Outcome |
|---|---|---|---|
| `GET /api/health`, `GET /api/meta` | Healthy startup, years `2011` & `2001` | `200` | Passed |
| `POST /api/auth/login`, `/register`, `GET /api/auth/me` | Valid login, invalid email rejected, unauthenticated `/me` rejected | `200`, `201`, `401`, `422` | Passed |
| `POST /api/datasets/validate`, `/upload`, `GET /preview`, `DELETE` | Valid CSV, custom mapping, negative pop rejected, non-CSV rejected, 404 missing, cascade cleanup | `200`, `201`, `400`, `404` | Passed |
| `GET /api/analytics/overview`, `/population`, `/literacy`, `/geography`, `/insights`, `/explorer`, `/search` | 2011 totals, 2001 comparison, multi-dataset same-year non-duplication, SQLi payloads, Pune search | `200` | Passed |
| `GET /api/jobs`, `POST /api/jobs`, `GET /api/jobs/{id}`, `POST /retry` | All 4 MapReduce ops, invalid `top_n` rejected, missing job 404 | `200`, `201`, `400`, `404` | Passed |
| `GET /api/reports`, `POST /generate`, `GET /{id}/download`, `DELETE` | Valid `%PDF-1.4` PDF & CSV exports, header injection sanitized, missing report 404 | `200`, `201`, `404` | Passed |

---

## G. Security Report

- **CORS Restriction**: Replaced wildcard `allow_origins=["*"]` with explicit local origin allowlist (`127.0.0.1:5173`, `localhost:5173`, `127.0.0.1:8000`, `localhost:8000`, overridable via `CENSUSLENS_CORS_ORIGINS`). Verified `evil-attacker.example` is not reflected.
- **File Upload & Path Traversal**: Enforced `.csv` extension, 50 MB upload cap (`413`), and strict regex filename sanitization (`_sanitize_filename`). Verified `../../evil/../../payload.csv` strips traversal characters.
- **SQL Injection**: All `WHERE` clauses bind user values via `?` placeholders; `sort_by` and `order` use strict allowlist dictionaries. Verified SQLi payloads leave `census_records` untouched.
- **Header Injection**: Sanitized `Content-Disposition` download filenames in `reports.py` (`\r`, `\n`, quotes stripped).
- **Subprocess Safety**: `mapreduce_runner.py` passes fixed script paths as list arguments (`subprocess.run([sys.executable, str(script_path)], ...)` with `shell=False`); user parameters never reach a shell.
- **Bandit Scan (`bandit -r backend/app backend/mapreduce -ll`)**: `0` High severity issues; `12` Medium `B608` informational warnings on parameterized SQL `WHERE {where_sql}` template strings (all values bound safely via `?` tuples).

---

## H. Performance Report

Measured on `Windows-11-10.0.26300-SP0` (16-core AMD64, Python 3.13.7):

| Benchmark | Dataset Size | Measured Time | Output |
|---|---|---|---|
| MapReduce Subprocess (`literacy_mapper \| sort \| literacy_reducer`) | 198 rows (Census 2011) | `386.54 ms` | 35 state keys |
| Pandas In-Memory Equivalent (`groupby` + `sum`) | 198 rows (Census 2011) | `29.64 ms` | 35 state keys |
| MapReduce Subprocess (`literacy_mapper \| sort \| literacy_reducer`) | 5,000 rows | `468.96 ms` | 35 state keys |
| Pandas In-Memory Equivalent (`groupby` + `sum`) | 5,000 rows | `46.69 ms` | 35 state keys |
| `GET /api/analytics/overview?year=2011` | 198 rows (cold query) | `308.52 ms` | HTTP 200 |
| `GET /api/analytics/population?year=2011` | 198 rows | `35.80 ms` | HTTP 200 |
| `GET /api/analytics/literacy?year=2011` | 198 rows | `22.91 ms` | HTTP 200 |
| `GET /api/analytics/explorer?year=2011&page=1&page_size=20` | 198 rows | `29.65 ms` | HTTP 200 |
| `GET /api/search?q=Pune&year=2011` | 198 rows | `16.28 ms` | HTTP 200 |
| `GET /api/datasets` / `GET /api/jobs` | Seeded DB | `12.00 ms` / `12.96 ms` | HTTP 200 |

---

## I. Remaining Issues & Limitations
1. **Hadoop/HDFS Cluster Execution (Blocked)**: `java`, `hadoop`, and `hdfs` are not installed on this Windows host. Local Python subprocess streaming executes the exact `mapper.py` / `reducer.py` Hadoop Streaming scripts; deploying onto a live Hadoop cluster requires running `hadoop jar hadoop-streaming.jar` against HDFS paths.
2. **External Basemap Tiles in Offline/Sandboxed Environments**: `IndiaMap` uses CartoDB basemap tiles (`https://basemaps.cartocdn.com`) beneath the local `/geo/india_states.geojson` choropleth. When offline, the 35-state GeoJSON choropleth still renders cleanly over the neutral map background.
3. **Static Linter Cleanups (`ruff`)**: Non-blocking style hints (`typing.Dict`/`List` -> Python 3.10+ `dict`/`list`) remain in backend modules; zero syntax or runtime errors.

---

## J. Final Assessment

**Status: Ready for Demonstration (and Ready for Submission in local MapReduce mode; Hadoop cluster integration requires a Hadoop/HDFS runtime environment).**
