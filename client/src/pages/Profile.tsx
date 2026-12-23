import { useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { CheckCircle2, MessageSquare, Star, Trophy, Video } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "wouter";
import LoadError from "@/components/LoadError";
import Loading from "@/components/Loading";
import PagedList from "@/components/PagedList";
import QuestionCard from "@/components/QuestionCard";
import UserAvatar from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/hooks/useAuth";
import { displayName, timeAgo } from "@/lib/format";
import { apiRequest, queryClient, refreshAll } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import {
  profileSchema,
  type AnswerWithQuestion,
  type Profile as ProfileType,
  type ProfileInput,
  type QuestionWithDetails,
} from "@shared/schema";

const fields = [
  ["firstName", "First name", "given-name"],
  ["lastName", "Last name", "family-name"],
  ["college", "College", "organization"],
] as const;

function EditForm({ user, onDone }: { user: ProfileType; onDone: () => void }) {
  const { toast } = useToast();
  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { firstName: user.firstName ?? "", lastName: user.lastName ?? "", college: user.college ?? "" },
  });
  const save = useMutation({
    mutationFn: (input: ProfileInput) => apiRequest<ProfileType>("PATCH", "/api/user", input),
    onSuccess: (profile) => {
      // Unless this person has signed out in the meantime.
      queryClient.setQueryData<ProfileType | null>(["/api/user"], (now) => (now?.id === profile.id ? profile : now));
      void refreshAll();
      onDone();
    },
    onError: (error) =>
      toast({ title: "Could not save your profile", description: error.message, variant: "destructive" }),
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((input) => save.mutate(input))} className="mt-6 space-y-4 border-t pt-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {fields.map(([name, label, autoComplete]) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <Input autoComplete={autoComplete} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}

function List<T>({ query, empty, children }: { query: UseQueryResult<T[]>; empty: string; children: (item: T) => ReactNode }) {
  const { data, error, refetch } = query;
  if (!data) return error ? <LoadError message={error.message} onRetry={refetch} /> : <Loading />;
  if (data.length === 0) return <p className="rounded-lg border bg-white py-12 text-center text-gray-600">{empty}</p>;
  return data.map(children);
}

export default function Profile() {
  const user = useUser();
  const [editing, setEditing] = useState(false);
  const answers = useQuery<AnswerWithQuestion[]>({ queryKey: ["/api/me/answers", user.id] });

  const stats = [
    ["Points", user.rewardPoints],
    ["Questions", user.totalQuestions],
    ["Answers", user.totalAnswers],
    ["Help sessions", user.totalSessions],
  ] as const;

  const achievements = [
    { icon: Star, name: "First question", goal: "Ask a question", have: user.totalQuestions, need: 1 },
    { icon: MessageSquare, name: "Helper", goal: "Answer 10 questions", have: user.totalAnswers, need: 10 },
    { icon: Trophy, name: "Point collector", goal: "Earn 100 points", have: user.rewardPoints, need: 100 },
    { icon: Video, name: "Live helper", goal: "Help in 5 live sessions", have: user.totalSessions, need: 5 },
  ];

  return (
    <>
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
            <UserAvatar user={user} size="lg" />
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-bold text-gray-900">{displayName(user)}</h1>
              <p className="break-words text-gray-600">
                @{user.username}
                {user.college && `, ${user.college}`}
              </p>
              <p className="break-words text-sm text-gray-500">{user.email} (only you can see this)</p>
            </div>
            {!editing && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                Edit profile
              </Button>
            )}
          </div>
          {editing && <EditForm user={user} onDone={() => setEditing(false)} />}
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t pt-6 text-center sm:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-sm text-gray-600">{label}</dt>
                <dd className="text-2xl font-bold tabular-nums text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Tabs defaultValue="questions" className="mt-6">
        <TabsList className="grid w-full grid-cols-3 sm:max-w-md">
          <TabsTrigger value="questions">Questions</TabsTrigger>
          <TabsTrigger value="answers">Answers</TabsTrigger>
          <TabsTrigger value="achievements">Achievements</TabsTrigger>
        </TabsList>

        <TabsContent value="questions" className="mt-4">
          <PagedList<QuestionWithDetails> url="/api/me/questions" empty="You haven't asked anything yet.">
            {(question) => <QuestionCard question={question} />}
          </PagedList>
        </TabsContent>

        <TabsContent value="answers" className="mt-4 space-y-4">
          <List query={answers} empty="You haven't answered anything yet.">
            {(answer) => (
              <Link
                key={answer.id}
                href={`/questions/${answer.question.id}`}
                className="block rounded-lg border bg-white p-4 transition-colors hover:border-green-300 hover:bg-green-50"
              >
                <h3 className="break-words font-medium text-gray-900">{answer.question.title}</h3>
                <p className="mt-1 line-clamp-2 break-words text-sm text-gray-600">{answer.content}</p>
                <p className="mt-2 flex items-center gap-2 text-xs text-gray-500">
                  {timeAgo(answer.createdAt)}
                  {answer.isAccepted && (
                    <span className="flex items-center gap-1 font-medium text-green-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Accepted
                    </span>
                  )}
                </p>
              </Link>
            )}
          </List>
        </TabsContent>

        <TabsContent value="achievements" className="mt-4 grid gap-4 sm:grid-cols-2">
          {achievements.map(({ icon: Icon, name, goal, have, need }) => {
            const earned = have >= need;
            return (
              <div key={name} className="flex items-center gap-4 rounded-lg border bg-white p-4">
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                    earned ? "bg-green-700 text-white" : "bg-gray-100 text-gray-500",
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="flex-1">
                  <h3 className="font-medium text-gray-900">{name}</h3>
                  <p className="text-sm text-gray-600">{goal}</p>
                </div>
                <span className={cn("text-sm font-medium tabular-nums", earned ? "text-green-700" : "text-gray-500")}>
                  {earned ? "Earned" : `${have} of ${need}`}
                </span>
              </div>
            );
          })}
        </TabsContent>
      </Tabs>
    </>
  );
}
