import {
	isRouteErrorResponse,
	Link,
	Links,
	Meta,
	Outlet,
	Scripts,
	ScrollRestoration,
	useLocation,
} from "react-router";
import {
	MutationCache,
	QueryCache,
	QueryClient,
	QueryClientProvider,
} from '@tanstack/react-query'
import { toast, Toaster } from 'sonner';

import type { Route } from "./+types/root";
import "./app.css";
import { ApiError } from "./types/ApiError";
import AppLoadingIndicator from "./components/AppLoadingIndicator";
import NavegacionUsuario from "./components/NavegacionUsuario";
import GlobalFooter from "./components/GlobalFooter";
import { useEffect, useState } from "react";
import { ChevronLeft, HomeIcon } from "lucide-react";

export const links: Route.LinksFunction = () => [
	{ rel: "preconnect", href: "https://fonts.googleapis.com" },
	{
		rel: "preconnect",
		href: "https://fonts.gstatic.com",
		crossOrigin: "anonymous",
	},
	{
		rel: "stylesheet",
		href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,100..700;1,100..700&display=swap",
	},
];

const queryClient = new QueryClient({
	queryCache: new QueryCache({
		onError: (error, query) => {
			if (query.meta?.silent) return; // si la query ya define un onError, salir
			const customMessage = query.meta?.errorMessage as string | undefined;
			const message = customMessage ?? (error instanceof ApiError ? error.message : 'Error al cargar los datos');
			toast.error(message)
		},
	}),
	mutationCache: new MutationCache({
		onError: (error, _vars, _ctx, mutation) => {
			if (mutation.meta?.silent) return; // si la mutacion ya define un onError, salir
			const message = error instanceof ApiError ? error.message : 'Error al cargar los datos';
			toast.error(message)
		}
	}),
	defaultOptions: {
		queries: {
			staleTime: 30_000,
			refetchOnWindowFocus: false,
			retry: (failureCount, error) => {
				// no reintentar errores de negocio
				if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
					return false;
				}
				return failureCount < 2;
			}
		},
		mutations: { retry: false }
	}
})

export function Layout({ children }: { children: React.ReactNode }) {
	useEffect(() => {
		const handleUnauthorized = () => {
			queryClient.setQueryData(["auth-user"], null);
		};
		window.addEventListener('auth:unauthorized', handleUnauthorized);
		return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
	}, []);

	return (
		<html lang="en">
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<Meta />
				<Links />
			</head>
			<body>
				<QueryClientProvider client={queryClient}>
					{children}
					<ScrollRestoration />
					<Scripts />
					<Toaster />
				</QueryClientProvider>
			</body>
		</html>
	);
}

export default function App() {
	const location = useLocation();

	useEffect(() => {
		if (location.pathname === "/" && location.hash === "#contacto") {
			document.getElementById("contacto")?.scrollIntoView({
				behavior: "smooth",
			});
		}
	}, [location.pathname, location.hash]);
	const routeSegment = location.pathname.split("/")[1];
	const showFooter = !["admin", "login", "register", "cuenta"].includes(routeSegment);

	return (
		<div className="flex min-h-screen flex-col">
			<AppLoadingIndicator />
			<div className="sticky top-0 w-full z-1500">
				<NavegacionUsuario />
			</div>
			<div
				className={
					showFooter
						? "min-h-screen"
						: "flex flex-1 flex-col [&>*]:flex-1 [&>*]:min-h-0"
				}
			>
				<Outlet />
			</div>
			{showFooter && <GlobalFooter />}
		</div>
	);
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
	const isDev = import.meta.env.DEV;
	const [canGoBack, setCanGoBack] = useState(false);

	useEffect(() => {
		const historyIndex = window.history.state?.idx;
		setCanGoBack(typeof historyIndex === "number" && historyIndex > 0);
	}, []);

	let message = "Oops!";
	let details = "Ocurrió un error inesperado de nuestro lado.";
	let stack: string | undefined;

	if (isRouteErrorResponse(error)) {
		message = error.status === 404 ? "404" : "Error";

		details =
			error.status === 404
				? "La página que buscaba no pudo ser encontrada."
				: isDev
					? error.statusText || details
					: details;
	} else if (isDev && error instanceof Error) {
		details = error.message;
		stack = error.stack;
	}

	return (
		<div className="flex min-h-screen flex-col">
			<AppLoadingIndicator />
			<div className="sticky top-0 w-full z-1500">
				<NavegacionUsuario />
			</div>
			<div
				className={"min-h-screen"}
			>
				<main className="mt-10 p-4 container mx-auto">
					<h1>{message}</h1>
					<p className="mt-5">{details}</p>

					{canGoBack ? (
						<button
							type="button"
							className="ui-button text-sm px-3 py-1 mt-6 flex items-center gap-1"
							onClick={() => window.history.back()}
						>
							<ChevronLeft size={20} /> Volver
						</button>
					) : (
						<Link to="/" className="ui-button text-sm px-3 py-1 mt-6 inline-flex items-center gap-2">
							<ChevronLeft size={20} /> Volver a página principal
						</Link>
					)}

					{stack && (
						<pre className="w-full p-4 overflow-x-auto">
							<code>{stack}</code>
						</pre>
					)}
				</main>
			</div>
			<GlobalFooter />
		</div>
	);
}