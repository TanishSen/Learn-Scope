import { HelpCircle, Home, User, Users, Video } from "lucide-react";

export const navigation = [
  { name: "Dashboard", href: "/", icon: Home },
  { name: "Community", href: "/community", icon: Users },
  { name: "Ask Question", href: "/ask-question", icon: HelpCircle },
  { name: "Live Help", href: "/live-help", icon: Video },
  { name: "Profile", href: "/profile", icon: User },
];

export function isActive(href: string, location: string): boolean {
  if (href === "/community" && location.startsWith("/questions/")) return true;
  return href === "/" ? location === "/" : location.startsWith(href);
}
