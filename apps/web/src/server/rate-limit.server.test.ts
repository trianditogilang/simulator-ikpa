import { describe, expect, it } from "vitest";
import { clientIp, hitRateLimit } from "./rate-limit.server";

describe("hitRateLimit", () => {
	it("allows up to max hits per window, then resets", () => {
		const key = `test-${Math.random()}`;
		expect(hitRateLimit(key, 2, 1000, 0)).toBe(true);
		expect(hitRateLimit(key, 2, 1000, 10)).toBe(true);
		expect(hitRateLimit(key, 2, 1000, 20)).toBe(false);
		expect(hitRateLimit(key, 2, 1000, 1000)).toBe(true);
	});

	it("reads the first x-forwarded-for address", () => {
		const request = new Request("http://app", { headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.2" } });
		expect(clientIp(request)).toBe("203.0.113.7");
	});
});
