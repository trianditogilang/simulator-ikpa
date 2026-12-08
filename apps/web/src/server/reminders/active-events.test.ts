import { describe, expect, it } from "vitest";
import {
	buildOutputReportEvent,
	buildRevolvingEvents,
	previousMonth,
} from "./active-events.queries";

const cal = { holidays: [], workdays: [] };
const output5Hk = { type: "workdays_after_month_end" as const, workdays: 5 };
const gup30 = { type: "monthly_revolving" as const, days: 30 };

describe("UAT-15 reminder events from satker data", () => {
	it("reports the last finished month", () => {
		expect(previousMonth("2026-12-08")).toEqual({ year: 2026, month: 11 });
		expect(previousMonth("2027-01-05")).toEqual({ year: 2026, month: 12 });
	});

	it("Output deadline is the 5th workday after month end (policy formula)", () => {
		const open = buildOutputReportEvent(output5Hk, 2026, 11, [], "2026-12-03", cal);
		expect(open.deadlineDate).toBe("2026-12-07");
		expect(open.daysRemaining).toBe(2);
		expect(open.status).toBe("urgent");

		const late = buildOutputReportEvent(output5Hk, 2026, 11, [], "2026-12-08", cal);
		expect(late.status).toBe("overdue");
		expect(late.daysRemaining).toBe(-1);

		const done = buildOutputReportEvent(
			output5Hk,
			2026,
			11,
			[{ reportedAt: new Date("2026-12-04T03:00:00Z"), confirmed: true }],
			"2026-12-08",
			cal,
		);
		expect(done.status).toBe("completed");
		expect(done.statusLabel).toBe("Terkonfirmasi (1 RO)");

		const unconfirmed = buildOutputReportEvent(
			output5Hk,
			2026,
			11,
			[{ reportedAt: null, confirmed: false }],
			"2026-12-08",
			cal,
		);
		expect(unconfirmed.status).toBe("overdue");
	});

	it("GUP counts from the last UP/GUP SP2D; PTUP only while a TUP is open", () => {
		const events = buildRevolvingEvents(
			gup30,
			[
				{ type: "UP", sp2dAt: "2026-11-20" },
				{ type: "GUP", sp2dAt: "2026-11-25" },
				{ type: "TUP", sp2dAt: "2026-11-01" },
			],
			"2026-12-08",
			cal,
		);
		const gup = events.find((e) => e.id.startsWith("evt-gup-"));
		const ptup = events.find((e) => e.id.startsWith("evt-ptup-"));
		expect(gup?.deadlineDate).toBe("2026-12-25");
		expect(gup?.daysRemaining).toBe(17);
		expect(gup?.status).toBe("safe");
		expect(ptup?.deadlineDate).toBe("2026-12-01");
		expect(ptup?.status).toBe("overdue");

		const closed = buildRevolvingEvents(
			gup30,
			[
				{ type: "TUP", sp2dAt: "2026-11-01" },
				{ type: "PTUP", sp2dAt: "2026-11-20" },
			],
			"2026-12-08",
			cal,
		);
		expect(closed).toEqual([]);
	});
});
