#!/usr/bin/env python3
"""Hadoop Streaming compatible Reducer for Rural vs Urban Distribution Analysis."""
import json
import sys


def emit_record(
    state: str,
    rural_pop: int,
    urban_pop: int,
    total_pop: int,
    lit_pop: int,
    pop_7: int,
    districts: int,
) -> None:
    rural_pct = round((rural_pop / total_pop) * 100, 2) if total_pop > 0 else 0.0
    urban_pct = round((urban_pop / total_pop) * 100, 2) if total_pop > 0 else 0.0
    lit_rate = round((lit_pop / pop_7) * 100, 2) if pop_7 > 0 else 0.0
    payload = {
        "state": state,
        "rural_population": rural_pop,
        "urban_population": urban_pop,
        "total_population": total_pop,
        "rural_percentage": rural_pct,
        "urban_percentage": urban_pct,
        "overall_literacy_rate": lit_rate,
        "district_count": districts,
    }
    print(f"{state}\t{json.dumps(payload)}")


def main() -> None:
    current_state = None
    sums = [0, 0, 0, 0, 0, 0]
    keys_reduced = 0
    input_kv = 0

    for line in sys.stdin:
        line = line.strip()
        if not line or "\t" not in line:
            continue
        input_kv += 1
        state, values = line.split("\t", 1)
        parts = values.split(",")
        if len(parts) != 6:
            continue
        nums = [int(x) for x in parts]

        if current_state is not None and state != current_state:
            emit_record(current_state, *sums)
            keys_reduced += 1
            sums = [0, 0, 0, 0, 0, 0]

        current_state = state
        for i in range(6):
            sums[i] += nums[i]

    if current_state is not None:
        emit_record(current_state, *sums)
        keys_reduced += 1

    sys.stderr.write(
        f"[REDUCER] rural_urban_reducer completed: input_kv={input_kv}, output_keys={keys_reduced}\n"
    )


if __name__ == "__main__":
    main()
