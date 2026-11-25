import { createMiddleware, createStart } from "@tanstack/react-start";
import { withRequestLog } from "@/server/request-log.server";

// Sessions are verified per request by Better Auth (server/auth.server.ts).
// The only global middleware gives every request an ID and one structured log
// line (F13-11).
const requestLog = createMiddleware().server(({ request, next }) =>
	withRequestLog(request, () => next()),
);

export const startInstance = createStart(() => ({
	requestMiddleware: [requestLog],
}));

export const start = startInstance;
