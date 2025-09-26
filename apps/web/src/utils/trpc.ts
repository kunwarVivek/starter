import type { AppRouter } from "../../../server/src/routers";
import { QueryCache, QueryClient } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { toast } from "sonner";

// Production-optimized QueryClient configuration
export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 5 * 60 * 1000, // 5 minutes
			gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
			retry: (failureCount, error: any) => {
				// Don't retry on 4xx errors (client errors)
				if (error?.data?.httpStatus >= 400 && error?.data?.httpStatus < 500) {
					return false;
				}
				// Retry up to 3 times for other errors
				return failureCount < 3;
			},
			retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
		},
		mutations: {
			retry: false, // Don't retry mutations by default
		},
	},
	queryCache: new QueryCache({
		onError: (error: any) => {
			// Only show toast for non-authentication errors
			if (error?.data?.httpStatus !== 401 && error?.data?.httpStatus !== 403) {
				toast.error(error.message || "An error occurred", {
					action: {
						label: "retry",
						onClick: () => {
							queryClient.invalidateQueries();
						},
					},
				});
			}
		},
	}),
});

// Production tRPC client with optimizations
export const trpcClient = createTRPCClient<AppRouter>({
	links: [
		httpBatchLink({
			url: `${import.meta.env.VITE_SERVER_URL}/trpc`,
			// Production optimizations
			maxURLLength: 2083, // Keep under 2048 for most browsers
			batch: {
				maxSize: 10, // Limit batch size for better performance
				delayMs: 0, // No delay for immediate batching
			},
			fetch(url, options) {
				const timeoutMs = parseInt(import.meta.env.VITE_API_TIMEOUT || "10000");

				return fetch(url, {
					...options,
					credentials: "include",
					// Add timeout for production reliability
					signal: AbortSignal.timeout(timeoutMs),
					// Add headers for better caching and performance
					headers: {
						...options?.headers,
						"Cache-Control": "no-cache",
						"Pragma": "no-cache",
					},
				});
			},
		}),
	],
});

export const trpc = createTRPCOptionsProxy<AppRouter>({
	client: trpcClient,
	queryClient,
});
