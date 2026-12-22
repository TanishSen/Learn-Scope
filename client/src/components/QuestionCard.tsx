import { CheckCircle2, Eye, MessageSquare } from "lucide-react";
import { Link } from "wouter";
import UserAvatar from "@/components/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { displayName, plural, timeAgo } from "@/lib/format";
import type { QuestionWithDetails } from "@shared/schema";

export default function QuestionCard({ question }: { question: QuestionWithDetails }) {
  return (
    <Link
      href={`/questions/${question.id}`}
      className="flex gap-3 rounded-lg border bg-white p-4 transition-colors hover:border-green-300 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <UserAvatar user={question.author} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="break-words font-medium text-gray-900">{question.title}</h3>
          {question.isUrgent && !question.isResolved && <Badge variant="destructive">Urgent</Badge>}
        </div>
        <p className="mt-1 line-clamp-2 break-words text-sm text-gray-600">{question.description}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
          <Badge variant="outline">{question.subject.name}</Badge>
          {question.isResolved && (
            <span className="flex items-center gap-1 font-medium text-green-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Solved
            </span>
          )}
          <span className="flex items-center gap-1">
            <MessageSquare className="h-3.5 w-3.5" /> {plural(question.answersCount, "answer")}
          </span>
          <span className="flex items-center gap-1">
            <Eye className="h-3.5 w-3.5" /> {plural(question.viewCount, "view")}
          </span>
          <span>
            {displayName(question.author)}, {timeAgo(question.createdAt)}
          </span>
        </div>
      </div>
    </Link>
  );
}
