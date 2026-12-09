import { uuidSchema } from "@simulator-ikpa/contracts";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { ActiveContextProvider } from "@/components/layout/active-context";
import { getAccessResolutionFn } from "@/server/access";

// DEMO-01: real kode satker is 6 digits; demo sandboxes use "DEMO-".
const DEMO_KODE_PREFIX = "DEMO-";

export const Route = createFileRoute("/operator")({
	validateSearch: (search) => ({
		org: uuidSchema.safeParse(search.org).success
			? String(search.org)
			: undefined,
	}),
	beforeLoad: async ({ search }) => {
		const access = await getAccessResolutionFn({
			data: search.org ? { requestedOrgId: search.org } : {},
		});

		if (access.status === "unauthenticated") {
			throw redirect({
				to: "/",
			});
		}

		if (access.status === "unmapped" || access.status === "invalid_conflict") {
			throw redirect({
				to: "/access-pending",
			});
		}

		if (access.status === "admin") {
			throw redirect({
				to: "/admin-kppn/dashboard",
			});
		}

		if (
			access.status === "operator_multiple_scopes" &&
			!access.activeOrganizationId
		) {
			throw redirect({
				to: "/select-organization",
				search: { org: undefined },
			});
		}

		return {
			access,
		};
	},
	component: OperatorLayout,
});

function OperatorLayout() {
	const { access } = Route.useRouteContext();
	const isDemo =
		"organizations" in access &&
		access.organizations.some(
			(org) =>
				org.id === access.activeOrganizationId &&
				org.code.startsWith(DEMO_KODE_PREFIX),
		);
	return (
		<ActiveContextProvider access={access}>
			{isDemo ? (
				<p
					className="border-b border-warning/30 bg-warning-surface px-4 py-2 text-center text-xs font-semibold text-foreground"
				>
					Mode Demo — data contoh, dihapus otomatis 24 jam setelah dibuat.
				</p>
			) : null}
			<Outlet />
		</ActiveContextProvider>
	);
}
