import { Link } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type AdminActionGroup, adminActionLabel } from "@/lib/admin";
import { listAdminHistory } from "@/lib/admin-history.functions";
import { formatDateTime } from "@/lib/format";

export type AdminHistoryFilters = {
  restaurantId?: string;
  actorId?: string;
  targetUserId?: string;
  group?: AdminActionGroup;
  from?: string;
  to?: string;
  search?: string;
};

/** Admin history, newest first, for the given filters. */
export function AdminHistoryList({
  filters,
  showRestaurant = true,
}: {
  filters: AdminHistoryFilters;
  showRestaurant?: boolean;
}) {
  const query = useInfiniteQuery({
    queryKey: ["admin-history", filters],
    queryFn: ({ pageParam }) =>
      listAdminHistory({ data: { ...filters, ...(pageParam ? { before: pageParam } : {}) } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextBefore,
  });

  if (query.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <LoaderCircle className="size-6 animate-spin text-primary" />
      </div>
    );
  }
  if (query.error) {
    return (
      <p className="rounded-2xl border bg-card p-6 text-sm text-destructive">
        Admin history could not be loaded.
      </p>
    );
  }
  const entries = (query.data?.pages ?? []).flatMap((page) => page.entries);
  if (!entries.length) {
    return (
      <p className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground">
        No admin changes recorded for this view yet.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <ul
        className="divide-y overflow-hidden rounded-2xl border bg-card"
        data-testid="admin-history"
      >
        {entries.map((entry) => {
          const lines = entry.lines;
          return (
            <li
              key={entry.id}
              className="grid gap-1 p-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4"
            >
              <div className="text-xs text-muted-foreground">
                <p>{formatDateTime(entry.createdAt)}</p>
                <p className="truncate font-medium text-foreground" title={entry.actorEmail}>
                  {entry.actorName}
                </p>
              </div>
              <div className="min-w-0 text-sm">
                <p>
                  <span className="font-medium">{adminActionLabel(entry.action)}</span>
                  {entry.label && <span className="break-words"> · {entry.label}</span>}
                </p>
                {showRestaurant && entry.restaurantId && entry.targetType !== "restaurant" && (
                  <p className="text-xs text-muted-foreground">
                    {entry.restaurantName ? (
                      <Link
                        to="/platform/restaurants/$restaurantId"
                        params={{ restaurantId: entry.restaurantId }}
                        className="underline-offset-2 hover:underline"
                      >
                        {entry.restaurantName}
                      </Link>
                    ) : (
                      "Restaurant since deleted"
                    )}
                  </p>
                )}
                {lines.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {lines.map((line) => (
                      <li key={line} className="break-words">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {query.hasNextPage && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
          >
            {query.isFetchingNextPage && <LoaderCircle className="animate-spin" />}
            Show older changes
          </Button>
        </div>
      )}
    </div>
  );
}
