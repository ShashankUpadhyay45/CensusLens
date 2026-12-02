#!/usr/bin/env python3
"""Hadoop Streaming compatible Mapper for Effective Literacy Rate Analysis (Age 7+)."""
import csv
import sys


def main() -> None:
    reader = csv.DictReader(sys.stdin)
    emitted = 0
    skipped = 0
    for row in reader:
        try:
            state = (row.get("State") or "").strip()
            if not state:
                skipped += 1
                continue
            total_pop = int(float(row.get("Total_Population") or 0))
            male_pop = int(float(row.get("Male_Population") or 0))
            female_pop = int(float(row.get("Female_Population") or 0))
            m_0_6 = int(float(row.get("Male_Population_0_6") or 0))
            f_0_6 = int(float(row.get("Female_Population_0_6") or 0))
            pop_7_plus = max(0, total_pop - (m_0_6 + f_0_6))
            male_7_plus = max(0, male_pop - m_0_6)
            female_7_plus = max(0, female_pop - f_0_6)

            lit_total = int(float(row.get("Literate_Population") or 0))
            lit_male = int(float(row.get("Male_Literate") or 0))
            lit_female = int(float(row.get("Female_Literate") or 0))

            print(
                f"{state}\t{pop_7_plus},{male_7_plus},{female_7_plus},{lit_total},{lit_male},{lit_female},1"
            )
            emitted += 1
        except (ValueError, TypeError):
            skipped += 1
    sys.stderr.write(
        f"[MAPPER] literacy_mapper completed: emitted_kv={emitted}, skipped_rows={skipped}\n"
    )


if __name__ == "__main__":
    main()
