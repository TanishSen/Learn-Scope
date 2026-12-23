import type { ReactNode } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import LoadError from "@/components/LoadError";
import Loading from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { useUser } from "@/hooks/useAuth";
import { request } from "@/lib/queryClient";

const PAGE_SIZE = 20;

interface PagedListProps<T> {
  url: string;
  filter?: Record<string, string>;
  /** How often to look for changes, in milliseconds. */
  refetchInterval?: number;
  /** What to say when there is nothing to list. */
  empty: string;
  children: (item: T) => ReactNode;
}

/** The list at an address, with a button to load more of it. */
export default function PagedList<T extends { id: number }>(props: PagedListProps<T>) {
  const { url, filter, refetchInterval, empty, children } = props;
  const user = useUser();
  const list = useInfiniteQuery({
    queryKey: [url, user.id, filter],
    queryFn: ({ pageParam, signal }): Promise<T[]> => {
      const query = new URLSearchParams({ ...filter, limit: String(PAGE_SIZE), offset: String(pageParam) });
      return request(`${url}?${query}`, { signal });
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length * PAGE_SIZE : undefined),
    refetchInterval,
  });

  if (!list.data) {
    return list.error ? <LoadError message={list.error.message} onRetry={list.refetch} /> : <Loading />;
  }
  // Something posted between two pages moves the rest down, so an item can be on both.
  const items = [...new Map(list.data.pages.flat().map((item) => [item.id, item])).values()];
  if (items.length === 0) {
    return <p className="rounded-lg border bg-white py-12 text-center text-gray-600">{empty}</p>;
  }
  return (
    <>
      <ul className="space-y-4">
        {items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
      {list.isFetchNextPageError ? (
        <LoadError message={list.error.message} onRetry={() => list.fetchNextPage()} />
      ) : (
        list.hasNextPage && (
          <Button
            variant="outline"
            className="mt-4 w-full"
            disabled={list.isFetchingNextPage}
            onClick={() => list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? "Loading…" : "Show more"}
          </Button>
        )
      )}
    </>
  );
}
