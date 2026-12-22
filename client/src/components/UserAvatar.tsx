import { displayName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PublicUser } from "@shared/schema";

const sizes = { sm: "h-8 w-8 text-xs", md: "h-12 w-12 text-base", lg: "h-20 w-20 text-2xl" };

interface UserAvatarProps {
  user: Pick<PublicUser, "username" | "firstName" | "lastName">;
  size?: keyof typeof sizes;
}

export default function UserAvatar({ user, size = "md" }: UserAvatarProps) {
  const initials = displayName(user)
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-medium uppercase text-white",
        sizes[size],
      )}
    >
      {initials}
    </span>
  );
}
