"""CSV dataset validation, column mapping, and ingestion into SQLite."""
import csv
import io
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .database import get_connection

CANONICAL_FIELDS = [
    "State",
    "District",
    "Year",
    "Total_Population",
    "Male_Population",
    "Female_Population",
    "Rural_Population",
    "Urban_Population",
    "Male_Population_0_6",
    "Female_Population_0_6",
    "Literate_Population",
    "Male_Literate",
    "Female_Literate",
    "Area_Sq_Km",
]

FIELD_ALIASES: Dict[str, List[str]] = {
    "State": ["state", "state_name", "state/ut", "st_nm", "region"],
    "District": ["district", "district_name", "dist", "subregion"],
    "Year": ["year", "census_year"],
    "Total_Population": ["total_population", "population", "total_pop", "persons"],
    "Male_Population": ["male_population", "males", "male_pop", "male"],
    "Female_Population": ["female_population", "females", "female_pop", "female"],
    "Rural_Population": ["rural_population", "rural_pop", "rural"],
    "Urban_Population": ["urban_population", "urban_pop", "urban"],
    "Male_Population_0_6": ["male_population_0_6", "male_0_6", "m_06"],
    "Female_Population_0_6": ["female_population_0_6", "female_0_6", "f_06"],
    "Literate_Population": ["literate_population", "literates", "total_literate"],
    "Male_Literate": ["male_literate", "literate_males", "male_lit"],
    "Female_Literate": ["female_literate", "literate_females", "female_lit"],
    "Area_Sq_Km": ["area_sq_km", "area", "sq_km"],
}


def auto_detect_mapping(headers: List[str]) -> Dict[str, Optional[str]]:
    lower_map = {h.strip().lower(): h.strip() for h in headers}
    mapping: Dict[str, Optional[str]] = {}
    for canonical in CANONICAL_FIELDS:
        matched: Optional[str] = None
        for alias in FIELD_ALIASES.get(canonical, [canonical.lower()]):
            if alias in lower_map:
                matched = lower_map[alias]
                break
        if matched is None and canonical.lower() in lower_map:
            matched = lower_map[canonical.lower()]
        mapping[canonical] = matched
    return mapping


def _to_int(val: Any, default: int = 0) -> int:
    if val is None or str(val).strip() == "":
        return default
    try:
        return int(float(str(val).replace(",", "").strip()))
    except (ValueError, TypeError):
        return default


def _to_float(val: Any, default: float = 0.0) -> float:
    if val is None or str(val).strip() == "":
        return default
    try:
        return float(str(val).replace(",", "").strip())
    except (ValueError, TypeError):
        return default


def validate_csv_content(
    text: str, custom_mapping: Optional[Dict[str, Optional[str]]] = None
) -> Dict[str, Any]:
    reader = csv.DictReader(io.StringIO(text))
    headers = [h.strip() for h in (reader.fieldnames or []) if h]
    if not headers:
        return {
            "valid": False,
            "error": "CSV file contains no column headers.",
            "headers": [],
            "row_count": 0,
        }

    detected_mapping = auto_detect_mapping(headers)
    if custom_mapping:
        for k, v in custom_mapping.items():
            if k in CANONICAL_FIELDS:
                detected_mapping[k] = v

    missing_required = [
        req
        for req in ["State", "Total_Population", "Male_Population", "Female_Population"]
        if not detected_mapping.get(req)
    ]

    rows: List[Dict[str, Any]] = []
    missing_cells = 0
    seen_keys = set()
    duplicate_count = 0
    negative_errors = 0
    states = set()
    districts = set()
    years = set()

    numeric_fields = [
        "Total_Population",
        "Male_Population",
        "Female_Population",
        "Rural_Population",
        "Urban_Population",
        "Male_Population_0_6",
        "Female_Population_0_6",
        "Literate_Population",
        "Male_Literate",
        "Female_Literate",
        "Area_Sq_Km",
    ]

    for idx, raw_row in enumerate(reader):
        cleaned_row = {(k or "").strip(): (v or "").strip() for k, v in raw_row.items()}
        for h in headers:
            if cleaned_row.get(h, "") == "":
                missing_cells += 1
        for nf in numeric_fields:
            col = detected_mapping.get(nf)
            if col and cleaned_row.get(col, "") != "":
                if _to_float(cleaned_row[col], 0.0) < 0:
                    negative_errors += 1

        state_col = detected_mapping.get("State") or "State"
        dist_col = detected_mapping.get("District") or "District"
        year_col = detected_mapping.get("Year") or "Year"

        s_val = cleaned_row.get(state_col, "")
        d_val = cleaned_row.get(dist_col, "") or "State Total"
        y_val = cleaned_row.get(year_col, "")
        if s_val:
            states.add(s_val)
        if d_val:
            districts.add(f"{s_val}|{d_val}")
        if y_val:
            years.add(y_val)

        dedup_key = (s_val.lower(), d_val.lower(), y_val)
        if dedup_key in seen_keys:
            duplicate_count += 1
        else:
            seen_keys.add(dedup_key)

        if idx < 50:
            rows.append(cleaned_row)

    total_rows = len(seen_keys) + duplicate_count
    error_msg = None
    if missing_required:
        error_msg = f"Missing required column mappings: {', '.join(missing_required)}"
    elif total_rows == 0:
        error_msg = "Dataset has 0 data rows."
    elif negative_errors > 0:
        error_msg = f"Dataset contains {negative_errors} negative numeric value(s), which are invalid for Census counts."

    valid = error_msg is None

    return {
        "valid": valid,
        "error": error_msg,
        "headers": headers,
        "suggested_mapping": detected_mapping,
        "row_count": total_rows,
        "state_count": len(states),
        "district_count": len(districts),
        "detected_years": sorted([int(y) for y in years if y.isdigit()]),
        "missing_values_count": missing_cells,
        "duplicate_count": duplicate_count,
        "preview_rows": rows,
    }


def normalize_and_ingest_csv(
    file_path: Path,
    name: str,
    census_year: int,
    uploaded_by: str = "System",
    custom_mapping: Optional[Dict[str, Optional[str]]] = None,
    is_default: bool = False,
) -> Tuple[int, Dict[str, Any]]:
    raw_text = file_path.read_text(encoding="utf-8-sig")
    validation = validate_csv_content(raw_text, custom_mapping)
    if not validation["valid"]:
        raise ValueError(validation.get("error") or "Invalid CSV dataset")

    mapping = validation["suggested_mapping"]
    reader = csv.DictReader(io.StringIO(raw_text))

    records_to_insert: List[tuple] = []
    states = set()
    districts = set()
    seen_ingest_keys = set()

    for raw_row in reader:
        row = {(k or "").strip(): (v or "").strip() for k, v in raw_row.items()}

        def get_field(canonical: str) -> str:
            col = mapping.get(canonical)
            return row.get(col, "") if col else ""

        state = get_field("State")
        if not state:
            continue
        district = get_field("District") or "State Total"
        year = _to_int(get_field("Year"), census_year)

        ingest_key = (state.lower(), district.lower(), year)
        if ingest_key in seen_ingest_keys:
            continue
        seen_ingest_keys.add(ingest_key)

        total_pop = _to_int(get_field("Total_Population"))
        male_pop = _to_int(get_field("Male_Population"))
        female_pop = _to_int(get_field("Female_Population"))
        if min(total_pop, male_pop, female_pop) < 0:
            raise ValueError("Population values cannot be negative.")
        if total_pop == 0 and (male_pop + female_pop) > 0:
            total_pop = male_pop + female_pop

        rural_pop = _to_int(get_field("Rural_Population"))
        urban_pop = _to_int(get_field("Urban_Population"))
        if rural_pop == 0 and urban_pop == 0 and total_pop > 0:
            rural_pop = total_pop

        m_0_6 = _to_int(get_field("Male_Population_0_6"))
        f_0_6 = _to_int(get_field("Female_Population_0_6"))
        lit_male = _to_int(get_field("Male_Literate"))
        lit_female = _to_int(get_field("Female_Literate"))
        lit_total = _to_int(get_field("Literate_Population"))
        if lit_total == 0 and (lit_male + lit_female) > 0:
            lit_total = lit_male + lit_female

        area_sq_km = _to_float(get_field("Area_Sq_Km"))

        pop_7 = max(0, total_pop - (m_0_6 + f_0_6))
        male_7 = max(0, male_pop - m_0_6)
        female_7 = max(0, female_pop - f_0_6)

        overall_rate = round((lit_total / pop_7) * 100, 2) if pop_7 > 0 else 0.0
        male_rate = round((lit_male / male_7) * 100, 2) if male_7 > 0 else 0.0
        female_rate = round((lit_female / female_7) * 100, 2) if female_7 > 0 else 0.0
        gap = round(male_rate - female_rate, 2)

        states.add(state)
        districts.add(f"{state}|{district}")
        records_to_insert.append(
            (
                state,
                district,
                year,
                total_pop,
                male_pop,
                female_pop,
                rural_pop,
                urban_pop,
                m_0_6,
                f_0_6,
                lit_total,
                lit_male,
                lit_female,
                area_sq_km,
                overall_rate,
                male_rate,
                female_rate,
                gap,
            )
        )

    # Also write normalized canonical CSV alongside if mapped from custom headers, so MapReduce scripts always have canonical columns
    normalized_path = file_path
    if mapping != auto_detect_mapping(CANONICAL_FIELDS):
        norm_file = file_path.with_name(f"{file_path.stem}_normalized.csv")
        with norm_file.open("w", newline="", encoding="utf-8") as nf:
            w = csv.writer(nf)
            w.writerow(CANONICAL_FIELDS)
            for rec in records_to_insert:
                w.writerow(rec[:14])
        normalized_path = norm_file
        if not is_default and file_path.exists():
            file_path.unlink(missing_ok=True)

    now_iso = datetime.now(timezone.utc).isoformat()
    file_size = file_path.stat().st_size if file_path.exists() else 0

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO datasets (
                name, filename, file_path, census_year, row_count, state_count,
                district_count, file_size_bytes, missing_values_count, duplicate_count,
                columns_json, column_mapping_json, status, is_default, uploaded_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                name,
                file_path.name,
                str(normalized_path),
                census_year,
                len(records_to_insert),
                len(states),
                len(districts),
                file_size,
                validation["missing_values_count"],
                validation["duplicate_count"],
                json.dumps(validation["headers"]),
                json.dumps(mapping),
                "ready",
                1 if is_default else 0,
                uploaded_by,
                now_iso,
            ),
        )
        dataset_id = cur.lastrowid

        cur.executemany(
            """
            INSERT INTO census_records (
                dataset_id, state, district, year, total_population, male_population,
                female_population, rural_population, urban_population, male_0_6, female_0_6,
                literate_population, male_literate, female_literate, area_sq_km,
                overall_literacy_rate, male_literacy_rate, female_literacy_rate, gender_literacy_gap
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [(dataset_id, *r) for r in records_to_insert],
        )
        conn.commit()
        return dataset_id, validation
    finally:
        conn.close()
