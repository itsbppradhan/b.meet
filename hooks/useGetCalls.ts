import { useSession } from "next-auth/react";
import { Call, useStreamVideoClient } from "@stream-io/video-react-sdk"
import { useCallback, useEffect, useState } from "react"

export const useGetCalls = (includeRemovedMeetings = false) => {
  const [calls, setCalls] = useState<Call[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>();
  const client = useStreamVideoClient();
  const { data: session } = useSession();
  const user = session?.user;

  const loadCalls = useCallback(async () => {
    if (!client || !user?.id) {
      setCalls([]);
      setError(undefined);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(undefined);
    try {
      const { calls } = await client.queryCalls({
        sort: [{ field: "starts_at", direction: -1 }],
        limit: 100,
        filter_conditions: {
          $or: [
            { created_by_user_id: user.id },
            { members: { $in: [user.id] } },
            { "custom.personal_room_owner_id": user.id },
          ],
        },
      });
      setCalls(calls.filter(({ type, state }) =>
        (type !== "default" || Boolean(state.endedAt)) &&
        (includeRemovedMeetings || state.custom?.meeting_deleted_by_owner !== true),
      ));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load meetings.");
    } finally {
      setIsLoading(false);
    }
  }, [client, includeRemovedMeetings, user?.id]);

  useEffect(() => {
    void loadCalls();
  }, [loadCalls]);

  const now = new Date();

  const endedCalls = calls.filter(({state: { startsAt, endedAt}}: Call) => {
    return !!endedAt || (!!startsAt && new Date(startsAt) < now)
  });
  const upcomingCalls = calls.filter(({ state: { startsAt, endedAt }}: Call) => {
    return !!startsAt && new Date(startsAt) > now && !endedAt
  });
  const ongoingCalls = calls.filter(({ state: { startedAt, endedAt } }: Call) => !!startedAt && !endedAt);
  const canceledCalls = calls.filter(({ state: { startsAt, startedAt, endedAt } }: Call) =>
    !!endedAt && !startedAt && !!startsAt && new Date(startsAt) > now
  );

  return {
    endedCalls,
    upcomingCalls,
    ongoingCalls,
    canceledCalls,
    callRecordings: calls,
    isLoading,
    error,
    reloadCalls: loadCalls,
  }
  

}