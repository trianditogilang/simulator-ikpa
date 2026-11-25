import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

/**
 * Structured logs on stdout (ADR-008, F13-11): one JSON object per line, read
 * from `docker compose logs` and rotated by the Docker log driver on the VPS.
 * Callers pass only fields that are safe to keep: never headers, cookies,
 * query strings, bodies, recipients, or amounts.
 */
export function logEvent(
	event: string,
	fields: Record<string, string | number | boolean | null | undefined> = {},
	level: "info" | "warn" | "error" = "info",
) {
	const line = JSON.stringify({
		ts: new Date().toISOString(),
		level,
		event,
		requestId: currentRequestId(),
		...fields,
	});
	if (level === "error") console.error(line);
	else console.log(line);
}

const requestContext = new AsyncLocalStorage<{ requestId: string }>();

/** ID of the request being handled, shared by its log line and audit rows. */
export function currentRequestId(): string | undefined {
	return requestContext.getStore()?.requestId;
}

/**
 * Runs one request with its own ID and logs method, path (without the query
 * string), status, and duration once it finishes. The ID is returned in the
 * `x-request-id` response header so a user can quote it in a report.
 */
export async function withRequestLog<T extends { response: Response }>(
	request: Request,
	next: () => T | Promise<T>,
): Promise<T> {
	const requestId = randomUUID();
	const started = performance.now();
	const fields = { method: request.method, path: new URL(request.url).pathname };
	return requestContext.run({ requestId }, async () => {
		try {
			const result = await next();
			const status = result.response.status;
			const durationMs = Math.round(performance.now() - started);
			logEvent("request", { ...fields, status, durationMs }, status >= 500 ? "error" : "info");
			try {
				result.response.headers.set("x-request-id", requestId);
			} catch {
				// Redirect responses have immutable headers; the log line still has the ID.
			}
			return result;
		} catch (error) {
			const durationMs = Math.round(performance.now() - started);
			logEvent("request", { ...fields, status: 500, durationMs, error: (error as Error)?.name ?? "Error" }, "error");
			throw error;
		}
	});
}
