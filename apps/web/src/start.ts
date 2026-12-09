import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { clientIp, hitRateLimit } from "@/server/rate-limit.server";
import { logEvent, withRequestLog } from "@/server/request-log.server";

// Sessions are verified per request by Better Auth (server/auth.server.ts).
// Global middleware: request ID + one structured log line (F13-11), then CSRF
// and a per-IP limit for server functions (F13-10).
const requestLog = createMiddleware().server(({ request, next }) =>
	withRequestLog(request, () => next()),
);

// Caddy forwards plain HTTP, so the request URL is not the public origin; browsers
// send Sec-Fetch-Site, which is checked first.
const csrf = createCsrfMiddleware({
	filter: (ctx) => ctx.handlerType === "serverFn",
	origin: process.env.APP_URL,
});

// ponytail: loose because satker offices share one NAT address; heavy calls
// (upload, export) have their own tighter limit per satker.
const SERVER_FN_MAX_PER_MINUTE = 300;
const serverFnRateLimit = createMiddleware().server(({ request, handlerType, next }) => {
	if (handlerType !== "serverFn") return next();
	if (hitRateLimit(`serverFn:${clientIp(request)}`, SERVER_FN_MAX_PER_MINUTE, 60_000)) return next();
	logEvent("rate_limited", { path: new URL(request.url).pathname }, "warn");
	return new Response("Terlalu banyak permintaan. Coba lagi beberapa saat lagi.", {
		status: 429,
		headers: { "retry-after": "60" },
	});
});

export const startInstance = createStart(() => ({
	requestMiddleware: [requestLog, csrf, serverFnRateLimit],
}));

export const start = startInstance;
