import type { PublicUser } from "@shared/schema";

export function displayName(user: Pick<PublicUser, "username" | "firstName" | "lastName">): string {
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username;
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "3 hours ago", or the date once it is more than a month old. */
export function timeAgo(date: string | Date, now = Date.now()): string {
  const seconds = (now - new Date(date).getTime()) / 1000;
  if (seconds > 30 * 86_400) return new Date(date).toLocaleDateString("en", { dateStyle: "medium" });
  for (const [unit, size] of units) {
    if (seconds >= size) return relative.format(-Math.floor(seconds / size), unit);
  }
  return "just now";
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
