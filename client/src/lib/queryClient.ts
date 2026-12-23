import { QueryClient, type QueryFunction } from "@tanstack/react-query";

export async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, { credentials: "same-origin", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message ?? "Something went wrong. Please try again.");
  return body;
}

export function apiRequest<T>(method: "POST" | "PATCH", url: string, data?: unknown): Promise<T> {
  return request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
}

/**
 * Queries use the address they load as their key. For something only one person may see,
 * the key goes on with their id, so that the next account can't be shown it.
 */
const queryFn: QueryFunction = ({ queryKey, signal }) => request(queryKey[0] as string, { signal });

export const queryClient = new QueryClient({
  defaultOptions: { queries: { queryFn, staleTime: 15_000, retry: 1 } },
});

/** After a change, reload whatever is on screen: points, counts and lists all move together. */
export const refreshAll = () => queryClient.invalidateQueries();
