import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { GraduationCap, LogOut, Search } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import MobileNavigation from "@/components/MobileNavigation";
import { communityPath, isActive, navigation } from "@/components/navigation";
import UserAvatar from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth, useUser } from "@/hooks/useAuth";
import { displayName } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

function SearchBox() {
  const [location, setLocation] = useLocation();
  const params = new URLSearchParams(useSearch());
  const current = params.get("search") ?? "";
  const [text, setText] = useState(current);
  useEffect(() => {
    setText(location === "/community" ? current : "");
  }, [location, current]);

  const search = (event: FormEvent) => {
    event.preventDefault();
    const subject = location === "/community" ? (params.get("subject") ?? "") : "";
    setLocation(communityPath({ search: text.trim(), subject }));
  };

  return (
    <form role="search" onSubmit={search} className="relative max-w-md flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
      <Input
        type="search"
        maxLength={200}
        aria-label="Search questions"
        placeholder="Search questions"
        className="pl-10"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </form>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const { logoutMutation } = useAuth();
  const user = useUser();

  // Each page starts at the top, with the points others may have given you since the last one.
  useEffect(() => {
    window.scrollTo(0, 0);
    void queryClient.invalidateQueries({ queryKey: ["/api/user"] });
  }, [location]);

  const signOut = () => logoutMutation.mutate(undefined, { onSuccess: () => setLocation("/") });

  return (
    <div className="min-h-screen bg-gray-50 md:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-gray-200 bg-white md:block">
        <Link href="/" className="flex items-center gap-3 px-6 py-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <GraduationCap className="h-5 w-5 text-white" />
          </span>
          <span className="text-xl font-bold text-gray-900">LearnScope</span>
        </Link>
        <nav aria-label="Main" className="mt-4 space-y-1 px-4">
          {navigation.map(({ name, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href, location) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors",
                isActive(href, location)
                  ? "bg-green-50 text-green-700"
                  : "text-gray-600 hover:bg-green-50 hover:text-green-700",
              )}
            >
              <Icon className="h-5 w-5" />
              {name}
            </Link>
          ))}
        </nav>
      </aside>

      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <SearchBox />
          <div className="flex items-center gap-2">
            <Link href="/profile" className="flex items-center gap-2" aria-label="Your profile">
              <UserAvatar user={user} size="sm" />
              <span className="hidden text-sm font-medium text-gray-900 sm:block">{displayName(user)}</span>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={signOut}
              disabled={logoutMutation.isPending}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-6 md:pb-12 lg:px-8">{children}</main>
      <MobileNavigation />
    </div>
  );
}
