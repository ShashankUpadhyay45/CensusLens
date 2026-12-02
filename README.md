# CensusLens — Indian Census Data Explorer & MapReduce Analytics Platform

**CensusLens** is a full-stack Indian Census data exploration and analytics platform combining **Hadoop-Streaming compatible Python MapReduce pipelines**, a **FastAPI + SQLite** backend, and a **responsive React + TypeScript + Tailwind CSS** frontend featuring interactive **React Leaflet India GeoJSON choropleths** and **Recharts** visualizations.

> **Repository Description:** *Full-stack Indian Census Data Exploration & MapReduce Analytics Platform featuring FastAPI, Hadoop-Streaming Python MapReduce jobs, interactive 36-State/UT India GeoJSON maps, and Indian localization.*

---

## Key Features

- **National Census Dashboard**: Interactive KPIs formatted using Indian numbering (`en-IN` Lakhs & Crores), historical baseline comparisons (Census 2011 vs 2001), side-by-side state comparison, top/bottom literacy rankings, and data-driven regional insights.
- **Complete Interactive India Map**: 36-State/UT GeoJSON choropleth (`6.76°N–37.08°N`, `68.09°E–97.41°E`) with automatic `fitBounds()`, 5 metric modes (Total Population, Literacy Rate, Male Literacy, Female Literacy, Gender Literacy Gap), hover tooltips, and synchronized district drill-down.
- **Hadoop-Streaming MapReduce Engine**: Executes modular `mapper.py` → Shuffle/Sort → `reducer.py` pipelines (`population_summary`, `literacy_analysis`, `gender_gap_analysis`, `rural_urban_distribution`) with real execution metrics, `stderr` counter logs, and retry support.
- **Data Explorer**: URL-synced multi-filter exploration across states, districts, census years, population & literacy ranges, and rural/urban dominance with Table, Chart, and Map views.
- **Dataset Management**: Drag-and-drop CSV upload with real progress tracking, header auto-detection, interactive column mapping, missing/duplicate/negative-value validation, paginated preview, and cascade deletion.
- **Reports & Exports**: Generates official Indian-formatted PDF 1.4 and CSV analytical reports with `Asia/Kolkata` (IST) timestamps and source attribution.
- **Security & Confidentiality**: Environment-driven JWT secret (`CENSUSLENS_JWT_SECRET`), `bcrypt` password hashing, explicit CORS allowlist, parameterized SQL queries, upload size caps, path-traversal filename sanitization, and `.gitignore` exclusions for local databases, `.env`, uploads, and generated reports.

---

## Project Architecture

```text
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, startup seed, SPA serving
│   │   ├── database.py          # SQLite schema & foreign-key cascades
│   │   ├── auth.py              # JWT & bcrypt authentication
│   │   ├── ingest.py            # CSV validation, deduplication & ingestion
│   │   ├── mapreduce_runner.py  # Subprocess Map -> Sort -> Reduce runner
│   │   ├── analytics.py         # Aggregations, insights, explorer & search
│   │   ├── pdf_writer.py        # Pure-Python multi-page PDF 1.4 writer
│   │   └── routers/             # auth, datasets, jobs, analytics, reports
│   ├── mapreduce/               # Hadoop Streaming Python Mappers & Reducers
│   ├── data/                    # Official Census 2011 & 2001 seed CSVs
│   └── tests/                   # pytest, MapReduce unit, security & Playwright suites
├── frontend/
│   ├── public/geo/              # Complete 36-feature India States GeoJSON
│   └── src/                     # React 18, TypeScript, Tailwind, Recharts, Leaflet
├── docs/                        # QA, Bug-Fix, Responsive & MapReduce reports
├── .env.example                 # Environment configuration template
└── .gitignore                   # Excludes .env, *.db, uploads/, reports/, node_modules/
```

---

## Official Census Methodology

All literacy calculations follow the **Census of India Effective Literacy Rate** standard:

$$\text{Effective Literacy Rate} = \frac{\text{Literate Population}}{\text{Population Aged 7 Years and Above}} \times 100$$

where $\text{Population Aged 7+} = \text{Total Population} - (\text{Male}_{0\text{--}6} + \text{Female}_{0\text{--}6})$.

---

## Getting Started

### Prerequisites
- **Python 3.11+** (`pip install -r backend/requirements.txt`)
- **Node.js 20+** and **npm**

### 1. Configure Environment (Optional)
Copy `.env.example` to `.env` if you want to customize secrets or CORS origins (never commit `.env`):
```bash
cp .env.example .env
```
If `CENSUSLENS_JWT_SECRET` is omitted locally, the backend generates a secure ephemeral runtime secret automatically. Use the **Sign In → Register** modal in the UI (or `POST /api/auth/register`) to create an analyst account.

### 2. Build Frontend & Run Combined Server
```bash
cd frontend
npm install
npm run build
cd ..
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```
Open `http://127.0.0.1:8000` in your browser (API docs at `http://127.0.0.1:8000/docs`).

### 3. Development Mode (Two Terminals in VS Code)
- **Terminal 1 (Backend):** `python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000`
- **Terminal 2 (Frontend):** `cd frontend && npm run dev` → open `http://127.0.0.1:5173`

---

## Testing & Verification

```bash
# Backend API, MapReduce units, math accuracy & security tests
python -m pytest backend/tests -v

# Frontend unit & GeoJSON integrity tests + TypeScript build
cd frontend && npm test && npm run build

# Playwright 10-viewport responsive & E2E browser suite
python backend/tests/playwright_e2e_responsive.py
```

Detailed audit and verification documentation is available in:
- [docs/QA_REPORT.md](docs/QA_REPORT.md)
- [docs/BUG_FIX_CHANGELOG.md](docs/BUG_FIX_CHANGELOG.md)
- [docs/RESPONSIVE_TEST_REPORT.md](docs/RESPONSIVE_TEST_REPORT.md)
- [docs/MAPREDUCE_TEST_REPORT.md](docs/MAPREDUCE_TEST_REPORT.md)
