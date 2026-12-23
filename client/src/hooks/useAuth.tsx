import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useMutation, useQuery, type UseMutationResult } from "@tanstack/react-query";
import type { LoginInput, Profile, RegisterInput } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface Auth {
  user: Profile | null;
  isLoading: boolean;
  /** Set when it is unknown whether anyone is signed in. */
  error: Error | null;
  retry: () => void;
  loginMutation: UseMutationResult<Profile, Error, LoginInput>;
  registerMutation: UseMutationResult<Profile, Error, RegisterInput>;
  logoutMutation: UseMutationResult<unknown, Error, void>;
}

const AuthContext = createContext<Auth | null>(null);

/** Nothing the previous account loaded may show up for the next one. */
async function switchTo(profile: Profile | null) {
  // A reply that is still on its way is about the previous account.
  await queryClient.cancelQueries({ queryKey: ["/api/user"] });
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== "/api/user" });
  queryClient.setQueryData(["/api/user"], profile);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();

  const { data, isPending, error, refetch } = useQuery<Profile | null>({
    queryKey: ["/api/user"],
    refetchOnWindowFocus: "always", // another tab may just have switched accounts
  });
  const user = data ?? null;

  // What a tab loads while another one switches accounts can be the next person's, under this person's id.
  const id = user?.id;
  useEffect(() => {
    if (id !== undefined) return () => queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[1] === id });
  }, [id]);

  const signedIn = (title: string) => async (profile: Profile) => {
    await switchTo(profile);
    toast({ title });
  };
  const failed = (title: string) => (error: Error) =>
    toast({ title, description: error.message, variant: "destructive" });

  const loginMutation = useMutation({
    mutationFn: (details: LoginInput) => apiRequest<Profile>("POST", "/api/login", details),
    onSuccess: signedIn("Welcome back!"),
    onError: failed("Could not sign you in"),
  });

  const registerMutation = useMutation({
    mutationFn: (details: RegisterInput) => apiRequest<Profile>("POST", "/api/register", details),
    onSuccess: signedIn("Welcome to LearnScope!"),
    onError: failed("Could not create your account"),
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/logout"),
    onSuccess: () => {
      sessionStorage.clear(); // drafts
      return switchTo(null);
    },
    onError: failed("Could not sign you out"),
  });

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading: isPending, // also while the connection is lost, when react-query's isLoading is false
        error: data === undefined ? error : null,
        retry: refetch,
        loginMutation,
        registerMutation,
        logoutMutation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}

/** For pages that are only shown to people who are signed in. */
export function useUser(): Profile {
  const { user } = useAuth();
  if (!user) throw new Error("useUser must be used on a signed-in page");
  return user;
}
