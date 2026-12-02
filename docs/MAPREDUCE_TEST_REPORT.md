# CensusLens — MapReduce & Mathematical Validation Report

## 1. Hadoop / HDFS Infrastructure Check

| Check | Command | Outcome | Notes |
|---|---|---|---|
| Hadoop Binary | `where hadoop` | **BLOCKED** | `hadoop` is not installed on this Windows host. |
| HDFS Connectivity | `where hdfs` | **BLOCKED** | HDFS NameNode/DataNode services are not present in this environment. |
| Java Runtime | `where java` | **BLOCKED** | No JDK/JRE installed on host. |
| Local Streaming Execution | `python mapper.py \| sort \| python reducer.py` | **PASSED** | Executed via `backend/app/mapreduce_runner.py` with identical Hadoop Streaming stdin/stdout TSV protocol. |

---

## 2. Independent Mapper & Reducer Unit Tests (`backend/tests/test_mapreduce_units.py`)

| Test Case | Scope | Result |
|---|---|---|
| `test_population_mapper_and_malformed_rows` | Header skip, valid KV emission, malformed/missing-state skip & `stderr` counter | **PASSED** |
| `test_population_reducer_and_zero_division_safety` | Zero male pop, zero total pop, zero area handling without `ZeroDivisionError` | **PASSED** |
| `test_population_pipeline_exact_math` | State grouping, sums (`StateA=3000`, `StateB=1500`, `Total=4500`), density (`10.0`) | **PASSED** |
| `test_literacy_pipeline_effective_rate_numerator_denominator` | Aggregated `3250 / 4500 * 100 = 72.22%` (verifies no regional rate averaging) | **PASSED** |
| `test_literacy_mapper_7_plus_exclusion` | Excludes `0–6` child population from denominator (`600 / 800 = 75.00%`) | **PASSED** |
| `test_gender_gap_and_rural_urban_pipelines` | Gender literacy gap tier (`Moderate (10-18%)`) & rural/urban split (`60% / 40%`) | **PASSED** |
| `test_large_indian_numbers_in_reducers` | Handles `1,21,08,54,977` national totals without overflow | **PASSED** |

---

## 3. Census 2011 Dataset Mathematical Verification
- **Total Population (35 States/UTs, 198 districts)**: `1,210,854,977` (`1,21,08,54,977`)
- **Male Population**: `623,270,258` (`51.47%`)
- **Female Population**: `587,584,719` (`48.53%`), `Male + Female = Total`
- **Effective Literacy Denominator (Age 7+)**: `Total - (Male_0_6 + Female_0_6)`
- **Historical Baseline Comparison (2011 vs 2001)**: Computed dynamically from `india_census_2001.csv` (`1,028,737,436`, `+17.70%` population growth).
