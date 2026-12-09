import { describe, expect, it, vi } from "vitest";
import { sendMail } from "./mailer.server";

const transportSend = vi.fn(async () => ({ messageId: "m1" }));
vi.mock("nodemailer", () => ({
	default: { createTransport: () => ({ sendMail: transportSend }) },
}));

describe("sendMail demo guard (DEMO-01)", () => {
	it("never sends to a demo account and drops demo addresses from a mixed list", async () => {
		process.env.NOTIFICATION_SENDER_EMAIL = "notifikasi@example.test";

		expect(await sendMail({ to: "demo-ab12cd34@demo.invalid", subject: "s", text: "t" })).toBe("");
		expect(transportSend).not.toHaveBeenCalled();

		await sendMail({ to: ["DEMO-X@Demo.Invalid", "op@example.test"], subject: "s", text: "t" });
		expect(transportSend).toHaveBeenCalledWith(
			expect.objectContaining({
				from: { name: "Simulator IKPA", address: "notifikasi@example.test" },
				to: ["op@example.test"],
			}),
		);
	});
});
