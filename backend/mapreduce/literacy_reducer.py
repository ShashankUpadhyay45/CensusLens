#!/usr/bin/env python3
"""Hadoop Streaming compatible Reducer for Effective Literacy Rate Analysis."""
import json
import sys


def emit_record(
    state: str,
    pop_7: int,
    male_7: int,
    female_7: int,
    lit_total: int,
    lit_male: int,
    lit_female: int,
    districts: int,
) -> None:
    overall_rate = round((lit_total / pop_7) * 100, 2) if pop_7 > 0 else 0.0
    male_rate = round((lit_male / male_7) * 100, 2) if male_7 > 0 else 0.0
    female_rate = round((lit_female / female_7) * 100, 2) if female_7 > 0 else 0.0
    gap = round(male_rate - female_rate, 2)
    payload = {
        "state": state,
        "population_7_plus": pop_7,
        "male_7_plus": male_7,
        "female_7_plus": female_7,
        "literate_population": lit_total,
        "male_literate": lit_male,
        "female_literate": lit_female,
        "overall_literacy_rate": overall_rate,
        "male_literacy_rate": male_rate,
        "female_literacy_rate": female_rate,
        "gender_literacy_gap": gap,
        "district_count": districts,
    }
    print(f"{state}\t{json.dumps(payload)}")


def main() -> None:
    current_state = None
    sums = [0, 0, 0, 0, 0, 0, 0]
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
        nums = [int(x) for x in parts]

        if current_state is not None and state != current_state:
            emit_record(current_state, *sums)
            keys_reduced += 1
            sums = [0, 0, 0, 0, 0, 0, 0]

        current_state = state
        for i in range(7):
            sums[i] += nums[i]

    if current_state is not None:
        emit_record(current_state, *sums)
        keys_reduced += 1

    sys.stderr.write(
        f"[REDUCER] literacy_reducer completed: input_kv={input_kv}, output_keys={keys_reduced}\n"
    )


if __name__ == "__main__":
    main()
