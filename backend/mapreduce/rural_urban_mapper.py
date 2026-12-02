#!/usr/bin/env python3
"""Hadoop Streaming compatible Mapper for Rural vs Urban Distribution Analysis."""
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
            rural_pop = int(float(row.get("Rural_Population") or 0))
            urban_pop = int(float(row.get("Urban_Population") or 0))
            m_0_6 = int(float(row.get("Male_Population_0_6") or 0))
            f_0_6 = int(float(row.get("Female_Population_0_6") or 0))
            pop_7 = max(0, total_pop - (m_0_6 + f_0_6))
            lit_pop = int(float(row.get("Literate_Population") or 0))

            print(f"{state}\t{rural_pop},{urban_pop},{total_pop},{lit_pop},{pop_7},1")
            emitted += 1
        except (ValueError, TypeError):
            skipped += 1
    sys.stderr.write(
        f"[MAPPER] rural_urban_mapper completed: emitted_kv={emitted}, skipped_rows={skipped}\n"
    )


if __name__ == "__main__":
    main()
