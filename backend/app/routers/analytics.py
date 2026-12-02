"""Census Analytics, Explorer, Global Search, and CSV Export routes."""
import csv
import io
from typing import Optional

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from ..analytics import (
    get_available_years_and_datasets,
    get_insights,
    get_literacy_analytics,
    get_overview,
    get_recent_activity,
    get_state_aggregations,
    global_search,
    query_explorer,
)

router = APIRouter(prefix="/api", tags=["Analytics"])


@router.get("/meta")
def meta():
    return get_available_years_and_datasets()


@router.get("/analytics/overview")
def overview(
    year: Optional[int] = Query(None),
    dataset_id: Optional[int] = Query(None),
    state: Optional[str] = Query(None),
):
    return get_overview(year=year, dataset_id=dataset_id, state=state)


@router.get("/analytics/population")
def population(
    year: Optional[int] = Query(None),
    dataset_id: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    sort_by: str = Query("total_population"),
    order: str = Query("desc"),
):
    states = get_state_aggregations(
        year=year, dataset_id=dataset_id, search=search, sort_by=sort_by, order=order
    )
    return {"states": states}


@router.get("/analytics/population/export")
def export_population_csv(
    year: Optional[int] = Query(None),
    dataset_id: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
):
    states = get_state_aggregations(year=year, dataset_id=dataset_id, search=search)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "State",
            "Total_Population",
            "Male_Population",
            "Female_Population",
            "Rural_Population",
            "Urban_Population",
            "Sex_Ratio_Per_1000",
            "Overall_Literacy_Rate",
            "Male_Literacy_Rate",
            "Female_Literacy_Rate",
            "Gender_Literacy_Gap",
            "Districts",
        ]
    )
    for s in states:
        writer.writerow(
            [
                s["state"],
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
    buf.seek(0)
    filename = f"censuslens_states_{year or 'all'}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/analytics/literacy")
def literacy(
    year: Optional[int] = Query(None),
    dataset_id: Optional[int] = Query(None),
    state: Optional[str] = Query(None),
):
    return get_literacy_analytics(year=year, dataset_id=dataset_id, state=state)


@router.get("/analytics/geography")
def geography(
    year: Optional[int] = Query(None),
    dataset_id: Optional[int] = Query(None),
    state: Optional[str] = Query(None),
):
    states = get_state_aggregations(year=year, dataset_id=dataset_id)
    districts = []
    if state:
        districts = query_explorer(
            year=year, dataset_id=dataset_id, state=state, page=1, page_size=100
        )["rows"]
    return {"states": states, "selected_state": state, "districts": districts}


@router.get("/analytics/insights")
def insights(
    year: Optional[int] = Query(None),
    dataset_id: Optional[int] = Query(None),
):
    return get_insights(year=year, dataset_id=dataset_id)


@router.get("/analytics/explorer")
def explorer(
    year: Optional[int] = Query(None),
    dataset_id: Optional[int] = Query(None),
    state: Optional[str] = Query(None),
    district: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    min_pop: Optional[int] = Query(None),
    max_pop: Optional[int] = Query(None),
    min_lit: Optional[float] = Query(None),
    max_lit: Optional[float] = Query(None),
    area_type: str = Query("all"),
    sort_by: str = Query("total_population"),
    order: str = Query("desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=5, le=100),
):
    return query_explorer(
        year=year,
        dataset_id=dataset_id,
        state=state,
        district=district,
        search=search,
        min_pop=min_pop,
        max_pop=max_pop,
        min_lit=min_lit,
        max_lit=max_lit,
        area_type=area_type,
        sort_by=sort_by,
        order=order,
        page=page,
        page_size=page_size,
    )


@router.get("/search")
def search(
    q: str = Query("", min_length=0),
    year: Optional[int] = Query(None),
):
    return global_search(q=q, year=year)


@router.get("/activity")
def activity():
    return get_recent_activity()
