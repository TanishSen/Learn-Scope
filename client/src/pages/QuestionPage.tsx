import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "wouter";
import LoadError from "@/components/LoadError";
import Loading from "@/components/Loading";
import UserAvatar from "@/components/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/hooks/use-draft";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/hooks/useAuth";
import { displayName, plural, timeAgo } from "@/lib/format";
import { apiRequest, refreshAll } from "@/lib/queryClient";
import { answerSchema, type AnswerInput, type QuestionPage as Question } from "@shared/schema";

function AnswerForm({ questionId }: { questionId: number }) {
  const { toast } = useToast();
  const form = useForm({ resolver: zodResolver(answerSchema), defaultValues: { content: "" } });
  const { clearDraft } = useDraft(`answer:${questionId}`, form);
  const answer = useMutation({
    mutationFn: (input: AnswerInput) => apiRequest("POST", `/api/questions/${questionId}/answers`, input),
    onSuccess: () => {
      clearDraft();
      return refreshAll();
    },
    onError: (error) =>
      toast({ title: "Could not post your answer", description: error.message, variant: "destructive" }),
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((input) => answer.mutate(input))} className="space-y-4">
        <FormField
          control={form.control}
          name="content"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-base">Your answer</FormLabel>
              <FormControl>
                <Textarea rows={5} placeholder="Explain it the way you would to a friend" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={answer.isPending}>
          {answer.isPending ? "Posting…" : "Post answer"}
        </Button>
      </form>
    </Form>
  );
}

export default function QuestionPage({ id }: { id: string }) {
  const user = useUser();
  const { toast } = useToast();
  const { data: question, error, refetch } = useQuery<Question>({ queryKey: [`/api/questions/${encodeURIComponent(id)}`] });
  const accept = useMutation({
    mutationFn: (answerId: number) => apiRequest("POST", `/api/questions/${id}/accept`, { answerId }),
    onSuccess: refreshAll,
    onError: (acceptError) =>
      toast({ title: "Could not accept the answer", description: acceptError.message, variant: "destructive" }),
  });

  if (error && !question) return <LoadError message={error.message} onRetry={refetch} />;
  if (!question) return <Loading />;
  const canAccept = question.userId === user.id && !question.isResolved;

  return (
    <div className="mx-auto max-w-3xl">
      <Button asChild variant="ghost" className="-ml-4 mb-4">
        <Link href="/community">
          <ArrowLeft className="h-4 w-4" /> Community
        </Link>
      </Button>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{question.subject.name}</Badge>
            {question.isUrgent && !question.isResolved && <Badge variant="destructive">Urgent</Badge>}
            {question.isResolved && <Badge className="bg-green-700">Solved</Badge>}
          </div>
          <h1 className="mt-3 break-words text-2xl font-bold text-gray-900">{question.title}</h1>
          <p className="mt-2 text-sm text-gray-500">
            {displayName(question.author)} asked {timeAgo(question.createdAt)}, {plural(question.viewCount, "view")}
          </p>
          <p className="mt-6 whitespace-pre-wrap break-words text-gray-800">{question.description}</p>
        </CardContent>
      </Card>

      <h2 className="mb-4 mt-8 text-lg font-semibold text-gray-900">{plural(question.answers.length, "answer")}</h2>
      <div className="space-y-4">
        {question.answers.map((answer) => (
          <Card key={answer.id} className={answer.isAccepted ? "border-green-600" : undefined}>
            <CardContent className="pt-6">
              <div className="flex flex-wrap items-center gap-3">
                <UserAvatar user={answer.author} size="sm" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">{displayName(answer.author)}</p>
                  <p className="text-xs text-gray-500">{timeAgo(answer.createdAt)}</p>
                </div>
                {answer.isAccepted && (
                  <span className="flex items-center gap-1 text-sm font-medium text-green-700">
                    <CheckCircle2 className="h-4 w-4" /> Accepted
                  </span>
                )}
                {canAccept && (
                  <Button size="sm" variant="outline" disabled={accept.isPending} onClick={() => accept.mutate(answer.id)}>
                    This solved it
                  </Button>
                )}
              </div>
              <p className="mt-4 whitespace-pre-wrap break-words text-gray-800">{answer.content}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardContent className="pt-6">
          <AnswerForm questionId={question.id} />
        </CardContent>
      </Card>
    </div>
  );
}
