import { sendMail } from "./mailer.server";
import { currentRequestId, logEvent } from "./request-log.server";

/**
 * Operations alert (ADR-008, F13-11): always one `ops_alert` log line, plus an
 * email to ALERT_EMAIL (comma-separated) when it is set. Never throws, so a
 * failing alert cannot break the job or action that raised it. When SMTP
 * itself is down the email fails too; the log line is the fallback.
 */
export async function sendOpsAlert(
	subject: string,
	lines: string[],
): Promise<boolean> {
	logEvent("ops_alert", { subject }, "warn");
	const to = (process.env.ALERT_EMAIL ?? "")
		.split(",")
		.map((address) => address.trim())
		.filter(Boolean);
	if (to.length === 0) return false;
	try {
		await sendMail({
			to,
			subject: `[Simulator IKPA] ${subject}`,
			text: [...lines, "", `Waktu: ${new Date().toISOString()}`, `Request ID: ${currentRequestId() ?? "-"}`].join("\n"),
		});
		return true;
	} catch {
		logEvent("ops_alert_failed", { subject }, "error");
		return false;
	}
}

/** Alert when at least this share of one batch's deliveries failed. */
export const DELIVERY_FAILURE_ALERT_RATE = 0.1;

export function deliveryFailureNeedsAlert(sent: number, failed: number): boolean {
	return failed > 0 && failed / (sent + failed) >= DELIVERY_FAILURE_ALERT_RATE;
}

/** Job route failures other than a rejected secret (401) are alerted. */
export async function alertJobFailure(job: string, status: number, code: string) {
	if (status === 401) return;
	await sendOpsAlert(`Job ${job} gagal`, [`Job: ${job}`, `Status: ${status}`, `Kode: ${code}`]);
}
