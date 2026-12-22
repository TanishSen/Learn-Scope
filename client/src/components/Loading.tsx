import { cn } from "@/lib/utils";

export default function Loading({ className }: { className?: string }) {
  return (
    <div role="status" className={cn("flex items-center justify-center py-16", className)}>
      <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-primary" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
