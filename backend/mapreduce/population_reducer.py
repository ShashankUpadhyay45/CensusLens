#!/usr/bin/env python3
"""Hadoop Streaming compatible Reducer for State-wise Population Aggregation."""
import json
import sys


def emit_record(
    state: str,
    total_pop: int,
    male_pop: int,
    female_pop: int,
    rural_pop: int,
    urban_pop: int,
    districts: int,
    area: float,
) -> None:
    sex_ratio = round((female_pop / male_pop) * 1000, 1) if male_pop > 0 else 0.0
    urban_pct = round((urban_pop / total_pop) * 100, 2) if total_pop > 0 else 0.0
    rural_pct = round((rural_pop / total_pop) * 100, 2) if total_pop > 0 else 0.0
    density = round(total_pop / area, 1) if area > 0 else 0.0
    payload = {
        "state": state,
        "total_population": total_pop,
        "male_population": male_pop,
        "female_population": female_pop,
        "rural_population": rural_pop,
        "urban_population": urban_pop,
        "district_count": districts,
        "area_sq_km": round(area, 2),
        "sex_ratio": sex_ratio,
        "urban_percentage": urban_pct,
        "rural_percentage": rural_pct,
        "population_density": density,
    }
    print(f"{state}\t{json.dumps(payload)}")


def main() -> None:
    current_state = None
    sums = [0, 0, 0, 0, 0, 0, 0.0]
    keys_reduced = 0
    input_kv = 0

    for line in sys.stdin:
        line = line.strip()
        if not line or "\t" not in line:
            continue
        input_kv += 1
        state, values = line.split("\t", 1)
        parts = values.split(",")
        if len(parts) != 7:
            continue
        t_pop, m_pop, f_pop, r_pop, u_pop, d_cnt = (int(parts[i]) for i in range(6))
        area = float(parts[6])

        if current_state is not None and state != current_state:
            emit_record(current_state, *sums)
            keys_reduced += 1
            sums = [0, 0, 0, 0, 0, 0, 0.0]

        current_state = state
        sums[0] += t_pop
        sums[1] += m_pop
        sums[2] += f_pop
        sums[3] += r_pop
        sums[4] += u_pop
        sums[5] += d_cnt
        sums[6] += area

    if current_state is not None:
        emit_record(current_state, *sums)
        keys_reduced += 1

    sys.stderr.write(
        f"[REDUCER] population_reducer completed: input_kv={input_kv}, output_keys={keys_reduced}\n"
    )


if __name__ == "__main__":
    main()
