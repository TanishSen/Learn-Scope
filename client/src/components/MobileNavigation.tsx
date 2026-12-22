import { Link, useLocation } from "wouter";
import { isActive, navigation } from "@/components/navigation";
import { cn } from "@/lib/utils";

const shortNames: Record<string, string> = { Dashboard: "Home", "Ask Question": "Ask", "Live Help": "Help" };

export default function MobileNavigation() {
  const [location] = useLocation();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {navigation.map(({ name, href, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href, location) ? "page" : undefined}
          className={cn(
            "flex flex-col items-center gap-1 py-3 text-xs",
            isActive(href, location) ? "font-medium text-green-700" : "text-gray-600",
          )}
        >
          <Icon className="h-5 w-5" />
          {shortNames[name] ?? name}
        </Link>
      ))}
    </nav>
  );
}
