#!/usr/bin/env python3
"""Hadoop Streaming compatible Mapper for District & State Gender Literacy Gap Analysis."""
import csv
import sys


def main() -> None:
    reader = csv.DictReader(sys.stdin)
    emitted = 0
    skipped = 0
    for row in reader:
        try:
            state = (row.get("State") or "").strip()
            district = (row.get("District") or "State Total").strip()
            if not state:
                skipped += 1
                continue
            male_pop = int(float(row.get("Male_Population") or 0))
            female_pop = int(float(row.get("Female_Population") or 0))
            m_0_6 = int(float(row.get("Male_Population_0_6") or 0))
            f_0_6 = int(float(row.get("Female_Population_0_6") or 0))
            male_7 = max(0, male_pop - m_0_6)
            female_7 = max(0, female_pop - f_0_6)
            lit_male = int(float(row.get("Male_Literate") or 0))
            lit_female = int(float(row.get("Female_Literate") or 0))

            print(
                f"{state}|{district}\t{male_7},{female_7},{lit_male},{lit_female},{male_pop},{female_pop}"
            )
            emitted += 1
        except (ValueError, TypeError):
            skipped += 1
    sys.stderr.write(
        f"[MAPPER] gender_gap_mapper completed: emitted_kv={emitted}, skipped_rows={skipped}\n"
    )


if __name__ == "__main__":
    main()
