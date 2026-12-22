import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import ActivityList from "@/components/ActivityList";
import LoadError from "@/components/LoadError";
import Loading from "@/components/Loading";
import QuestionCard from "@/components/QuestionCard";
import UserAvatar from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { displayName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommunityStats, QuestionWithDetails, Subject } from "@shared/schema";

const PAGE_SIZE = 20;

export default function Community() {
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(useSearch());
  const search = params.get("search") ?? "";
  const subject = params.get("subject") ?? "";

  const { data: subjects = [] } = useQuery<Subject[]>({ queryKey: ["/api/subjects"], staleTime: Infinity });
  const { data: stats } = useQuery<CommunityStats>({ queryKey: ["/api/stats"] });
  const questions = useInfiniteQuery({
    queryKey: ["/api/questions", { search, subject }],
    queryFn: async ({ pageParam, signal }): Promise<QuestionWithDetails[]> => {
      const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(pageParam) });
      if (search) query.set("search", search);
      if (subject) query.set("subject", subject);
      const response = await fetch(`/api/questions?${query}`, { signal });
      if (!response.ok) throw new Error("Could not load the questions");
      return response.json();
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === PAGE_SIZE ? pages.length * PAGE_SIZE : undefined),
  });
  const found = questions.data?.pages.flat() ?? [];

  const showSubject = (id: string) => {
    const query = new URLSearchParams(params);
    if (id) query.set("subject", id);
    else query.delete("subject");
    setLocation(query.size ? `/community?${query}` : "/community");
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Community</h1>
          <p className="mt-1 text-gray-600">Learn from other students, and share what you know</p>
        </div>
        <Button asChild>
          <Link href="/ask-question">Ask a question</Link>
        </Button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-4">
        <section className="lg:col-span-3" aria-label="Questions">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Subject">
            {[{ id: "", name: "All" }, ...subjects].map(({ id, name }) => (
              <button
                key={id}
                type="button"
                aria-pressed={subject === String(id)}
                onClick={() => showSubject(String(id))}
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm transition-colors",
                  subject === String(id)
                    ? "border-green-700 bg-green-700 text-white"
                    : "bg-white text-gray-700 hover:border-green-300 hover:bg-green-50",
                )}
              >
                {name}
              </button>
            ))}
          </div>

          {search && (
            <p className="mt-4 text-sm text-gray-600">
              Results for “{search}”.{" "}
              <Link href="/community" className="font-medium text-green-700 underline">
                Clear search
              </Link>
            </p>
          )}

          <div className="mt-4 space-y-4">
            {questions.isPending && <Loading />}
            {questions.error && <LoadError message={questions.error.message} onRetry={questions.refetch} />}
            {found.map((question) => (
              <QuestionCard key={question.id} question={question} />
            ))}
            {questions.isSuccess && found.length === 0 && (
              <p className="rounded-lg border bg-white py-12 text-center text-gray-600">
                {search || subject ? "No questions match. Try other words or another subject." : "No questions yet."}
              </p>
            )}
            {questions.hasNextPage && (
              <Button
                variant="outline"
                className="w-full"
                disabled={questions.isFetchingNextPage}
                onClick={() => questions.fetchNextPage()}
              >
                {questions.isFetchingNextPage ? "Loading…" : "Show more"}
              </Button>
            )}
          </div>
        </section>

        <aside className="space-y-6">
          {stats && (
            <Card>
              <CardContent className="grid grid-cols-3 gap-2 pt-6 text-center">
                {(
                  [
                    ["Questions", stats.questions],
                    ["Solved", stats.resolved],
                    ["Members", stats.members],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label}>
                    <p className="text-2xl font-bold tabular-nums text-gray-900">{value}</p>
                    <p className="text-xs text-gray-600">{label}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {stats && stats.topHelpers.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Top helpers</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="space-y-3">
                  {stats.topHelpers.map((helper) => (
                    <li key={helper.id} className="flex items-center gap-3 text-sm">
                      <UserAvatar user={helper} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-gray-900">{displayName(helper)}</span>
                      <span className="font-medium tabular-nums text-gray-600">{helper.rewardPoints}</span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}
          <ActivityList />
        </aside>
      </div>
    </>
  );
}
