#!/usr/bin/env python3
"""Extract planetary commodity types and PI schematics from the EVE SDE."""

from __future__ import annotations

import argparse
import gzip
import json
import sys
from urllib.request import Request, urlopen

SDE_LATEST_URL = "https://sde.evetech.net/tranquility/latest/"
TIER_GROUPS = {
    "Raw Planetary Materials": "P0",
    "Processed Planetary Materials": "P1",
    "Refined Planetary Materials": "P2",
    "Specialized Planetary Materials": "P3",
    "Advanced Planetary Materials": "P4",
}


def _open_sde_url(url: str):
    request = Request(url, headers={"Accept-Encoding": "gzip"})
    return urlopen(request, timeout=60)


def read_json(url: str) -> dict:
    with _open_sde_url(url) as response:
        stream = gzip.GzipFile(fileobj=response) if response.headers.get("Content-Encoding") == "gzip" else response
        return json.load(stream)


def read_jsonl(url: str):
    with _open_sde_url(url) as response:
        stream = gzip.GzipFile(fileobj=response) if response.headers.get("Content-Encoding") == "gzip" else response
        for line_number, line in enumerate(stream, start=1):
            if line.strip():
                try:
                    yield json.loads(line)
                except json.JSONDecodeError as error:
                    raise ValueError(f"Invalid JSON in {url} at line {line_number}.") from error


def english_name(record: dict) -> str:
    name = record.get("name")
    if not isinstance(name, dict) or not name.get("en"):
        raise ValueError(f"Record {record!r} has no English name.")
    return name["en"]


def planetary_group_tiers(market_groups: list[dict]) -> dict[int, str]:
    groups_by_id = {group["marketGroupID"]: group for group in market_groups}
    if len(groups_by_id) != len(market_groups):
        raise ValueError("SDE market group IDs are not unique.")

    roots = [group for group in market_groups if english_name(group) == "Planetary Materials"]
    if len(roots) != 1:
        raise ValueError("Expected exactly one Planetary Materials market group.")
    root_id = roots[0]["marketGroupID"]

    children: dict[int, list[dict]] = {}
    for group in market_groups:
        parent_id = group.get("parentGroupID")
        if parent_id is not None:
            children.setdefault(parent_id, []).append(group)

    tier_roots = {
        english_name(group): group
        for group in children.get(root_id, [])
        if english_name(group) in TIER_GROUPS
    }
    if set(tier_roots) != set(TIER_GROUPS):
        missing = sorted(set(TIER_GROUPS) - set(tier_roots))
        raise ValueError(f"SDE is missing planetary material tiers: {', '.join(missing)}.")

    group_tiers: dict[int, str] = {}
    for group_name, tier in TIER_GROUPS.items():
        pending = [tier_roots[group_name]]
        while pending:
            group = pending.pop()
            group_id = group["marketGroupID"]
            previous_tier = group_tiers.get(group_id)
            if previous_tier is not None and previous_tier != tier:
                raise ValueError(f"Market group {group_id} belongs to multiple tiers.")
            group_tiers[group_id] = tier
            pending.extend(children.get(group_id, []))

    return group_tiers


def build_export(
    release: str,
    market_groups: list[dict],
    types: list[dict],
    schematics: list[dict],
) -> dict:
    group_tiers = planetary_group_tiers(market_groups)
    type_by_id = {item["typeID"]: item for item in types}
    if len(type_by_id) != len(types):
        raise ValueError("SDE type IDs are not unique.")

    tiers = {f"P{index}": [] for index in range(5)}
    for item in types:
        tier = group_tiers.get(item.get("marketGroupID"))
        if tier:
            tiers[tier].append(
                {
                    "typeId": item["typeID"],
                    "name": english_name(item),
                    "marketGroupId": item["marketGroupID"],
                    "volume": item.get("volume"),
                }
            )
    for tier_items in tiers.values():
        tier_items.sort(key=lambda item: (item["name"].casefold(), item["typeId"]))
    if any(not tier_items for tier_items in tiers.values()):
        raise ValueError("SDE import produced an empty P0-P4 tier.")

    commodity_ids = {
        item["typeId"]
        for tier_items in tiers.values()
        for item in tier_items
    }
    names_by_id = {type_id: english_name(item) for type_id, item in type_by_id.items()}
    imported_schematics = []
    for schematic in schematics:
        ingredients = schematic.get("types", [])
        outputs = [item for item in ingredients if not item["isInput"]]
        if not any(item["typeID"] in commodity_ids for item in outputs):
            continue

        def format_ingredients(is_input: bool) -> list[dict]:
            result = []
            for item in ingredients:
                if item["isInput"] == is_input:
                    type_id = item["typeID"]
                    if type_id not in names_by_id:
                        raise ValueError(
                            f"Schematic {schematic['schematicID']} references unknown type {type_id}."
                        )
                    result.append(
                        {
                            "typeId": type_id,
                            "name": names_by_id[type_id],
                            "quantity": item["quantity"],
                        }
                    )
            return sorted(result, key=lambda item: item["typeId"])

        imported_schematics.append(
            {
                "schematicId": schematic["schematicID"],
                "name": english_name(schematic),
                "cycleTimeSeconds": schematic["cycleTime"],
                "inputs": format_ingredients(True),
                "outputs": format_ingredients(False),
            }
        )
    imported_schematics.sort(key=lambda item: item["schematicId"])
    if not imported_schematics:
        raise ValueError("SDE import produced no planetary schematics.")

    return {
        "source": "EVE Online Static Data Export",
        "sourceUrl": f"https://sde.evetech.net/tranquility/{release}/",
        "release": release,
        "tiers": tiers,
        "schematics": imported_schematics,
    }


def import_latest_sde() -> dict:
    metadata = read_json(SDE_LATEST_URL)
    release = metadata["release"]
    tables = metadata.get("tables", {})
    required_tables = ("marketGroups", "types", "planetSchematics")
    missing = [table for table in required_tables if table not in tables]
    if missing:
        raise ValueError(f"SDE release {release} is missing tables: {', '.join(missing)}.")

    release_url = f"https://sde.evetech.net/tranquility/{release}/"
    return build_export(
        release,
        list(read_jsonl(f"{release_url}marketGroups.jsonl")),
        list(read_jsonl(f"{release_url}types.jsonl")),
        list(read_jsonl(f"{release_url}planetSchematics.jsonl")),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default="-", help="JSON output path, or '-' for stdout")
    args = parser.parse_args()

    exported = import_latest_sde()
    if args.output == "-":
        json.dump(exported, sys.stdout, ensure_ascii=False, indent=2)
        sys.stdout.write("\n")
    else:
        with open(args.output, "w", encoding="utf-8", newline="\n") as output_file:
            json.dump(exported, output_file, ensure_ascii=False, indent=2)
            output_file.write("\n")

    counts = ", ".join(f"{tier}={len(items)}" for tier, items in exported["tiers"].items())
    print(
        f"SDE {exported['release']}: {counts}; schematics={len(exported['schematics'])}",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
