import { GraduationCap, MessageSquare, Trophy, Users, Video } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

const features = [
  {
    icon: MessageSquare,
    title: "Ask and answer",
    text: "Post a question, compare the answers and mark the one that solved it.",
    color: "bg-blue-100 text-blue-700",
  },
  {
    icon: Video,
    title: "Live help",
    text: "Stuck right now? Ask for a call, and join as soon as someone offers one.",
    color: "bg-green-100 text-green-700",
  },
  {
    icon: Users,
    title: "Six subjects",
    text: "Computer science, mathematics, physics, chemistry, biology and English.",
    color: "bg-purple-100 text-purple-700",
  },
  {
    icon: Trophy,
    title: "Points for helping",
    text: "Earn points when you help, and more when your answer is accepted.",
    color: "bg-yellow-100 text-yellow-700",
  },
];

export default function Landing() {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-green-50 via-blue-50 to-purple-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <span className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <GraduationCap className="h-5 w-5 text-white" />
            </span>
            <span className="text-xl font-bold text-gray-900">LearnScope</span>
          </span>
          <Button asChild variant="outline">
            <Link href="/auth">Sign in</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6 sm:py-24">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 sm:text-5xl">
            Learn together, <span className="text-green-700">grow together</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-gray-600">
            LearnScope is where students help each other: ask a question, answer one you know, or talk a problem through
            on a call.
          </p>
          <Button asChild size="lg" className="mt-8">
            <Link href="/auth">Get started</Link>
          </Button>
        </div>

        <div className="mt-20 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, text, color }) => (
            <section key={title} className="rounded-xl border bg-white p-6">
              <span className={`flex h-12 w-12 items-center justify-center rounded-lg ${color}`}>
                <Icon className="h-6 w-6" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-gray-900">{title}</h2>
              <p className="mt-2 text-sm text-gray-600">{text}</p>
            </section>
          ))}
        </div>
      </main>

      <footer className="border-t bg-white py-6 text-center text-sm text-gray-600">
        LearnScope is open source.{" "}
        <a href="https://github.com/TanishSen/Learn-Scope" className="font-medium text-green-700 underline">
          See the code
        </a>
      </footer>
    </div>
  );
}
