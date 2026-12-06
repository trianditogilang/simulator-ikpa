import { TanStackDevtools } from "@tanstack/react-devtools";
import {
	createRootRouteWithContext,
	HeadContent,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { Agentation } from "agentation";
import type { RouterContext } from "../router";
import { getAuthSessionFn } from "../server/access";

import appCss from "../styles.css?url";

// SEO (SEO-01): kata kunci "simulator ikpa" di depan judul dan deskripsi.
const SITE_TITLE = "Simulator IKPA — Simulasi Penilaian IKPA Satker";
const SITE_DESCRIPTION =
	"Simulator IKPA untuk satuan kerja: simulasikan nilai Indikator Kinerja Pelaksanaan Anggaran (IKPA) sesuai PER-5/PB/2024, pantau risiko, dan kelola tenggat penting.";

export const Route = createRootRouteWithContext<RouterContext>()({
	beforeLoad: async () => ({
		auth: await getAuthSessionFn(),
	}),
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{ title: SITE_TITLE },
			{ name: "description", content: SITE_DESCRIPTION },
			{ property: "og:type", content: "website" },
			{ property: "og:locale", content: "id_ID" },
			{ property: "og:url", content: "https://simulator.ikpa.web.id/" },
			{ property: "og:title", content: SITE_TITLE },
			{ property: "og:description", content: SITE_DESCRIPTION },
		],
		links: [
			{
				rel: "stylesheet",
				href: appCss,
			},
		],
	}),
	shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	const body = (
		<>
			{children}
			{import.meta.env.DEV && <Agentation />}
			{import.meta.env.DEV && (
				<TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
					]}
				/>
			)}
		</>
	);

	return (
		<html lang="id">
			<head>
				<HeadContent />
			</head>
			<body>
				{body}
				<Scripts />
			</body>
		</html>
	);
}
