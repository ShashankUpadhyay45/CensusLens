"""Analytics, aggregation, filtering, insights, and global search queries for CensusLens."""
from typing import Any, Dict, List, Optional, Tuple

from .database import get_connection


def _resolve_dataset_id(year: Optional[int], dataset_id: Optional[int]) -> Optional[int]:
    if dataset_id is not None:
        return dataset_id
    if year is None:
        return None
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT id FROM datasets WHERE census_year = ? ORDER BY is_default DESC, id DESC LIMIT 1",
            (year,),
        ).fetchone()
        return row["id"] if row else None
    finally:
        conn.close()


def _build_where(
    year: Optional[int] = None,
    dataset_id: Optional[int] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
    search: Optional[str] = None,
) -> Tuple[str, List[Any]]:
    clauses = ["1=1"]
    params: List[Any] = []
    resolved_ds = _resolve_dataset_id(year, dataset_id)
    if resolved_ds is not None:
        clauses.append("dataset_id = ?")
        params.append(resolved_ds)
    elif year is not None:
        clauses.append("year = ?")
        params.append(year)
    if state:
        clauses.append("LOWER(state) = LOWER(?)")
        params.append(state.strip())
    if district:
        clauses.append("LOWER(district) = LOWER(?)")
        params.append(district.strip())
    if search:
        like = f"%{search.strip()}%"
        clauses.append("(LOWER(state) LIKE LOWER(?) OR LOWER(district) LIKE LOWER(?))")
        params.extend([like, like])
    return " AND ".join(clauses), params


def get_available_years_and_datasets() -> Dict[str, Any]:
    conn = get_connection()
    try:
        years = [
            r["year"]
            for r in conn.execute(
                "SELECT DISTINCT year FROM census_records ORDER BY year DESC"
            ).fetchall()
        ]
        datasets = [
            dict(r)
            for r in conn.execute(
                "SELECT id, name, census_year, row_count, state_count, district_count, created_at, is_default FROM datasets ORDER BY census_year DESC, id DESC"
            ).fetchall()
        ]
        return {"years": years, "datasets": datasets}
    finally:
        conn.close()


def _aggregate_totals(where_sql: str, params: List[Any]) -> Dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute(
            f"""
            SELECT
                COALESCE(SUM(total_population), 0) AS total_population,
                COALESCE(SUM(male_population), 0) AS male_population,
                COALESCE(SUM(female_population), 0) AS female_population,
                COALESCE(SUM(rural_population), 0) AS rural_population,
                COALESCE(SUM(urban_population), 0) AS urban_population,
                COALESCE(SUM(male_0_6), 0) AS male_0_6,
                COALESCE(SUM(female_0_6), 0) AS female_0_6,
                COALESCE(SUM(literate_population), 0) AS literate_population,
                COALESCE(SUM(male_literate), 0) AS male_literate,
                COALESCE(SUM(female_literate), 0) AS female_literate,
                COALESCE(SUM(area_sq_km), 0) AS area_sq_km,
                COUNT(DISTINCT state) AS states_count,
                COUNT(DISTINCT state || '|' || district) AS districts_count,
                COUNT(*) AS record_count
            FROM census_records
            WHERE {where_sql}
            """,
            params,
        ).fetchone()
        d = dict(row)
        tot = d["total_population"]
        m = d["male_population"]
        f = d["female_population"]
        pop_7 = max(0, tot - (d["male_0_6"] + d["female_0_6"]))
        m_7 = max(0, m - d["male_0_6"])
        f_7 = max(0, f - d["female_0_6"])

        overall_lit = round((d["literate_population"] / pop_7) * 100, 2) if pop_7 > 0 else 0.0
        male_lit = round((d["male_literate"] / m_7) * 100, 2) if m_7 > 0 else 0.0
        female_lit = round((d["female_literate"] / f_7) * 100, 2) if f_7 > 0 else 0.0
        gap = round(male_lit - female_lit, 2)
        sex_ratio = round((f / m) * 1000, 1) if m > 0 else 0.0
        rural_pct = round((d["rural_population"] / tot) * 100, 2) if tot > 0 else 0.0
        urban_pct = round((d["urban_population"] / tot) * 100, 2) if tot > 0 else 0.0

        return {
            **d,
            "population_7_plus": pop_7,
            "overall_literacy_rate": overall_lit,
            "male_literacy_rate": male_lit,
            "female_literacy_rate": female_lit,
            "gender_literacy_gap": gap,
            "sex_ratio": sex_ratio,
            "rural_percentage": rural_pct,
            "urban_percentage": urban_pct,
        }
    finally:
        conn.close()


def get_overview(
    year: Optional[int] = None,
    dataset_id: Optional[int] = None,
    state: Optional[str] = None,
) -> Dict[str, Any]:
    conn = get_connection()
    try:
        if year is None and dataset_id is None:
            latest_ds = conn.execute(
                "SELECT id, census_year, name, created_at FROM datasets ORDER BY census_year DESC, id DESC LIMIT 1"
            ).fetchone()
            if latest_ds:
                year = latest_ds["census_year"]
        ds_info = None
        if dataset_id is not None:
            r = conn.execute(
                "SELECT id, name, census_year, created_at, row_count FROM datasets WHERE id = ?",
                (dataset_id,),
            ).fetchone()
            ds_info = dict(r) if r else None
        elif year is not None:
            r = conn.execute(
                "SELECT id, name, census_year, created_at, row_count FROM datasets WHERE census_year = ? ORDER BY id DESC LIMIT 1",
                (year,),
            ).fetchone()
            ds_info = dict(r) if r else None

        prior_year = None
        if year is not None and dataset_id is None:
            prev = conn.execute(
                "SELECT MAX(year) AS py FROM census_records WHERE year < ?", (year,)
            ).fetchone()
            if prev and prev["py"] is not None:
                prior_year = prev["py"]
    finally:
        conn.close()

    where_sql, params = _build_where(year=year, dataset_id=dataset_id, state=state)
    current = _aggregate_totals(where_sql, params)

    comparison = None
    if prior_year is not None:
        p_where, p_params = _build_where(year=prior_year, state=state)
        prev_totals = _aggregate_totals(p_where, p_params)
        if prev_totals["total_population"] > 0:
            pop_growth = round(
                (
                    (current["total_population"] - prev_totals["total_population"])
                    / prev_totals["total_population"]
                )
                * 100,
                2,
            )
            male_growth = (
                round(
                    (
                        (current["male_population"] - prev_totals["male_population"])
                        / prev_totals["male_population"]
                    )
                    * 100,
                    2,
                )
                if prev_totals["male_population"] > 0
                else None
            )
            female_growth = (
                round(
                    (
                        (current["female_population"] - prev_totals["female_population"])
                        / prev_totals["female_population"]
                    )
                    * 100,
                    2,
                )
                if prev_totals["female_population"] > 0
                else None
            )
            comparison = {
                "baseline_year": prior_year,
                "population_growth_pct": pop_growth,
                "male_growth_pct": male_growth,
                "female_growth_pct": female_growth,
                "overall_literacy_delta": round(
                    current["overall_literacy_rate"] - prev_totals["overall_literacy_rate"], 2
                ),
                "male_literacy_delta": round(
                    current["male_literacy_rate"] - prev_totals["male_literacy_rate"], 2
                ),
                "female_literacy_delta": round(
                    current["female_literacy_rate"] - prev_totals["female_literacy_rate"], 2
                ),
            }

    return {
        "year": year,
        "dataset": ds_info,
        "kpis": current,
        "comparison": comparison,
        "literacy_methodology": {
            "definition": "Effective Literacy Rate (Census of India Standard)",
            "formula": "(Literate Population / Population Aged 7 Years and Above) x 100",
            "denominator_label": "Population aged 7+ (Total Population minus 0-6 child population)",
            "numerator": current["literate_population"],
            "denominator": current["population_7_plus"],
        },
    }


def get_state_aggregations(
    year: Optional[int] = None,
    dataset_id: Optional[int] = None,
    search: Optional[str] = None,
    sort_by: str = "total_population",
    order: str = "desc",
) -> List[Dict[str, Any]]:
    allowed_sort = {
        "state": "state",
        "total_population": "total_population",
        "male_population": "male_population",
        "female_population": "female_population",
        "overall_literacy_rate": "overall_literacy_rate",
        "male_literacy_rate": "male_literacy_rate",
        "female_literacy_rate": "female_literacy_rate",
        "gender_literacy_gap": "gender_literacy_gap",
        "urban_percentage": "urban_percentage",
        "sex_ratio": "sex_ratio",
        "district_count": "district_count",
    }
    sort_col = allowed_sort.get(sort_by, "total_population")
    sort_dir = "ASC" if order.lower() == "asc" else "DESC"

    where_sql, params = _build_where(year=year, dataset_id=dataset_id)
    if search:
        where_sql += " AND LOWER(state) LIKE LOWER(?)"
        params.append(f"%{search.strip()}%")

    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT
                state,
                SUM(total_population) AS total_population,
                SUM(male_population) AS male_population,
                SUM(female_population) AS female_population,
                SUM(rural_population) AS rural_population,
                SUM(urban_population) AS urban_population,
                SUM(male_0_6) AS male_0_6,
                SUM(female_0_6) AS female_0_6,
                SUM(literate_population) AS literate_population,
                SUM(male_literate) AS male_literate,
                SUM(female_literate) AS female_literate,
                ROUND(SUM(area_sq_km), 2) AS area_sq_km,
                COUNT(DISTINCT district) AS district_count
            FROM census_records
            WHERE {where_sql}
            GROUP BY state
            """,
            params,
        ).fetchall()

        results: List[Dict[str, Any]] = []
        for r in rows:
            d = dict(r)
            tot = d["total_population"]
            m = d["male_population"]
            f = d["female_population"]
            pop_7 = max(0, tot - (d["male_0_6"] + d["female_0_6"]))
            m_7 = max(0, m - d["male_0_6"])
            f_7 = max(0, f - d["female_0_6"])

            o_lit = round((d["literate_population"] / pop_7) * 100, 2) if pop_7 > 0 else 0.0
            m_lit = round((d["male_literate"] / m_7) * 100, 2) if m_7 > 0 else 0.0
            f_lit = round((d["female_literate"] / f_7) * 100, 2) if f_7 > 0 else 0.0
            gap = round(m_lit - f_lit, 2)
            sex_ratio = round((f / m) * 1000, 1) if m > 0 else 0.0
            rural_pct = round((d["rural_population"] / tot) * 100, 2) if tot > 0 else 0.0
            urban_pct = round((d["urban_population"] / tot) * 100, 2) if tot > 0 else 0.0
            density = round(tot / d["area_sq_km"], 1) if d["area_sq_km"] > 0 else 0.0

            results.append(
                {
                    **d,
                    "population_7_plus": pop_7,
                    "overall_literacy_rate": o_lit,
                    "male_literacy_rate": m_lit,
                    "female_literacy_rate": f_lit,
                    "gender_literacy_gap": gap,
                    "sex_ratio": sex_ratio,
                    "rural_percentage": rural_pct,
                    "urban_percentage": urban_pct,
                    "population_density": density,
                }
            )

        results.sort(key=lambda x: x[sort_col], reverse=(sort_dir == "DESC"))
        return results
    finally:
        conn.close()


def get_literacy_analytics(
    year: Optional[int] = None,
    dataset_id: Optional[int] = None,
    state: Optional[str] = None,
) -> Dict[str, Any]:
    states = get_state_aggregations(
        year=year, dataset_id=dataset_id, sort_by="overall_literacy_rate", order="desc"
    )
    where_sql, params = _build_where(year=year, dataset_id=dataset_id, state=state)
    conn = get_connection()
    try:
        top_districts = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT state, district, year, total_population, literate_population,
                       overall_literacy_rate, male_literacy_rate, female_literacy_rate,
                       gender_literacy_gap
                FROM census_records
                WHERE {where_sql} AND total_population > 0
                ORDER BY overall_literacy_rate DESC
                LIMIT 10
                """,
                params,
            ).fetchall()
        ]
        bottom_districts = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT state, district, year, total_population, literate_population,
                       overall_literacy_rate, male_literacy_rate, female_literacy_rate,
                       gender_literacy_gap
                FROM census_records
                WHERE {where_sql} AND total_population > 0
                ORDER BY overall_literacy_rate ASC
                LIMIT 10
                """,
                params,
            ).fetchall()
        ]
    finally:
        conn.close()

    return {
        "states": states,
        "top_districts": top_districts,
        "bottom_districts": bottom_districts,
    }


def get_insights(
    year: Optional[int] = None,
    dataset_id: Optional[int] = None,
) -> Dict[str, Any]:
    states = get_state_aggregations(year=year, dataset_id=dataset_id)
    if not states:
        return {"insights": []}

    most_populated = max(states, key=lambda s: s["total_population"])
    highest_lit = max(states, key=lambda s: s["overall_literacy_rate"])
    lowest_lit = min(states, key=lambda s: s["overall_literacy_rate"])
    largest_gap = max(states, key=lambda s: s["gender_literacy_gap"])
    highest_female_lit = max(states, key=lambda s: s["female_literacy_rate"])

    total_pop = sum(s["total_population"] for s in states)
    rural_pop = sum(s["rural_population"] for s in states)
    urban_pop = sum(s["urban_population"] for s in states)
    rural_pct = round((rural_pop / total_pop) * 100, 2) if total_pop > 0 else 0.0
    urban_pct = round((urban_pop / total_pop) * 100, 2) if total_pop > 0 else 0.0

    return {
        "insights": [
            {
                "id": "most_populated",
                "title": "Most Populated State",
                "region": most_populated["state"],
                "metric_value": most_populated["total_population"],
                "metric_type": "number",
                "detail": f"Accounts for {round((most_populated['total_population'] / total_pop) * 100, 2)}% of total analysed population across {most_populated['district_count']} districts.",
            },
            {
                "id": "highest_literacy",
                "title": "Highest Literacy State",
                "region": highest_lit["state"],
                "metric_value": highest_lit["overall_literacy_rate"],
                "metric_type": "percent",
                "detail": f"Male literacy at {highest_lit['male_literacy_rate']:.2f}% and female literacy at {highest_lit['female_literacy_rate']:.2f}%.",
            },
            {
                "id": "lowest_literacy",
                "title": "Lowest Literacy State",
                "region": lowest_lit["state"],
                "metric_value": lowest_lit["overall_literacy_rate"],
                "metric_type": "percent",
                "detail": f"Trails the highest-literacy region by {round(highest_lit['overall_literacy_rate'] - lowest_lit['overall_literacy_rate'], 2)} percentage points.",
            },
            {
                "id": "largest_gender_gap",
                "title": "Largest Gender Literacy Gap",
                "region": largest_gap["state"],
                "metric_value": largest_gap["gender_literacy_gap"],
                "metric_type": "percent_points",
                "detail": f"Male literacy ({largest_gap['male_literacy_rate']:.2f}%) exceeds female literacy ({largest_gap['female_literacy_rate']:.2f}%).",
            },
            {
                "id": "highest_female_literacy",
                "title": "Highest Female Literacy",
                "region": highest_female_lit["state"],
                "metric_value": highest_female_lit["female_literacy_rate"],
                "metric_type": "percent",
                "detail": f"Narrowest gender disparity at {highest_female_lit['gender_literacy_gap']:.2f} percentage points.",
            },
            {
                "id": "rural_urban_split",
                "title": "Rural & Urban Distribution",
                "region": f"{rural_pct:.2f}% Rural / {urban_pct:.2f}% Urban",
                "metric_value": urban_pct,
                "metric_type": "split",
                "rural_population": rural_pop,
                "urban_population": urban_pop,
                "rural_percentage": rural_pct,
                "urban_percentage": urban_pct,
                "detail": "Computed across all districts in the selected census dataset.",
            },
        ]
    }


def query_explorer(
    year: Optional[int] = None,
    dataset_id: Optional[int] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
    search: Optional[str] = None,
    min_pop: Optional[int] = None,
    max_pop: Optional[int] = None,
    min_lit: Optional[float] = None,
    max_lit: Optional[float] = None,
    area_type: str = "all",
    sort_by: str = "total_population",
    order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> Dict[str, Any]:
    where_sql, params = _build_where(
        year=year, dataset_id=dataset_id, state=state, district=district, search=search
    )
    if min_pop is not None:
        where_sql += " AND total_population >= ?"
        params.append(min_pop)
    if max_pop is not None:
        where_sql += " AND total_population <= ?"
        params.append(max_pop)
    if min_lit is not None:
        where_sql += " AND overall_literacy_rate >= ?"
        params.append(min_lit)
    if max_lit is not None:
        where_sql += " AND overall_literacy_rate <= ?"
        params.append(max_lit)
    if area_type == "rural":
        where_sql += " AND rural_population >= urban_population"
    elif area_type == "urban":
        where_sql += " AND urban_population > rural_population"

    allowed_sort = {
        "state": "state",
        "district": "district",
        "year": "year",
        "total_population": "total_population",
        "male_population": "male_population",
        "female_population": "female_population",
        "rural_population": "rural_population",
        "urban_population": "urban_population",
        "overall_literacy_rate": "overall_literacy_rate",
        "male_literacy_rate": "male_literacy_rate",
        "female_literacy_rate": "female_literacy_rate",
        "gender_literacy_gap": "gender_literacy_gap",
    }
    sort_col = allowed_sort.get(sort_by, "total_population")
    sort_dir = "ASC" if order.lower() == "asc" else "DESC"

    offset = max(0, (page - 1) * page_size)
    conn = get_connection()
    try:
        total_count = conn.execute(
            f"SELECT COUNT(*) AS cnt FROM census_records WHERE {where_sql}", params
        ).fetchone()["cnt"]

        rows = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT id, dataset_id, state, district, year, total_population,
                       male_population, female_population, rural_population, urban_population,
                       male_0_6, female_0_6, literate_population, male_literate, female_literate,
                       area_sq_km, overall_literacy_rate, male_literacy_rate,
                       female_literacy_rate, gender_literacy_gap
                FROM census_records
                WHERE {where_sql}
                ORDER BY {sort_col} {sort_dir}
                LIMIT ? OFFSET ?
                """,
                [*params, page_size, offset],
            ).fetchall()
        ]
        summary = _aggregate_totals(where_sql, params)
        # Available states & districts for filter dropdowns
        avail_where, avail_params = _build_where(year=year, dataset_id=dataset_id)
        states_list = [
            r["state"]
            for r in conn.execute(
                f"SELECT DISTINCT state FROM census_records WHERE {avail_where} ORDER BY state ASC",
                avail_params,
            ).fetchall()
        ]
        dist_where, dist_params = _build_where(year=year, dataset_id=dataset_id, state=state)
        districts_list = [
            r["district"]
            for r in conn.execute(
                f"SELECT DISTINCT district FROM census_records WHERE {dist_where} ORDER BY district ASC",
                dist_params,
            ).fetchall()
        ]
    finally:
        conn.close()

    return {
        "rows": rows,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total_count + page_size - 1) // page_size),
        "summary": summary,
        "filter_options": {"states": states_list, "districts": districts_list},
    }


def global_search(q: str, year: Optional[int] = None) -> Dict[str, Any]:
    term = (q or "").strip()
    if not term:
        return {"states": [], "districts": [], "years": [], "indicators": []}

    like = f"%{term}%"
    resolved_ds = _resolve_dataset_id(year, None)
    conn = get_connection()
    try:
        if resolved_ds is not None:
            scope_clause = "AND dataset_id = ?"
            y_params: List[Any] = [resolved_ds]
        elif year is not None:
            scope_clause = "AND year = ?"
            y_params = [year]
        else:
            scope_clause = ""
            y_params = []

        states = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT state, year, SUM(total_population) AS total_population,
                       CASE
                           WHEN SUM(total_population - male_0_6 - female_0_6) > 0
                           THEN ROUND((SUM(literate_population) * 100.0) / SUM(total_population - male_0_6 - female_0_6), 2)
                           ELSE 0.0
                       END AS overall_literacy_rate
                FROM census_records
                WHERE LOWER(state) LIKE LOWER(?) {scope_clause}
                GROUP BY state, year
                ORDER BY total_population DESC
                LIMIT 6
                """,
                [like, *y_params],
            ).fetchall()
        ]

        districts = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT district, state, year, total_population, overall_literacy_rate
                FROM census_records
                WHERE LOWER(district) LIKE LOWER(?) {scope_clause}
                ORDER BY total_population DESC
                LIMIT 8
                """,
                [like, *y_params],
            ).fetchall()
        ]

        years = [
            r["year"]
            for r in conn.execute(
                "SELECT DISTINCT year FROM census_records WHERE CAST(year AS TEXT) LIKE ? ORDER BY year DESC",
                (like,),
            ).fetchall()
        ]
    finally:
        conn.close()

    indicators_catalog = [
        {"name": "Total Population", "category": "Population", "route": "/analysis/population"},
        {"name": "Male vs Female Population", "category": "Population", "route": "/analysis/population"},
        {"name": "Rural & Urban Population", "category": "Population", "route": "/analysis/population"},
        {"name": "Effective Literacy Rate (Age 7+)", "category": "Literacy", "route": "/analysis/literacy"},
        {"name": "Male Literacy Rate", "category": "Literacy", "route": "/analysis/literacy"},
        {"name": "Female Literacy Rate", "category": "Literacy", "route": "/analysis/literacy"},
        {"name": "Gender Literacy Gap", "category": "Literacy", "route": "/analysis/literacy"},
        {"name": "Geographical Distribution Map", "category": "Geography", "route": "/analysis/geography"},
    ]
    matched_indicators = [
        ind
        for ind in indicators_catalog
        if term.lower() in ind["name"].lower() or term.lower() in ind["category"].lower()
    ]

    return {
        "states": states,
        "districts": districts,
        "years": years,
        "indicators": matched_indicators[:5],
    }


def get_recent_activity() -> Dict[str, Any]:
    conn = get_connection()
    try:
        datasets = [
            dict(r)
            for r in conn.execute(
                "SELECT id, name, census_year, row_count, status, created_at FROM datasets ORDER BY id DESC LIMIT 5"
            ).fetchall()
        ]
        jobs = [
            dict(r)
            for r in conn.execute(
                """
                SELECT j.id, j.job_code, j.name, j.operation, j.status, j.duration_ms,
                       j.output_records, j.submitted_at, j.completed_at, d.name AS dataset_name
                FROM mapreduce_jobs j
                LEFT JOIN datasets d ON d.id = j.dataset_id
                ORDER BY j.id DESC LIMIT 5
                """
            ).fetchall()
        ]
        reports = [
            dict(r)
            for r in conn.execute(
                "SELECT id, name, report_type, census_year, format, created_at FROM reports ORDER BY id DESC LIMIT 5"
            ).fetchall()
        ]
        return {"datasets": datasets, "jobs": jobs, "reports": reports}
    finally:
        conn.close()
