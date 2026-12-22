import { useQuery } from "@tanstack/react-query";
import UserAvatar from "@/components/UserAvatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { displayName, timeAgo } from "@/lib/format";
import type { ActivityWithUser } from "@shared/schema";

export default function ActivityList() {
  const { data: activities = [] } = useQuery<ActivityWithUser[]>({ queryKey: ["/api/activities"] });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Recent activity</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {activities.length === 0 && <p className="text-sm text-gray-500">Nothing has happened yet.</p>}
        {activities.slice(0, 6).map((activity) => (
          <div key={activity.id} className="flex items-start gap-3">
            <UserAvatar user={activity.user} size="sm" />
            <div className="min-w-0">
              <p className="break-words text-sm text-gray-600">
                <span className="font-medium text-gray-900">{displayName(activity.user)}</span> {activity.description}
              </p>
              <p className="text-xs text-gray-500">{timeAgo(activity.createdAt)}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
