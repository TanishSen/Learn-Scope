import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import LoadError from "@/components/LoadError";
import Loading from "@/components/Loading";
import SubjectSelect from "@/components/SubjectSelect";
import UrgentSwitch from "@/components/UrgentSwitch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useDraft } from "@/hooks/use-draft";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/hooks/useAuth";
import { displayName, timeAgo } from "@/lib/format";
import { apiRequest, refreshAll } from "@/lib/queryClient";
import {
  helpRequestSchema,
  offerHelpSchema,
  POINTS,
  type HelpRequestInput,
  type HelpSessionWithDetails,
  type OfferHelpInput,
} from "@shared/schema";

const statuses = {
  pending: { label: "Waiting for a helper", style: "bg-yellow-100 text-yellow-800" },
  active: { label: "In progress", style: "bg-green-100 text-green-800" },
  completed: { label: "Done", style: "bg-blue-100 text-blue-800" },
  cancelled: { label: "Cancelled", style: "bg-gray-100 text-gray-700" },
};

const steps = [
  "Say what you need help with.",
  "Someone who knows the subject starts a call, on Google Meet for example, and pastes the link.",
  "You join from here, and close the request when you are done.",
];

function RequestForm() {
  const { toast } = useToast();
  const form = useForm({
    resolver: zodResolver(helpRequestSchema),
    defaultValues: { title: "", description: "", subjectId: 0, isUrgent: false },
  });
  const { clearDraft } = useDraft("live-help", form);
  const request = useMutation({
    mutationFn: (input: HelpRequestInput) => apiRequest("POST", "/api/live-help", input),
    onSuccess: () => {
      clearDraft();
      toast({ title: "Request posted", description: "You will see here when someone offers to help." });
      return refreshAll();
    },
    onError: (error) =>
      toast({ title: "Could not post your request", description: error.message, variant: "destructive" }),
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((input) => request.mutate(input))} className="space-y-6">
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
              <FormLabel>What do you need help with?</FormLabel>
              <FormControl>
                <Input placeholder="Setting up a proof by induction" {...field} />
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
              <FormLabel>Details (optional)</FormLabel>
              <FormControl>
                <Textarea rows={3} {...field} />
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
        <Button type="submit" disabled={request.isPending}>
          {request.isPending ? "Posting…" : "Request help"}
        </Button>
      </form>
    </Form>
  );
}

function OfferForm({ sessionId, onCancel }: { sessionId: number; onCancel: () => void }) {
  const { toast } = useToast();
  const form = useForm({ resolver: zodResolver(offerHelpSchema), defaultValues: { meetingUrl: "" } });
  const offer = useMutation({
    mutationFn: (input: OfferHelpInput) => apiRequest("POST", `/api/live-help/${sessionId}/offer`, input),
    onSettled: refreshAll,
    onError: (error) => toast({ title: "Could not offer help", description: error.message, variant: "destructive" }),
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((input) => offer.mutate(input))} className="mt-4 space-y-3">
        <FormField
          control={form.control}
          name="meetingUrl"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Link to your call</FormLabel>
              <FormControl>
                <Input type="url" placeholder="https://meet.google.com/…" autoFocus {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={offer.isPending}>
            Send link
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}

function SessionCard({ session }: { session: HelpSessionWithDetails }) {
  const user = useUser();
  const { toast } = useToast();
  const [offering, setOffering] = useState(false);
  const change = useMutation({
    mutationFn: (action: "close" | "reopen") => apiRequest("POST", `/api/live-help/${session.id}/${action}`),
    onSettled: refreshAll,
    onError: (error) =>
      toast({ title: "Could not change the request", description: error.message, variant: "destructive" }),
  });
  const mine = session.requesterId === user.id;
  const open = session.status === "pending" || session.status === "active";
  const { label, style } = statuses[session.status];

  return (
    <li className="rounded-lg border bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{session.subject.name}</Badge>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}>{label}</span>
        {session.isUrgent && open && <Badge variant="destructive">Urgent</Badge>}
      </div>
      <h3 className="mt-2 break-words font-medium text-gray-900">{session.title}</h3>
      {session.description && <p className="mt-1 break-words text-sm text-gray-600">{session.description}</p>}
      <p className="mt-2 text-xs text-gray-500">
        {mine ? "You" : displayName(session.requester)}, {timeAgo(session.createdAt)}
        {session.helper && `. Helper: ${session.helperId === user.id ? "you" : displayName(session.helper)}`}
      </p>

      {offering && session.status === "pending" ? (
        <OfferForm sessionId={session.id} onCancel={() => setOffering(false)} />
      ) : (
        <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
          {session.status === "active" && session.meetingUrl && (
            <Button asChild size="sm">
              <a href={session.meetingUrl} target="_blank" rel="noopener noreferrer">
                Join the call
              </a>
            </Button>
          )}
          {!mine && session.status === "pending" && (
            <Button size="sm" onClick={() => setOffering(true)}>
              Offer help
            </Button>
          )}
          {mine && open && (
            <Button size="sm" variant="outline" disabled={change.isPending} onClick={() => change.mutate("close")}>
              {session.status === "active" ? "Mark as done" : "Cancel request"}
            </Button>
          )}
          {mine && session.status === "active" && (
            <Button size="sm" variant="ghost" disabled={change.isPending} onClick={() => change.mutate("reopen")}>
              Find another helper
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export default function LiveHelp() {
  const { data, error, refetch } = useQuery<HelpSessionWithDetails[]>({
    queryKey: ["/api/live-help"],
    refetchInterval: 10_000, // so an offer shows up without reloading
  });

  return (
    <>
      <h1 className="text-3xl font-bold text-gray-900">Live help</h1>
      <p className="mt-1 text-gray-600">Talk a problem through with someone on a video call</p>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3" aria-label="Requests">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">Requests</h2>
          {!data && !error && <Loading />}
          {!data && error && <LoadError message={error.message} onRetry={refetch} />}
          {data?.length === 0 && (
            <p className="rounded-lg border bg-white py-12 text-center text-gray-600">Nobody needs help right now.</p>
          )}
          <ul className="space-y-4">
            {data?.map((session) => (
              <SessionCard key={session.id} session={session} />
            ))}
          </ul>
        </section>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Ask for live help</CardTitle>
            </CardHeader>
            <CardContent>
              <RequestForm />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">How it works</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-600">
                {steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="mt-4 text-sm text-gray-600">Helpers earn {POINTS.helpSession} points per session.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
