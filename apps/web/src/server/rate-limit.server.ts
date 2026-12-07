/**
 * Fixed-window counter per key (F13-10). Login, sign-up and OTP are limited by
 * Better Auth (auth.server.ts); this covers server functions, upload and export.
 * ponytail: in-memory, valid while the app runs as one process (docker-compose.yml);
 * move to the auth_rate_limits table if the app is scaled out.
 */
const windows = new Map<string, { start: number; count: number }>();

/** Returns false once `key` has been hit more than `max` times in `windowMs`. */
export function hitRateLimit(key: string, max: number, windowMs: number, now = Date.now()): boolean {
	const entry = windows.get(key);
	if (!entry || now - entry.start >= windowMs) {
		if (windows.size > 10_000) {
			for (const [k, v] of windows) if (now - v.start >= windowMs) windows.delete(k);
		}
		windows.set(key, { start: now, count: 1 });
		return true;
	}
	entry.count += 1;
	return entry.count <= max;
}

/** Client IP as set by Caddy, the same header Better Auth trusts. */
export function clientIp(request: Request): string {
	return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Throws a user-facing error when a heavy operation is repeated too often. */
export function assertRateLimit(key: string, max: number, windowMs: number) {
	if (!hitRateLimit(key, max, windowMs)) {
		throw new Error("Terlalu banyak permintaan. Coba lagi beberapa saat lagi.");
	}
}
