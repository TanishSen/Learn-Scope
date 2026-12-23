import { QueryClientProvider } from "@tanstack/react-query";
import { Redirect, Route, Switch } from "wouter";
import ErrorBoundary from "@/components/ErrorBoundary";
import Layout from "@/components/Layout";
import LoadError from "@/components/LoadError";
import Loading from "@/components/Loading";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { queryClient } from "@/lib/queryClient";
import AskQuestion from "@/pages/AskQuestion";
import AuthPage from "@/pages/AuthPage";
import Community from "@/pages/Community";
import Dashboard from "@/pages/Dashboard";
import Landing from "@/pages/Landing";
import LiveHelp from "@/pages/LiveHelp";
import NotFound from "@/pages/not-found";
import Profile from "@/pages/Profile";
import QuestionPage from "@/pages/QuestionPage";

function Router() {
  const { user, isLoading, error, retry } = useAuth();
  if (isLoading) return <Loading className="min-h-screen" />;
  if (error) return <LoadError message={error.message} onRetry={retry} />;

  if (!user) {
    return (
      <Switch>
        <Route path="/" component={Landing} />
        {/* Any other address asks people to sign in, and shows that page once they have. */}
        <Route component={AuthPage} />
      </Switch>
    );
  }

  // Another account starts with fresh pages, without what the previous one was typing.
  return (
    <Layout key={user.id}>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/auth">
          <Redirect to="/" replace />
        </Route>
        <Route path="/community" component={Community} />
        <Route path="/questions/:id">{({ id }) => <QuestionPage key={id} id={id} />}</Route>
        <Route path="/ask-question" component={AskQuestion} />
        <Route path="/live-help" component={LiveHelp} />
        <Route path="/profile" component={Profile} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Toaster />
          <Router />
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
