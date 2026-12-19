"use client";

import {
  getGuestAdmissionStatus,
  getMeetingAdmissionStatus,
  requestMeetingAdmission,
  resolveMeetingCode,
  resolveMeetingCallType,
} from "@/actions/meeting-access.actions";
import { createGuestSession, getGuestToken } from "@/actions/guest.actions";
import Loader from "@/components/Loader";
import MeetingRoom from "@/components/MeetingRoom";
import MeetingSetup from "@/components/MeetingSetup";
import MeetingWaitingRoom from "@/components/MeetingWaitingRoom";
import { useGetCallById } from "@/hooks/useGetCallById";
import { Button, Input } from "@heroui/react";
import {
  StreamCall,
  StreamTheme,
  StreamVideo,
  StreamVideoClient,
  type Call,
} from "@stream-io/video-react-sdk";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Guest = { id: string; name: string; proof: string; requestId?: string };
type Resolution = { requestedId: string; meetingId?: string; callType?: string; error?: string };

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;

const MeetingExperience = ({ call, guest }: { call: Call; guest?: Guest }) => {
  const [isSetupComplete, setIsSetupComplete] = useState(false);

  return (
    <main className="h-dvh w-full">
      <StreamCall call={call}>
        <StreamTheme>
          {!isSetupComplete ? (
            <MeetingSetup setIsSetupComplete={setIsSetupComplete} />
          ) : (
            <MeetingRoom guest={guest} />
          )}
        </StreamTheme>
      </StreamCall>
    </main>
  );
};

const MeetingUnavailable = ({ message }: { message?: string }) => (
  <main className="flex min-h-dvh items-center justify-center bg-[#F4F4F2] px-5 text-[#141414]">
    <div className="max-w-md rounded-[28px] bg-white p-8 text-center">
      <h1 className="text-2xl font-semibold">Meeting unavailable</h1>
      <p className="mt-3 text-sm text-zinc-600">
        {message || "This meeting could not be found, or you do not have access."}
      </p>
      <Link href="/" className="mt-5 inline-block text-sm font-medium underline underline-offset-4">
        Back to schedule
      </Link>
    </div>
  </main>
);

const AuthenticatedCall = ({ id, callType }: { id: string; callType: string }) => {
  const { call, isCallLoading, error } = useGetCallById(id, callType);
  if (isCallLoading) return <Loader />;
  if (error || !call) return <MeetingUnavailable message={error} />;
  return <MeetingExperience call={call} />;
};

const AuthenticatedMeeting = ({ id, callType }: { id: string; callType: string }) => {
  const { data: session } = useSession();
  const [status, setStatus] = useState<"loading" | "pending" | "approved" | "rejected" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async (idOfRequest: string) => {
      try {
        const requestStatus = await getMeetingAdmissionStatus(id, callType, idOfRequest);
        if (!active) return;
        if (requestStatus === "approved") setStatus("approved");
        else if (requestStatus === "rejected") setStatus("rejected");
        else timer = setTimeout(() => void poll(idOfRequest), 2500);
      } catch {
        if (active) {
          setError("Could not check your approval request. Please reload the meeting link.");
          setStatus("error");
        }
      }
    };

    void requestMeetingAdmission(id, callType)
      .then((result) => {
        if (!active) return;
        if (result.status === "approved") {
          setStatus("approved");
          return;
        }
        setStatus("pending");
        timer = setTimeout(() => void poll(result.requestId), 2500);
      })
      .catch(() => {
        if (active) {
          setError("Could not check access for this meeting. Please try again.");
          setStatus("error");
        }
      });

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [callType, id]);

  if (status === "approved") return <AuthenticatedCall id={id} callType={callType} />;
  if (status === "pending") return <MeetingWaitingRoom name={session?.user?.name || "you"} />;
  if (status === "rejected") {
    return <MeetingUnavailable message="The host declined your request to join this meeting." />;
  }
  if (status === "error") return <MeetingUnavailable message={error} />;
  return <Loader />;
};

const GuestMeetingCall = ({ id, callType, guest }: { id: string; callType: string; guest: Guest }) => {
  const { call, isCallLoading, error } = useGetCallById(id, callType);
  if (isCallLoading) return <Loader />;
  if (error || !call) return <MeetingUnavailable message={error} />;
  return <MeetingExperience call={call} guest={guest} />;
};

const GuestMeeting = ({ id, callType }: { id: string; callType: string }) => {
  const [name, setName] = useState("");
  const [guest, setGuest] = useState<Guest>();
  const [admission, setAdmission] = useState<"form" | "pending" | "approved" | "rejected">("form");
  const [videoClient, setVideoClient] = useState<StreamVideoClient>();
  const [error, setError] = useState("");
  const [guestAccessDenied, setGuestAccessDenied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!guest || admission !== "pending" || !guest.requestId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      try {
        const status = await getGuestAdmissionStatus(
          id,
          callType,
          guest.requestId!,
          guest.id,
          guest.name,
          guest.proof,
        );
        if (!active) return;
        if (status === "approved") setAdmission("approved");
        else if (status === "rejected") setAdmission("rejected");
        else timer = setTimeout(() => void poll(), 2500);
      } catch {
        if (active) setError("Could not check your approval request. Please reload the meeting link.");
      }
    };

    timer = setTimeout(() => void poll(), 2500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [admission, callType, guest, id]);

  useEffect(() => {
    if (!guest || admission !== "approved") return;
    if (!apiKey) {
      setError("Stream is not configured.");
      return;
    }

    const client = StreamVideoClient.getOrCreateInstance({
      apiKey,
      user: { id: guest.id, name: guest.name },
      tokenProvider: () => getGuestToken(id, callType, guest.id, guest.name, guest.proof, guest.requestId),
    });
    setVideoClient(client);
    return () => {
      void client.disconnectUser();
    };
  }, [admission, callType, guest, id]);

  const joinAsGuest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setGuestAccessDenied(false);
    setIsSubmitting(true);
    try {
      const result = await createGuestSession(id, callType, name);
      if (!result.ok) {
        setError(result.message);
        setGuestAccessDenied(result.reason === "guest-access-disabled");
        return;
      }
      setGuest({ ...result.guest, requestId: result.requestId });
      setAdmission(result.status === "pending" ? "pending" : "approved");
    } catch {
      setError("Could not check guest access. Try again or sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (admission === "pending" && guest) return <MeetingWaitingRoom name={guest.name} />;
  if (admission === "rejected") {
    return <MeetingUnavailable message="The host declined your request to join this meeting." />;
  }
  if (admission === "approved" && guest && videoClient) {
    return (
      <StreamVideo client={videoClient}>
        <GuestMeetingCall id={id} callType={callType} guest={guest} />
      </StreamVideo>
    );
  }
  if (admission === "approved" && guest) return <Loader />;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F4F4F2] px-4 py-8 text-[#141414]">
      <form className="w-full max-w-md space-y-5 rounded-[28px] bg-white p-6 sm:p-8" onSubmit={joinAsGuest}>
        <div>
          <p className="text-sm text-zinc-500">Joining a meeting</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">What should we call you?</h1>
        </div>
        <Input
          autoFocus
          aria-label="Your name"
          autoComplete="name"
          maxLength={50}
          placeholder="Your name"
          value={name}
          onValueChange={setName}
          classNames={{
            inputWrapper: "h-12 rounded-full border border-black/10 bg-[#F4F4F2] shadow-none",
          }}
        />
        {error && (
          <p role="alert" className="rounded-2xl bg-[#D16658]/10 p-3 text-sm text-[#A53F35]">
            {error}
          </p>
        )}
        {guestAccessDenied && (
          <Link
            className="block text-center text-sm font-medium text-[#141414] underline underline-offset-4"
            href={`/sign-in?callbackUrl=${encodeURIComponent(`/meeting/${id}?type=${encodeURIComponent(callType)}`)}`}
          >
            Sign in to join
          </Link>
        )}
        <Button
          type="submit"
          isLoading={isSubmitting}
          isDisabled={!name.trim() || isSubmitting}
          className="h-12 w-full rounded-full bg-[#141414] font-medium text-white"
        >
          Continue
        </Button>
        {!guestAccessDenied && (
          <p className="text-center text-sm text-zinc-500">
            Have an account?{" "}
            <Link
              className="font-medium text-[#141414] underline underline-offset-4"
              href={`/sign-in?callbackUrl=${encodeURIComponent(`/meeting/${id}?type=${encodeURIComponent(callType)}`)}`}
            >
              Sign in
            </Link>
          </p>
        )}
      </form>
    </main>
  );
};

const Meeting = ({
  params: { id },
  searchParams,
}: {
  params: { id: string };
  searchParams?: { type?: string | string[]; personal?: string | string[] };
}) => {
  const { status } = useSession();
  const [resolution, setResolution] = useState<Resolution>();
  const rawCallTypeHint = searchParams?.type;
  const callTypeHint = Array.isArray(rawCallTypeHint) ? rawCallTypeHint[0] : rawCallTypeHint;
  const rawPersonalFlag = searchParams?.personal;
  const isPersonalRoomLink = (Array.isArray(rawPersonalFlag) ? rawPersonalFlag[0] : rawPersonalFlag) === "true";

  useEffect(() => {
    let active = true;
    setResolution(undefined);
    const resolve = /^\d{9}$/.test(id)
      ? resolveMeetingCode(id).then((result) =>
          result.ok
            ? { ok: true as const, id: result.id, callType: result.callType }
            : result,
        )
      : resolveMeetingCallType(id, callTypeHint, isPersonalRoomLink).then((result) =>
          result.ok
            ? { ok: true as const, id, callType: result.callType }
            : result,
        );
    void resolve
      .then((result) => {
        if (!active) return;
        setResolution(
          result.ok
            ? { requestedId: id, meetingId: result.id, callType: result.callType }
            : { requestedId: id, error: result.message },
        );
      })
      .catch(() => {
        if (active) setResolution({ requestedId: id, error: "Could not resolve this meeting code." });
      });
    return () => {
      active = false;
    };
  }, [callTypeHint, id, isPersonalRoomLink]);

  if (status === "loading" || resolution?.requestedId !== id) return <Loader />;
  if (!resolution.meetingId || !resolution.callType) {
    return <MeetingUnavailable message={resolution.error} />;
  }
  return status === "authenticated" ? (
    <AuthenticatedMeeting id={resolution.meetingId} callType={resolution.callType} />
  ) : (
    <GuestMeeting id={resolution.meetingId} callType={resolution.callType} />
  );
};

export default Meeting;
