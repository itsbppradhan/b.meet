import { Call, useStreamVideoClient } from "@stream-io/video-react-sdk"
import { useEffect, useState } from "react"

export const useGetCallById = (id: string, callType: string) => {
  const [call, setCall] = useState<Call>()
  const [isCallLoading, setIsCallLoading] = useState(true)
  const [error, setError] = useState<string>()

  const client = useStreamVideoClient();

  useEffect(() => {
    if(!client) return;

    const loadCall = async () => {
      setIsCallLoading(true);
      setError(undefined);
      try {
        const call = client.call(callType, id);
        await call.get();
        setCall(call);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not load this meeting.');
      } finally {
        setIsCallLoading(false);
      }
    }

    loadCall();
  }, [callType, client, id])
  
  return { call, isCallLoading, error };

}