import { createDbClient } from "@simulator-ikpa/db";
import { createFileRoute } from "@tanstack/react-router";
import { cleanupExpiredDemoSandboxes } from "@/server/demo.server";
import { verifyJobSecret } from "@/server/jobs/handler";
import { alertJobFailure } from "@/server/ops-alert.server";

// DEMO-01: hourly scheduler call removes demo sandboxes older than 24 hours.
export const Route = createFileRoute("/api/jobs/demo/cleanup")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				if (!verifyJobSecret(request.headers)) {
					return Response.json({ code: "INVALID_JOB_SECRET" }, { status: 401 });
				}
				const dbUrl = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
				if (!dbUrl) return Response.json({ code: "NO_DB" }, { status: 500 });
				try {
					const removed = await cleanupExpiredDemoSandboxes(createDbClient(dbUrl));
					return Response.json(removed);
				} catch {
					await alertJobFailure("demo/cleanup", 500, "UNKNOWN");
					return Response.json({ code: "UNKNOWN" }, { status: 500 });
				}
			},
		},
	},
});
