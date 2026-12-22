import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useLocation } from "wouter";
import SubjectSelect from "@/components/SubjectSelect";
import UrgentSwitch from "@/components/UrgentSwitch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/hooks/use-draft";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, refreshAll } from "@/lib/queryClient";
import { askQuestionSchema, type AskQuestionInput, type Question } from "@shared/schema";

const tips = [
  "Put the actual question in the title.",
  "Say what you have tried and where you got stuck.",
  "Include the exact wording of the exercise or error.",
  "Ask one thing at a time.",
];

export default function AskQuestion() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const form = useForm({
    resolver: zodResolver(askQuestionSchema),
    defaultValues: { title: "", description: "", subjectId: 0, isUrgent: false },
  });
  const { clearDraft } = useDraft("question", form);
  const ask = useMutation({
    mutationFn: (input: AskQuestionInput) => apiRequest<Question>("POST", "/api/questions", input),
    onSuccess: (question) => {
      clearDraft();
      void refreshAll();
      setLocation(`/questions/${question.id}`);
    },
    onError: (error) =>
      toast({ title: "Could not post your question", description: error.message, variant: "destructive" }),
  });

  return (
    <>
      <h1 className="text-3xl font-bold text-gray-900">Ask a question</h1>
      <p className="mt-1 text-gray-600">The clearer the question, the sooner someone can help</p>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="pt-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit((input) => ask.mutate(input))} className="space-y-6">
                <FormField
                  control={form.control}
                  name="subjectId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Subject</FormLabel>
                      <SubjectSelect value={field.value} onChange={field.onChange} />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Title</FormLabel>
                      <FormControl>
                        <Input placeholder="How does quicksort choose a pivot?" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Details</FormLabel>
                      <FormControl>
                        <Textarea rows={8} placeholder="What have you tried so far?" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isUrgent"
                  render={({ field }) => <UrgentSwitch value={field.value} onChange={field.onChange} />}
                />
                <Button type="submit" disabled={ask.isPending} className="w-full sm:w-auto">
                  {ask.isPending ? "Posting…" : "Post question"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <CardTitle className="text-lg">Getting good answers</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-5 text-sm text-gray-600">
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
