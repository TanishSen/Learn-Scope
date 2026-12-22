import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import ActivityList from "@/components/ActivityList";
import { communityPath } from "@/components/navigation";
import PagedList from "@/components/PagedList";
import QuestionCard from "@/components/QuestionCard";
import UserAvatar from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { displayName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommunityStats, QuestionWithDetails, Subject } from "@shared/schema";

export default function Community() {
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(useSearch());
  const search = params.get("search") ?? "";
  const subject = params.get("subject") ?? "";

  const { data: subjects = [] } = useQuery<Subject[]>({ queryKey: ["/api/subjects"], staleTime: Infinity });
  const { data: stats } = useQuery<CommunityStats>({ queryKey: ["/api/stats"] });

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
                onClick={() => setLocation(communityPath({ search, subject: String(id) }))}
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
              <Link href={communityPath({ subject })} className="font-medium text-green-700 underline">
                Clear search
              </Link>
            </p>
          )}

          <div className="mt-4">
            <PagedList<QuestionWithDetails>
              url="/api/questions"
              filter={{ search, subject }}
              empty={
                search || subject ? "No questions match. Try other words or another subject." : "No questions yet."
              }
            >
              {(question) => <QuestionCard question={question} />}
            </PagedList>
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
