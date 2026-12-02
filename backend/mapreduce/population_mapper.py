#!/usr/bin/env python3
"""Hadoop Streaming compatible Mapper for State-wise Population Aggregation."""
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
            rural_pop = int(float(row.get("Rural_Population") or 0))
            urban_pop = int(float(row.get("Urban_Population") or 0))
            area = float(row.get("Area_Sq_Km") or 0.0)
            print(
                f"{state}\t{total_pop},{male_pop},{female_pop},{rural_pop},{urban_pop},1,{area}"
            )
            emitted += 1
        except (ValueError, TypeError):
            skipped += 1
    sys.stderr.write(
        f"[MAPPER] population_mapper completed: emitted_kv={emitted}, skipped_rows={skipped}\n"
    )


if __name__ == "__main__":
    main()
