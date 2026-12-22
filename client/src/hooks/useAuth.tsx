import { createContext, useContext, type ReactNode } from "react";
import { useMutation, useQuery, type UseMutationResult } from "@tanstack/react-query";
import type { LoginInput, Profile, RegisterInput } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

interface Auth {
  user: Profile | null;
  isLoading: boolean;
  loginMutation: UseMutationResult<Profile, Error, LoginInput>;
  registerMutation: UseMutationResult<Profile, Error, RegisterInput>;
  logoutMutation: UseMutationResult<unknown, Error, void>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();

  const { data: user = null, isLoading } = useQuery<Profile | null>({ queryKey: ["/api/user"] });

  const signedIn = (title: string) => (profile: Profile) => {
    queryClient.setQueryData(["/api/user"], profile);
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
      queryClient.clear(); // nothing of this account stays behind for the next one
      queryClient.setQueryData(["/api/user"], null);
    },
    onError: failed("Could not sign you out"),
  });

  return (
    <AuthContext.Provider value={{ user, isLoading, loginMutation, registerMutation, logoutMutation }}>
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
