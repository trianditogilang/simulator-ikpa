import { afterEach, describe, expect, it, vi } from "vitest";
import { sendMail } from "./mailer.server";
import { alertJobFailure, deliveryFailureNeedsAlert, sendOpsAlert } from "./ops-alert.server";
import { currentRequestId, withRequestLog } from "./request-log.server";

vi.mock("./mailer.server", () => ({ sendMail: vi.fn() }));

const originalAlertEmail = process.env.ALERT_EMAIL;

afterEach(() => {
	if (originalAlertEmail === undefined) delete process.env.ALERT_EMAIL;
	else process.env.ALERT_EMAIL = originalAlertEmail;
	vi.restoreAllMocks();
	vi.mocked(sendMail).mockReset();
});

function captureLogs() {
	const lines: string[] = [];
	vi.spyOn(console, "log").mockImplementation((line) => lines.push(String(line)));
	vi.spyOn(console, "error").mockImplementation((line) => lines.push(String(line)));
	return lines;
}

describe("withRequestLog (F13-11)", () => {
	it("logs one JSON line without query, cookie, or authorization and shares the ID", async () => {
		const lines = captureLogs();
		const request = new Request("http://127.0.0.1/api/auth/sign-in?token=SECRET_QUERY", {
			method: "POST",
			headers: { cookie: "session=SECRET_COOKIE", authorization: "Bearer SECRET_BEARER" },
		});
		let idInside: string | undefined;
		const result = await withRequestLog(request, async () => {
			idInside = currentRequestId();
			return { response: new Response("SECRET_BODY", { status: 201 }) };
		});

		expect(lines).toHaveLength(1);
		expect(lines[0]).not.toMatch(/SECRET_/);
		const entry = JSON.parse(lines[0]);
		expect(entry).toMatchObject({ event: "request", method: "POST", path: "/api/auth/sign-in", status: 201 });
		expect(entry.requestId).toBe(idInside);
		expect(result.response.headers.get("x-request-id")).toBe(idInside);
		expect(currentRequestId()).toBeUndefined();
	});

	it("keeps a redirect working although its headers are immutable", async () => {
		captureLogs();
		const result = await withRequestLog(new Request("http://127.0.0.1/operator"), async () => ({
			response: Response.redirect("http://127.0.0.1/", 307),
		}));
		expect(result.response.status).toBe(307);
	});
});

describe("sendOpsAlert (F13-11)", () => {
	it("only logs when ALERT_EMAIL is unset", async () => {
		delete process.env.ALERT_EMAIL;
		const lines = captureLogs();
		expect(await sendOpsAlert("Job reminders/daily gagal", ["Kode: X"])).toBe(false);
		expect(sendMail).not.toHaveBeenCalled();
		expect(JSON.parse(lines[0])).toMatchObject({ event: "ops_alert", level: "warn" });
	});

	it("emails every recipient and never logs them", async () => {
		process.env.ALERT_EMAIL = "ops-a@example.test, ops-b@example.test";
		const lines = captureLogs();
		expect(await sendOpsAlert("Import macet dihentikan", ["1 job"])).toBe(true);
		expect(vi.mocked(sendMail).mock.calls[0][0]).toMatchObject({
			to: ["ops-a@example.test", "ops-b@example.test"],
			subject: "[Simulator IKPA] Import macet dihentikan",
		});
		expect(lines.join("\n")).not.toMatch(/example\.test/);
	});

	it("does not throw when SMTP fails", async () => {
		process.env.ALERT_EMAIL = "ops@example.test";
		const lines = captureLogs();
		vi.mocked(sendMail).mockRejectedValueOnce(new Error("SMTP_SEND_FAILED"));
		expect(await sendOpsAlert("Job reminders/send gagal", [])).toBe(false);
		expect(JSON.parse(lines[1])).toMatchObject({ event: "ops_alert_failed", level: "error" });
	});

	it("alerts job failures but not a rejected secret", async () => {
		process.env.ALERT_EMAIL = "ops@example.test";
		captureLogs();
		await alertJobFailure("reminders/daily", 401, "INVALID_JOB_SECRET");
		expect(sendMail).not.toHaveBeenCalled();
		await alertJobFailure("reminders/daily", 503, "DELIVERY_PROVIDER_UNAVAILABLE");
		expect(vi.mocked(sendMail).mock.calls[0][0].subject).toBe("[Simulator IKPA] Job reminders/daily gagal");
	});

	it("alerts on a delivery batch with at least 10% failures", () => {
		expect(deliveryFailureNeedsAlert(0, 0)).toBe(false);
		expect(deliveryFailureNeedsAlert(19, 1)).toBe(false);
		expect(deliveryFailureNeedsAlert(9, 1)).toBe(true);
		expect(deliveryFailureNeedsAlert(0, 1)).toBe(true);
	});
});
