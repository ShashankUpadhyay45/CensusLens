#!/usr/bin/env python3
"""Hadoop Streaming compatible Reducer for Gender Literacy Gap Analysis."""
import json
import sys


def classify_gap(gap: float) -> str:
    if gap < 10.0:
        return "Low (<10%)"
    if gap <= 18.0:
        return "Moderate (10-18%)"
    return "High (>18%)"


def emit_record(
    key: str,
    male_7: int,
    female_7: int,
    lit_male: int,
    lit_female: int,
    male_pop: int,
    female_pop: int,
) -> None:
    state, district = key.split("|", 1) if "|" in key else (key, "All")
    m_rate = round((lit_male / male_7) * 100, 2) if male_7 > 0 else 0.0
    f_rate = round((lit_female / female_7) * 100, 2) if female_7 > 0 else 0.0
    gap = round(m_rate - f_rate, 2)
    sex_ratio = round((female_pop / male_pop) * 1000, 1) if male_pop > 0 else 0.0
    payload = {
        "state": state,
        "district": district,
        "male_literacy_rate": m_rate,
        "female_literacy_rate": f_rate,
        "gender_literacy_gap": gap,
        "gap_tier": classify_gap(gap),
        "sex_ratio": sex_ratio,
    }
    print(f"{key}\t{json.dumps(payload)}")


def main() -> None:
    current_key = None
    sums = [0, 0, 0, 0, 0, 0]
    keys_reduced = 0
    input_kv = 0

    for line in sys.stdin:
        line = line.strip()
        if not line or "\t" not in line:
            continue
        input_kv += 1
        key, values = line.split("\t", 1)
        parts = values.split(",")
        if len(parts) != 6:
            continue
        nums = [int(x) for x in parts]

        if current_key is not None and key != current_key:
            emit_record(current_key, *sums)
            keys_reduced += 1
            sums = [0, 0, 0, 0, 0, 0]

        current_key = key
        for i in range(6):
            sums[i] += nums[i]

    if current_key is not None:
        emit_record(current_key, *sums)
        keys_reduced += 1

    sys.stderr.write(
        f"[REDUCER] gender_gap_reducer completed: input_kv={input_kv}, output_keys={keys_reduced}\n"
    )


if __name__ == "__main__":
    main()
