import { useQuery } from "@tanstack/react-query";
import { Atom, Book, Calculator, Dna, FlaskConical, Laptop, Plus, Users, Video, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import ActivityList from "@/components/ActivityList";
import LoadError from "@/components/LoadError";
import Loading from "@/components/Loading";
import QuestionCard from "@/components/QuestionCard";
import UserAvatar from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useUser } from "@/hooks/useAuth";
import { displayName } from "@/lib/format";
import type { DashboardData, Subject } from "@shared/schema";

const subjectStyles: Record<string, { icon: LucideIcon; color: string }> = {
  "Computer Science": { icon: Laptop, color: "bg-blue-50 hover:bg-blue-100 text-blue-700" },
  Mathematics: { icon: Calculator, color: "bg-purple-50 hover:bg-purple-100 text-purple-700" },
  Chemistry: { icon: FlaskConical, color: "bg-green-50 hover:bg-green-100 text-green-700" },
  English: { icon: Book, color: "bg-yellow-50 hover:bg-yellow-100 text-yellow-700" },
  Physics: { icon: Atom, color: "bg-red-50 hover:bg-red-100 text-red-700" },
  Biology: { icon: Dna, color: "bg-indigo-50 hover:bg-indigo-100 text-indigo-700" },
};
const otherSubject = { icon: Book, color: "bg-gray-50 hover:bg-gray-100 text-gray-700" };

export default function Dashboard() {
  const user = useUser();
  const { data, error, refetch } = useQuery<DashboardData>({ queryKey: ["/api/dashboard"] });
  const { data: subjects = [] } = useQuery<Subject[]>({ queryKey: ["/api/subjects"], staleTime: Infinity });

  if (error && !data) return <LoadError message={error.message} onRetry={refetch} />;
  if (!data) return <Loading />;

  const others = data.onlineUsers.filter((person) => person.id !== user.id);
  const stats = [
    ["Points", user.rewardPoints],
    ["Questions asked", user.totalQuestions],
    ["Answers given", user.totalAnswers],
    ["Help sessions given", user.totalSessions],
  ] as const;

  return (
    <>
      <h1 className="text-3xl font-bold text-gray-900">Hello {user.firstName || user.username}</h1>
      <p className="mt-1 text-gray-600">What do you want to learn today?</p>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Subjects</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {subjects.map(({ id, name }) => {
                const { icon: Icon, color } = subjectStyles[name] ?? otherSubject;
                return (
                  <Link
                    key={id}
                    href={`/community?subject=${id}`}
                    className={`flex flex-col items-center gap-2 rounded-lg p-4 transition-colors ${color}`}
                  >
                    <Icon className="h-6 w-6" />
                    <span className="text-center text-sm font-medium text-gray-900">{name}</span>
                  </Link>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Latest questions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.recentQuestions.length === 0 && (
                <p className="text-sm text-gray-500">No questions yet. Yours could be the first.</p>
              )}
              {data.recentQuestions.map((question) => (
                <QuestionCard key={question.id} question={question} />
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-3 pt-6">
              <Button asChild className="w-full">
                <Link href="/ask-question">
                  <Plus className="h-4 w-4" /> Ask a question
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link href="/live-help">
                  <Video className="h-4 w-4" /> Get live help
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link href="/community">
                  <Users className="h-4 w-4" /> Browse the community
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Your progress</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3">
                {stats.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between">
                    <dt className="text-sm text-gray-600">{label}</dt>
                    <dd className="text-lg font-bold tabular-nums text-gray-900">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Online now</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {others.length === 0 && <p className="text-sm text-gray-500">Nobody else is online right now.</p>}
              {others.map((person) => (
                <div key={person.id} className="flex items-center gap-3 text-sm text-gray-900">
                  <UserAvatar user={person} size="sm" />
                  <span className="min-w-0 truncate">{displayName(person)}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <ActivityList />
        </div>
      </div>
    </>
  );
}
