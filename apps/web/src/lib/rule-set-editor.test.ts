import { default2026RuleSet } from "@simulator-ikpa/ikpa-engine";
import { describe, expect, it } from "vitest";
import {
	diffRuleSetConfigs,
	setAtPath,
	validateRuleSetConfig,
} from "./rule-set-editor";

describe("rule set editor (UAT-06)", () => {
	it("accepts the default 2026 rule set", () => {
		expect(validateRuleSetConfig(default2026RuleSet)).toEqual([]);
	});

	it("reports weight totals in Indonesian on the right tab", () => {
		const config = setAtPath(default2026RuleSet, ["weights", "output_achievement"], "23");
		expect(validateRuleSetConfig(config)).toEqual([
			{ section: "weights", message: "Bobot indikator berjumlah 98, harus 100." },
		]);
	});

	it("flags non-numeric input and overlapping buckets", () => {
		const bad = setAtPath(default2026RuleSet, ["kkpTargets", "2"], "lima");
		expect(validateRuleSetConfig(bad)[0]).toMatchObject({ section: "kkp" });
		expect(validateRuleSetConfig(bad)[0].message).toContain("harus berupa angka");

		const overlap = setAtPath(default2026RuleSet, ["dipaRevisionBuckets", 0, "max"], "2");
		expect(validateRuleSetConfig(overlap)).toEqual([
			expect.objectContaining({ section: "dipa", message: expect.stringContaining("tumpang tindih") }),
		]);
	});

	it("summarises changed values with readable labels", () => {
		const changed = setAtPath(
			setAtPath(default2026RuleSet, ["absorptionTargets", "52", "1"], "20"),
			["dispensationBuckets"],
			default2026RuleSet.dispensationBuckets.slice(0, 4),
		);
		const diff = diffRuleSetConfigs(default2026RuleSet, changed);
		expect(diff).toContainEqual({
			label: "Target penyerapan kumulatif (%) › Belanja Barang (52) › TW I",
			from: "15",
			to: "20",
		});
		expect(diff.filter((d) => d.to === "(dihapus)")).toHaveLength(5);
		expect(diffRuleSetConfigs(default2026RuleSet, default2026RuleSet)).toEqual([]);
	});

	it("updates a nested value without mutating the original", () => {
		const next = setAtPath(default2026RuleSet, ["dipaRevisionBuckets", 1, "score"], "95");
		expect(next.dipaRevisionBuckets[1].score).toBe("95");
		expect(default2026RuleSet.dipaRevisionBuckets[1].score).toBe("100");
	});
});
