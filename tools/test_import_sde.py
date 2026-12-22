import unittest

from import_sde import build_export


def named(name):
    return {"en": name}


class BuildExportTests(unittest.TestCase):
    def setUp(self):
        self.market_groups = [
            {"marketGroupID": 1, "name": named("Planetary Materials")},
            {"marketGroupID": 2, "parentGroupID": 1, "name": named("Raw Planetary Materials")},
            {"marketGroupID": 3, "parentGroupID": 1, "name": named("Processed Planetary Materials")},
            {"marketGroupID": 4, "parentGroupID": 1, "name": named("Refined Planetary Materials")},
            {"marketGroupID": 5, "parentGroupID": 1, "name": named("Specialized Planetary Materials")},
            {"marketGroupID": 6, "parentGroupID": 1, "name": named("Advanced Planetary Materials")},
            {"marketGroupID": 7, "parentGroupID": 2, "name": named("Nested raw group")},
        ]
        self.types = [
            {"typeID": 10, "marketGroupID": 2, "name": named("Raw A"), "volume": 1},
            {"typeID": 11, "marketGroupID": 7, "name": named("Raw B"), "volume": 2},
            {"typeID": 20, "marketGroupID": 3, "name": named("Processed A"), "volume": 3},
            {"typeID": 30, "marketGroupID": 4, "name": named("Refined A"), "volume": 4},
            {"typeID": 40, "marketGroupID": 5, "name": named("Specialized A"), "volume": 5},
            {"typeID": 50, "marketGroupID": 6, "name": named("Advanced A"), "volume": 6},
            {"typeID": 99, "name": named("Unrelated")},
        ]
        self.schematics = [
            {
                "schematicID": 100,
                "name": named("Test schematic"),
                "cycleTime": 3600,
                "types": [
                    {"typeID": 10, "isInput": True, "quantity": 40},
                    {"typeID": 20, "isInput": False, "quantity": 5},
                ],
            },
            {
                "schematicID": 101,
                "name": named("Unrelated schematic"),
                "cycleTime": 3600,
                "types": [{"typeID": 99, "isInput": False, "quantity": 1}],
            },
        ]

    def test_includes_every_tier_nested_commodity_and_related_schematic(self):
        result = build_export("test-release", self.market_groups, self.types, self.schematics)

        self.assertEqual(
            {tier: len(items) for tier, items in result["tiers"].items()},
            {"P0": 2, "P1": 1, "P2": 1, "P3": 1, "P4": 1},
        )
        self.assertEqual([item["schematicId"] for item in result["schematics"]], [100])
        self.assertEqual(result["schematics"][0]["inputs"][0]["name"], "Raw A")
        self.assertEqual(result["schematics"][0]["outputs"][0]["name"], "Processed A")

    def test_fails_when_a_tier_group_is_missing(self):
        market_groups = self.market_groups[:-2]

        with self.assertRaisesRegex(ValueError, "missing planetary material tiers"):
            build_export("test-release", market_groups, self.types, self.schematics)

    def test_fails_when_a_schematic_references_an_unknown_type(self):
        self.schematics[0]["types"][0]["typeID"] = 404

        with self.assertRaisesRegex(ValueError, "references unknown type 404"):
            build_export("test-release", self.market_groups, self.types, self.schematics)


if __name__ == "__main__":
    unittest.main()
