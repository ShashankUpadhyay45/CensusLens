"""Unit and end-to-end streaming tests for all CensusLens Mapper and Reducer scripts."""
import json
import subprocess
import sys
from pathlib import Path

MAPREDUCE_DIR = Path(__file__).resolve().parent.parent / "mapreduce"

SAMPLE_CSV = (
    "State,District,Year,Total_Population,Male_Population,Female_Population,"
    "Rural_Population,Urban_Population,Male_Population_0_6,Female_Population_0_6,"
    "Literate_Population,Male_Literate,Female_Literate,Area_Sq_Km\n"
    "StateA,DistrictA,2011,1000,550,450,600,400,0,0,700,410,290,100\n"
    "StateA,DistrictB,2011,2000,1050,950,1200,800,0,0,1500,850,650,200\n"
    "StateB,DistrictC,2011,1500,800,700,900,600,0,0,1050,600,450,150\n"
)


def _run_script(script_name: str, stdin_text: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(MAPREDUCE_DIR / script_name)],
        input=stdin_text,
        text=True,
        capture_output=True,
        timeout=15,
        check=False,
    )


def _run_pipeline(mapper: str, reducer: str, csv_text: str) -> list[dict]:
    m_res = _run_script(mapper, csv_text)
    assert m_res.returncode == 0, m_res.stderr
    lines = sorted(
        [ln for ln in m_res.stdout.splitlines() if "\t" in ln],
        key=lambda ln: ln.split("\t", 1)[0],
    )
    r_res = _run_script(reducer, "\n".join(lines) + ("\n" if lines else ""))
    assert r_res.returncode == 0, r_res.stderr
    return [json.loads(ln.split("\t", 1)[1]) for ln in r_res.stdout.splitlines() if "\t" in ln]


def test_population_mapper_and_malformed_rows():
    dirty_csv = SAMPLE_CSV + ",MissingState,2011,100,50,50\nStateC,DistX,2011,notanumber,10,10\n"
    res = _run_script("population_mapper.py", dirty_csv)
    assert res.returncode == 0
    lines = [ln for ln in res.stdout.splitlines() if "\t" in ln]
    assert len(lines) == 3
    assert "skipped_rows=2" in res.stderr


def test_population_reducer_and_zero_division_safety():
    # Zero male_pop, zero total_pop, zero area should not crash
    input_kv = "ZeroState\t0,0,0,0,0,1,0.0\n"
    res = _run_script("population_reducer.py", input_kv)
    assert res.returncode == 0
    row = json.loads(res.stdout.strip().split("\t", 1)[1])
    assert row["sex_ratio"] == 0.0
    assert row["urban_percentage"] == 0.0
    assert row["population_density"] == 0.0


def test_population_pipeline_exact_math():
    out = _run_pipeline("population_mapper.py", "population_reducer.py", SAMPLE_CSV)
    by_state = {r["state"]: r for r in out}
    assert by_state["StateA"]["total_population"] == 3000
    assert by_state["StateA"]["male_population"] == 1600
    assert by_state["StateA"]["female_population"] == 1400
    assert by_state["StateA"]["population_density"] == 10.0  # 3000 / 300 sq km
    assert by_state["StateB"]["total_population"] == 1500
    assert sum(r["total_population"] for r in out) == 4500


def test_literacy_pipeline_effective_rate_numerator_denominator():
    # Must aggregate numerators & denominators, NOT average state rates
    out = _run_pipeline("literacy_mapper.py", "literacy_reducer.py", SAMPLE_CSV)
    tot_pop_7 = sum(r["population_7_plus"] for r in out)
    tot_lit = sum(r["literate_population"] for r in out)
    assert tot_pop_7 == 4500
    assert tot_lit == 3250
    overall = round((tot_lit / tot_pop_7) * 100, 2)
    assert overall == 72.22


def test_literacy_mapper_7_plus_exclusion():
    csv_with_children = (
        "State,District,Year,Total_Population,Male_Population,Female_Population,"
        "Rural_Population,Urban_Population,Male_Population_0_6,Female_Population_0_6,"
        "Literate_Population,Male_Literate,Female_Literate,Area_Sq_Km\n"
        "Jammu & Kashmir,Leh,2011,1000,500,500,700,300,100,100,600,320,280,100\n"
    )
    out = _run_pipeline("literacy_mapper.py", "literacy_reducer.py", csv_with_children)
    assert len(out) == 1
    assert out[0]["population_7_plus"] == 800
    # 600 / 800 * 100 = 75.00% (NOT 60.00%!)
    assert out[0]["overall_literacy_rate"] == 75.0
    assert out[0]["male_literacy_rate"] == 80.0   # 320 / 400
    assert out[0]["female_literacy_rate"] == 70.0  # 280 / 400
    assert out[0]["gender_literacy_gap"] == 10.0


def test_gender_gap_and_rural_urban_pipelines():
    gap_out = _run_pipeline("gender_gap_mapper.py", "gender_gap_reducer.py", SAMPLE_CSV)
    assert len(gap_out) == 3
    dist_a = next(r for r in gap_out if r["district"] == "DistrictA")
    # Male: 410/550=74.55, Female: 290/450=64.44, gap=10.11 -> Moderate (10-18%)
    assert dist_a["gap_tier"] == "Moderate (10-18%)"

    ru_out = _run_pipeline("rural_urban_mapper.py", "rural_urban_reducer.py", SAMPLE_CSV)
    by_state = {r["state"]: r for r in ru_out}
    assert by_state["StateA"]["rural_percentage"] == 60.0
    assert by_state["StateA"]["urban_percentage"] == 40.0


def test_large_indian_numbers_in_reducers():
    # Over 100 Crore population
    kv = "IndiaTest\t1210854977,623270258,587584719,833748852,377106125,640,3287263.0\n"
    res = _run_script("population_reducer.py", kv)
    assert res.returncode == 0
    row = json.loads(res.stdout.strip().split("\t", 1)[1])
    assert row["total_population"] == 1210854977
    assert row["male_population"] + row["female_population"] == row["total_population"]
