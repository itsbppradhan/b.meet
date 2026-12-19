"use client";

import { tokenProvider } from "@/actions/stream.actions";
import Loader from "@/components/Loader";
import { useSession } from "next-auth/react";
import {
  StreamCall,
  StreamVideo,
  StreamVideoClient,
  User,
} from "@stream-io/video-react-sdk";
import { ReactNode, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import MeetingNotifications from "@/components/MeetingNotifications";

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;

const StreamVideoProvider = ({children}: { children: ReactNode}) => {
  const [videoClient, setVideoClient] = useState<StreamVideoClient>();
  const [error, setError] = useState<string>();
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const isMeetingRoute = pathname.startsWith("/meeting/");
  const isPublicLanding = pathname === "/";

  useEffect(() => {
    if (status !== "authenticated" || !session?.user) return;
    if (!apiKey) {
      setError("Stream API key is missing.");
      return;
    }

    setError(undefined);
    setVideoClient(StreamVideoClient.getOrCreateInstance({
      apiKey,
      user: {
        id: session.user.id,
        name: session.user.name || session.user.id,
        image: session.user.image || undefined,
      },
      tokenProvider,
    }));
  }, [session, status]);

  if (error) return <p role="alert">{error}</p>;
  if (status !== "authenticated" && (isMeetingRoute || isPublicLanding)) return <>{children}</>;
  if (!videoClient) return <Loader />;

  return (
    <StreamVideo client={videoClient}>
      {children}
      <MeetingNotifications />
    </StreamVideo>
  );
};

export default StreamVideoProvider