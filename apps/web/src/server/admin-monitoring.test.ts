import { describe, expect, it } from "vitest";
import { weakestIndicatorLabel } from "./admin-monitoring";

describe("Admin monitoring risk factor (UAT F13-13)", () => {
	it("names the lowest weighted indicator and ignores the Dispensasi deduction", () => {
		expect(
			weakestIndicatorLabel({ rpd_deviation: 70.5, up_tup: 53.13, spm_dispensasi: 0 }),
		).toBe("UP/TUP & KKP");
	});

	it("has no risk factor without indicator data", () => {
		expect(weakestIndicatorLabel({ spm_dispensasi: 0 })).toBeNull();
	});
});
