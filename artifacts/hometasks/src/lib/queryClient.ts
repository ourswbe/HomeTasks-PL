import { QueryClient } from "@tanstack/react-query";

const baseFetch = window.fetch.bind(window);
window.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  baseFetch(input, { credentials: "include", ...init })) as typeof window.fetch;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 1000 * 30,
    },
  },
});
