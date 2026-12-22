import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-2xl font-bold text-gray-900">Page not found</h1>
      <p className="mt-2 text-gray-600">The link may be old, or the address may have a typo.</p>
      <Button asChild className="mt-6">
        <Link href="/">Go to the dashboard</Link>
      </Button>
    </div>
  );
}
